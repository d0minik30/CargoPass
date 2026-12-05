/**
 * tests/drivers.test.ts
 *
 * Proves: GET /drivers lists the drivers for the office only; POST /drivers (office) adds one; a new
 * database starts empty and an old one loses its demo rows; a driver sees only their own
 * trips that left review, with no prices or supplier; Delivered works once, only on a
 * declared trip of that driver.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDatabase } from "../src/db/database";
import { insertDriver, listDrivers } from "../src/db/drivers.repo";
import { countShipments } from "../src/db/shipments.repo";
import { seedTestData } from "./fixtures";
import type { Shipment } from "../src/modules/shipments/shipments.types";
import { USER_A, createTestServer, type TestServer } from "./helpers";

let server: TestServer;
beforeAll(async () => {
  server = await createTestServer();
});
afterAll(async () => {
  await server.close();
});

const get = (url: string, driverId = "d-1") => server.app.inject({ method: "GET", url, headers: server.driverAuth(driverId) });
const delivered = (driverId: string, tripId: string) =>
  server.app.inject({ method: "POST", url: `/drivers/${driverId}/trips/${tripId}/delivered`, headers: server.driverAuth(driverId) });

describe("drivers", () => {
  it("lists the drivers for the office only, never to a driver token", async () => {
    expect((await server.app.inject({ method: "GET", url: "/drivers" })).statusCode).toBe(401);
    expect((await get("/drivers")).statusCode).toBe(401);
    const operator = await server.login(USER_A);
    const response = await server.app.inject({ method: "GET", url: "/drivers", headers: operator.auth });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      { id: "d-1", name: "Kovács István", hasCnp: false, hasPin: false },
      { id: "d-2", name: "Pop Andrei", hasCnp: false, hasPin: false },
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

  it("needs that driver's token: none → 401, another driver's → 403", async () => {
    expect((await server.app.inject({ method: "GET", url: "/drivers/d-1/trips" })).statusCode).toBe(401);
    expect((await get("/drivers/d-1/trips", "d-2")).statusCode).toBe(403);
    expect((await get("/drivers/d-9/trips")).statusCode).toBe(403);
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

describe("the app starts empty; the office adds drivers", () => {
  it("a new database has no shipments and no drivers; an old one loses its demo rows only", () => {
    const dir = mkdtempSync(join(tmpdir(), "drivers-"));
    try {
      const path = join(dir, "app.db");
      const first = openDatabase(path);
      expect(listDrivers(first)).toEqual([]);
      expect(countShipments(first)).toBe(0);
      seedTestData(first); // what an older version inserted at start
      insertDriver(first, { id: "d-real", name: "Real Driver" });
      first.close();
      const again = openDatabase(path);
      expect(countShipments(again)).toBe(0);
      expect(listDrivers(again)).toEqual([{ id: "d-real", name: "Real Driver", hasCnp: false, hasPin: false }]);
      again.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("POST /drivers: an operator adds a driver; no login → 401, bad name → 400", async () => {
    const own = await createTestServer();
    try {
      const operator = await own.login(USER_A);
      const added = await own.app.inject({ method: "POST", url: "/drivers", headers: operator.auth, payload: { name: "  Ionescu Mihai " } });
      expect(added.statusCode).toBe(201);
      const driver = added.json<{ id: string; name: string }>();
      expect(driver.name).toBe("Ionescu Mihai");
      expect(driver.id).toMatch(/^d-[0-9a-f]{8}$/);
      expect((await own.app.inject({ method: "GET", url: "/drivers", headers: operator.auth })).json()).toContainEqual({ ...driver, hasCnp: false, hasPin: false });
      expect((await own.app.inject({ method: "POST", url: "/drivers", payload: { name: "Nobody" } })).statusCode).toBe(401);
      expect((await own.app.inject({ method: "POST", url: "/drivers", headers: operator.auth, payload: { name: "X" } })).statusCode).toBe(400);
    } finally {
      await own.close();
    }
  });
});
