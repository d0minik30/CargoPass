/**
 * tests/anafMessage.test.ts
 *
 * Proves: when ANAF is still busy, calling confirm / vehicle change again only asks for the
 * status of the first upload (one message per change), with the values first sent; a refusal
 * frees the next call to send again.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSimulatedAnafClient } from "../src/modules/anaf/simulatedAnafClient";
import type { AuthUser } from "../src/middleware/authGuard";
import { confirmDelivery } from "../src/modules/shipments/confirm";
import { changeVehicle } from "../src/modules/shipments/vehicle";
import { USER_A, createTestServer, type Session, type TestServer } from "./helpers";

let server: TestServer;
let operator: Session;
let user: AuthUser;
let clock = Date.now();
let uploads = 0;
const noWait = { intervalMs: 10, maxWaitMs: 0 };

beforeAll(async () => {
  server = await createTestServer();
  operator = await server.login(USER_A);
  user = operator.user as AuthUser;
  // ANAF stays "in prelucrare" until the test moves the clock on.
  const slow = createSimulatedAnafClient(server.ctx.db, { processingMs: 60_000, now: () => clock });
  server.ctx.anaf = { ...slow, upload: (...args) => (uploads++, slow.upload(...args)) };
});
afterAll(async () => {
  await server.close();
});

describe("a follow-up message is sent once", () => {
  it("confirm: busy → 504; the retry only polls and applies what was sent", async () => {
    await server.app.inject({ headers: server.driverAuth("d-1"), method: "POST", url: "/drivers/d-1/trips/s-road-2/delivered" });
    uploads = 0;
    await expect(confirmDelivery(server.ctx, user, "s-road-2", { kind: "partial", note: "2 sacks torn" }, noWait)).rejects.toMatchObject({ code: "ANAF_BUSY" });
    await expect(confirmDelivery(server.ctx, user, "s-road-2", { kind: "full" }, noWait)).rejects.toMatchObject({ code: "ANAF_BUSY" });
    clock += 61_000;
    const s = await confirmDelivery(server.ctx, user, "s-road-2", { kind: "full" }, noWait);
    expect(uploads).toBe(1);
    expect(s.status).toBe("closed");
    expect(s.confirmation).toBe("partial"); // what ANAF received
    expect(s.anafPending).toBeNull();
  });

  it("vehicle change: busy → 504, refuse is blocked meanwhile, the retry sends nothing new", async () => {
    await server.app.inject({ headers: server.driverAuth("d-1"), method: "POST", url: "/drivers/d-1/trips/s-expiring/truck-change", payload: { plate: "MM55NEW" } });
    uploads = 0;
    await expect(changeVehicle(server.ctx, user, "s-expiring", {}, noWait)).rejects.toMatchObject({ code: "ANAF_BUSY" });
    const refuse = await server.app.inject({ method: "DELETE", url: "/shipments/s-expiring/truck-change", headers: operator.auth });
    expect(refuse.json()).toMatchObject({ error: { code: "IN_PROGRESS" } });
    clock += 61_000;
    const s = await changeVehicle(server.ctx, user, "s-expiring", {}, noWait);
    expect(uploads).toBe(1);
    expect(s.transport.plate).toBe("MM55NEW");
    expect(s.truckChange).toBeNull();
  });

  it("a refusal frees the next call to send again", async () => {
    const real = server.ctx.anaf;
    server.ctx.anaf = { ...real, status: async () => ({ stare: "nok", errors: [{ errorMessage: "[BR-019] UIT" }] }) as never };
    await server.app.inject({ headers: server.driverAuth("d-1"), method: "POST", url: "/drivers/d-1/trips/s-expiring/truck-change", payload: { plate: "MM66NEW" } });
    uploads = 0;
    await expect(changeVehicle(server.ctx, user, "s-expiring", {}, noWait)).rejects.toMatchObject({ code: "ANAF_REFUSED" });
    await expect(changeVehicle(server.ctx, user, "s-expiring", {}, noWait)).rejects.toMatchObject({ code: "ANAF_REFUSED" });
    expect(uploads).toBe(2);
    server.ctx.anaf = real;
  });
});
