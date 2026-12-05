/**
 * tests/drivers.test.ts
 *
 * Proves: GET /drivers lists the demo drivers without a login; a driver sees only their own
 * trips that left review, with no prices or supplier; Delivered works once, only on a
 * declared trip of that driver.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Shipment } from "../src/modules/shipments/shipments.types";
import { USER_A, createTestServer, type TestServer } from "./helpers";

let server: TestServer;
beforeAll(async () => {
  server = await createTestServer();
});
afterAll(async () => {
  await server.close();
});

const get = (url: string) => server.app.inject({ method: "GET", url });
const delivered = (driverId: string, tripId: string) =>
  server.app.inject({ method: "POST", url: `/drivers/${driverId}/trips/${tripId}/delivered` });

describe("drivers", () => {
  it("lists the demo drivers without a login", async () => {
    const response = await get("/drivers");
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      { id: "d-1", name: "Kovács István" },
      { id: "d-2", name: "Pop Andrei" },
    ]);
  });
});

describe("driver trips", () => {
  it("shows only the driver's trips past review, without prices or supplier", async () => {
    const trips = (await get("/drivers/d-1/trips")).json<Array<Record<string, unknown>>>();
    expect(trips.map((t) => t.id).sort()).toEqual(["s-expiring", "s-road-2"]);
    const road2 = trips.find((t) => t.id === "s-road-2")!;
    expect(Object.keys(road2).sort()).toEqual(
      ["clientName", "declarationNeeded", "documentCount", "id", "plate", "routeFrom", "routeTo", "status", "truckChange", "uit", "uitStartDate", "uitValidityDays"].sort(),
    );
    expect(road2).toMatchObject({ routeFrom: "Petea", routeTo: "Cluj-Napoca", plate: "CJ12ABC", status: "declared", uitValidityDays: 15 });
    expect(JSON.stringify(trips)).not.toMatch(/valueLei|Kraus|GmbH/);
  });

  it("answers 404 for an unknown driver", async () => {
    expect((await get("/drivers/d-9/trips")).statusCode).toBe(404);
  });

  it("marks a declared trip delivered once; the operator sees it", async () => {
    const first = await delivered("d-1", "s-road-2");
    expect(first.statusCode).toBe(200);
    expect(first.json().status).toBe("delivered");
    expect((await delivered("d-1", "s-road-2")).statusCode).toBe(200); // second tap: no change

    const operator = await server.login(USER_A);
    const s = (await server.app.inject({ method: "GET", url: "/shipments/s-road-2", headers: operator.auth })).json<Shipment>();
    expect(s.status).toBe("delivered");
    expect(s.audit.filter((a) => a.what === "Delivered")).toEqual([expect.objectContaining({ who: "Driver Kovács István" })]);
  });

  it("cannot touch another driver's trip, a trip in review or a closed trip", async () => {
    expect((await delivered("d-2", "s-expiring")).statusCode).toBe(404); // d-1's trip
    expect((await delivered("d-1", "s-clean-1")).statusCode).toBe(404); // still in review
    expect((await delivered("d-2", "s-not-needed")).statusCode).toBe(409); // closed
  });
});
