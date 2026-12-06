/**
 * tests/vehicle.test.ts
 *
 * Proves: the modifVehicul XML passes ANAF's XSD and rules; the driver reports a new truck, the
 * operator sends it to ANAF and the plate changes (UIT kept), also as the driver's usual truck; the operator can refuse it;
 * wrong status, same plate, bad plate and ANAF down are handled.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSimulatedAnafClient } from "../src/modules/anaf/simulatedAnafClient";
import { validateDeclaration } from "../src/modules/anaf/validator";
import { buildVehicleChangeXml, romanianDate, romanianDateTime } from "../src/modules/shipments/declaration";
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

const report = (driverId: string, tripId: string, plate: string) =>
  server.app.inject({ headers: server.driverAuth(driverId), method: "POST", url: `/drivers/${driverId}/trips/${tripId}/truck-change`, payload: { plate } });
const call = (method: "GET" | "POST" | "DELETE", url: string, payload?: object) =>
  server.app.inject({ method, url, headers: operator.auth, ...(payload ? { payload } : {}) });

describe("vehicle change XML", () => {
  it("passes ANAF's XSD and business rules, in Romanian time", async () => {
    expect(romanianDateTime(new Date("2026-12-05T12:30:00Z"))).toBe("2026-12-05T14:30:00");
    // 23:30 UTC on 12-04 is already 12-05 in Romania (the UIT must not start "yesterday").
    expect(romanianDate(new Date("2026-12-04T23:30:00Z"))).toBe("2026-12-05");
    expect(romanianDate(new Date("2026-07-04T21:30:00Z"))).toBe("2026-07-05"); // summer time, UTC+3
    const result = await validateDeclaration(buildVehicleChangeXml("6T1Q7E3U0R8T4R32", "CJ99NEW", new Date(), "Breakdown"));
    expect(result.schemaErrors).toEqual([]);
    expect(result.ruleErrors).toEqual([]);
    expect(result.kind).toBe("modifVehicul");
  });
});

describe("truck change", () => {
  it("driver reports it, the operator sends it to ANAF, the plate changes and the UIT stays", async () => {
    const before = (await call("GET", "/shipments/s-expiring")).json<Shipment>();
    const trip = await report("d-1", "s-expiring", "mm 99-new");
    expect(trip.statusCode).toBe(200);
    expect(trip.json()).toMatchObject({ truckChange: { plate: "MM99NEW" } });

    const changed = await call("POST", "/shipments/s-expiring/vehicle", { note: "Breakdown at Deva" });
    expect(changed.statusCode).toBe(200);
    const s = changed.json<Shipment>();
    expect(s.transport.plate).toBe("MM99NEW");
    expect(s.truckChange).toBeNull();
    expect(s.uit).toBe(before.uit);
    expect(s.status).toBe("declared");
    expect(s.audit.at(-1)?.what).toMatch(/^Truck changed MM11ZRT → MM99NEW, sent to ANAF \(upload \d+\): Breakdown at Deva$/);    // The new truck is now the driver's usual one (Drivers list, the phone's Send papers).
    const drivers = (await call("GET", "/drivers")).json<{ id: string; plate: string | null }[]>();
    expect(drivers.find((d) => d.id === "d-1")?.plate).toBe("MM99NEW");
  });

  it("the operator can refuse it; nothing goes to ANAF", async () => {
    await report("d-1", "s-road-2", "CJ77ABC");
    const refused = (await call("DELETE", "/shipments/s-road-2/truck-change")).json<Shipment>();
    expect(refused.truckChange).toBeNull();
    expect(refused.transport.plate).toBe("CJ12ABC");
    expect(refused.audit.at(-1)?.what).toBe("Truck change to CJ77ABC refused");
    expect((await call("DELETE", "/shipments/s-road-2/truck-change")).statusCode).toBe(409);
  });

  it("Delivered waits until the office answers the truck change", async () => {
    const delivered = () => server.app.inject({ headers: server.driverAuth("d-2"), method: "POST", url: "/drivers/d-2/trips/s-road-1/delivered" });
    await report("d-2", "s-road-1", "BH55NEW");
    const held = await delivered();
    expect(held.statusCode).toBe(409);
    expect(held.json().error.code).toBe("TRUCK_CHANGE_PENDING");
    expect((await call("DELETE", "/shipments/s-road-1/truck-change")).statusCode).toBe(200);
    expect((await delivered()).json()).toMatchObject({ status: "delivered" });
  });

  it("refuses the wrong trip, status, plate or request", async () => {
    expect((await report("d-2", "s-road-2", "CJ77ABC")).statusCode).toBe(404); // another driver's trip
    expect((await report("d-1", "s-road-2", "CJ12ABC")).statusCode).toBe(409); // same plate
    expect((await report("d-1", "s-road-2", "C")).statusCode).toBe(400);
    expect((await report("d-2", "s-not-needed", "BH99NEW")).statusCode).toBe(409); // closed
    expect((await call("POST", "/shipments/s-road-2/vehicle", {})).statusCode).toBe(400); // no plate, no request
    expect((await call("POST", "/shipments/s-demo/vehicle", { plate: "CJ12ABC" })).statusCode).toBe(409); // not declared
  });

  it("ANAF down: 502, the plate and the driver's request stay", async () => {
    await report("d-1", "s-road-2", "CJ55XYZ");
    const real = server.ctx.anaf;
    server.ctx.anaf = { ...real, upload: async () => { throw new Error("ECONNREFUSED"); } };
    expect((await call("POST", "/shipments/s-road-2/vehicle")).statusCode).toBe(502);
    server.ctx.anaf = real;
    const s = (await call("GET", "/shipments/s-road-2")).json<Shipment>();
    expect(s.transport.plate).toBe("CJ12ABC");
    expect(s.truckChange).toEqual({ plate: "CJ55XYZ" });
  });
});
