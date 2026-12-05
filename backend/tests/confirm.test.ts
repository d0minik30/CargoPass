/**
 * tests/confirm.test.ts
 *
 * Proves: the confirmation XML passes ANAF's XSD and rules; a delivered shipment is confirmed
 * to ANAF and closed; only delivered shipments can be confirmed; ANAF down changes nothing.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSimulatedAnafClient } from "../src/modules/anaf/simulatedAnafClient";
import { validateDeclaration } from "../src/modules/anaf/validator";
import { buildConfirmationXml } from "../src/modules/shipments/declaration";
import type { Shipment } from "../src/modules/shipments/shipments.types";
import { USER_A, createTestServer, type Session, type TestServer } from "./helpers";

let server: TestServer;
let operator: Session;

beforeAll(async () => {
  server = await createTestServer();
  operator = await server.login(USER_A);
  server.ctx.anaf = createSimulatedAnafClient(server.ctx.db, { processingMs: 0 });
});
afterAll(async () => {
  await server.close();
});

const confirm = (id: string, payload: object) =>
  server.app.inject({ method: "POST", url: `/shipments/${id}/confirm`, headers: operator.auth, payload });
const deliver = (driverId: string, id: string) =>
  server.app.inject({ method: "POST", url: `/drivers/${driverId}/trips/${id}/delivered`, headers: server.driverAuth(driverId) });

describe("confirmation XML", () => {
  it("passes ANAF's XSD and business rules", async () => {
    const result = await validateDeclaration(buildConfirmationXml("6T1Q7E3U0R8T4R32", "partial", "2 sacks torn & refused"));
    expect(result.schemaErrors).toEqual([]);
    expect(result.ruleErrors).toEqual([]);
    expect(result.kind).toBe("confirmare");
  });
});

describe("POST /shipments/:id/confirm", () => {
  it("confirms a delivered shipment to ANAF and closes it", async () => {
    await deliver("d-1", "s-road-2");
    const response = await confirm("s-road-2", { kind: "partial", note: "2 sacks torn" });
    expect(response.statusCode).toBe(200);
    const s = response.json<Shipment>();
    expect(s.status).toBe("closed");
    expect(s.confirmation).toBe("partial");
    expect(s.audit.at(-1)?.what).toMatch(/^Delivery confirmed to ANAF \(partial, upload \d+\): 2 sacks torn$/);
  });

  it("only a delivered shipment can be confirmed", async () => {
    expect((await confirm("s-expiring", { kind: "full" })).statusCode).toBe(409); // declared, not delivered
    expect((await confirm("s-road-2", { kind: "full" })).statusCode).toBe(409); // already closed
    expect((await confirm("s-road-1", { kind: "lost" })).statusCode).toBe(400);
  });

  it("ANAF down: 502 and the shipment stays delivered", async () => {
    const real = server.ctx.anaf;
    server.ctx.anaf = { ...real, upload: async () => { throw new Error("ECONNREFUSED"); } };
    await deliver("d-2", "s-road-1");
    expect((await confirm("s-road-1", { kind: "full" })).statusCode).toBe(502);
    const s = (await server.app.inject({ method: "GET", url: "/shipments/s-road-1", headers: operator.auth })).json<Shipment>();
    expect(s.status).toBe("delivered");
    server.ctx.anaf = real;
  });
});
