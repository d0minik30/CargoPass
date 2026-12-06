/**
 * tests/driverManage.test.ts
 *
 * Proves: the office renames a driver and removes one; a driver's usual truck (plate) is required
 * when adding, changed by PATCH, kept when PATCH leaves it out, never cleared, and reaches the phone; removing is refused while the driver is on
 * a shipment that is not closed; a closed shipment loses the link and its history names the
 * driver; both routes need an office login.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findShipment, saveShipment } from "../src/db/shipments.repo";
import type { Shipment } from "../src/modules/shipments/shipments.types";
import { USER_A, createTestServer, type Session, type TestServer } from "./helpers";

let server: TestServer;
let operator: Session;
beforeAll(async () => {
  server = await createTestServer();
  operator = await server.login(USER_A);
});
afterAll(async () => {
  await server.close();
});

const add = async (name: string) =>
  (await server.app.inject({ method: "POST", url: "/drivers", headers: operator.auth, payload: { name, plate: "CJ01AAA" } })).json<{ id: string; name: string }>();
const names = async () => (await server.app.inject({ method: "GET", url: "/drivers", headers: operator.auth })).json<{ id: string; name: string }[]>().map((d) => d.name);

describe("PATCH /drivers/:driverId", () => {
  it("renames a driver", async () => {
    const d = await add("Szabo Bela");
    const response = await server.app.inject({ method: "PATCH", url: `/drivers/${d.id}`, headers: operator.auth, payload: { name: "Szabó Béla" } });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ id: d.id, name: "Szabó Béla", plate: "CJ01AAA" });
    expect(await names()).toContain("Szabó Béla");
  });

  it("refuses a bad name, an unknown driver and a request without a login", async () => {
    expect((await server.app.inject({ method: "PATCH", url: "/drivers/d-1", headers: operator.auth, payload: { name: "X" } })).statusCode).toBe(400);
    expect((await server.app.inject({ method: "PATCH", url: "/drivers/d-nope", headers: operator.auth, payload: { name: "Nobody Here" } })).statusCode).toBe(404);
    expect((await server.app.inject({ method: "PATCH", url: "/drivers/d-1", payload: { name: "Nobody Here" } })).statusCode).toBe(401);
  });
});

describe("a driver's usual truck (plate)", () => {
  const patch = (id: string, payload: object) => server.app.inject({ method: "PATCH", url: `/drivers/${id}`, headers: operator.auth, payload });
  const plateOf = async (id: string) =>
    (await server.app.inject({ method: "GET", url: "/drivers", headers: operator.auth })).json<{ id: string; plate: string | null }[]>().find((d) => d.id === id)?.plate;

  it("is set when adding, in ANAF's form, and reaches the phone at login and on /drivers/me", async () => {
    const response = await server.app.inject({ method: "POST", url: "/drivers", headers: operator.auth, payload: { name: "Plate Driver", plate: "cj 12-abc" } });
    expect(response.statusCode).toBe(201);
    const d = response.json<{ id: string; plate: string; code: string }>();
    expect(d.plate).toBe("CJ12ABC");
    const login = (await server.app.inject({ method: "POST", url: "/drivers/login", payload: { code: d.code } })).json<{ driver: { plate: string }; token: string }>();
    expect(login.driver.plate).toBe("CJ12ABC");
    const me = await server.app.inject({ method: "GET", url: "/drivers/me", headers: { authorization: `Bearer ${login.token}` } });
    expect(me.json()).toEqual({ id: d.id, name: "Plate Driver", plate: "CJ12ABC" });
  });

  it("is required when adding: none, empty or null is refused", async () => {
    for (const payload of [{ name: "No Truck" }, { name: "Empty Truck", plate: "  " }, { name: "Null Truck", plate: null }]) {
      expect((await server.app.inject({ method: "POST", url: "/drivers", headers: operator.auth, payload })).statusCode).toBe(400);
    }
  });

  it("changes by PATCH, stays when left out, cannot be cleared; a bad plate is refused", async () => {
    const d = await add("Truck Changer");
    expect((await patch(d.id, { name: "Truck Changer", plate: "B 99 XYZ" })).json().plate).toBe("B99XYZ");
    expect((await patch(d.id, { name: "Truck Changer Jr" })).json().plate).toBe("B99XYZ");
    expect(await plateOf(d.id)).toBe("B99XYZ");
    expect((await patch(d.id, { name: "Truck Changer Jr", plate: null })).statusCode).toBe(400);
    expect((await patch(d.id, { name: "Truck Changer Jr", plate: "" })).statusCode).toBe(400);
    expect(await plateOf(d.id)).toBe("B99XYZ");
    expect((await patch(d.id, { name: "Truck Changer Jr", plate: "CJ*12" })).statusCode).toBe(400);
    expect((await server.app.inject({ method: "POST", url: "/drivers", headers: operator.auth, payload: { name: "Bad Truck", plate: "X" } })).statusCode).toBe(400);
  });
});

describe("DELETE /drivers/:driverId", () => {
  it("removes a driver with no shipments", async () => {
    const d = await add("Temp Driver");
    expect((await server.app.inject({ method: "DELETE", url: `/drivers/${d.id}`, headers: operator.auth })).statusCode).toBe(204);
    expect(await names()).not.toContain("Temp Driver");
  });

  it("is refused while the driver is on an open shipment", async () => {
    const response = await server.app.inject({ method: "DELETE", url: "/drivers/d-1", headers: operator.auth });
    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe("DRIVER_BUSY");
    expect(await names()).toContain("Kovács István");
  });

  it("unlinks closed shipments and keeps the name in their history", async () => {
    const d = await add("Closed Only");
    const draft = (await server.app.inject({ method: "POST", url: "/shipments", headers: operator.auth })).json<Shipment>();
    const closed = { ...findShipment(server.ctx.db, draft.id)!, status: "closed" as const, driverId: d.id };
    saveShipment(server.ctx.db, closed);

    expect((await server.app.inject({ method: "DELETE", url: `/drivers/${d.id}`, headers: operator.auth })).statusCode).toBe(204);
    const after = findShipment(server.ctx.db, draft.id)!;
    expect(after.driverId).toBeNull();
    expect(after.audit.at(-1)?.what).toBe("Driver Closed Only deleted");
  });

  it("needs a login", async () => {
    expect((await server.app.inject({ method: "DELETE", url: "/drivers/d-2" })).statusCode).toBe(401);
  });
});
