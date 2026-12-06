/**
 * tests/drivers.test.ts
 *
 * Proves: GET /drivers is the office's list (the phone never sees it); POST /drivers (office) adds
 * one and answers its login code once; the driver logs in with that code alone and sees only their
 * own trips (another driver's id → 403, no token → 401); a new code logs the old phone out; a
 * new database starts empty and an old one loses its demo rows and gains the code column; a driver
 * sees only their own trips that left review, with no prices or supplier; Delivered works once,
 * only on a declared trip of that driver.
 */
import Database from "better-sqlite3";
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
  server.app.inject({ headers: server.driverAuth(driverId), method: "POST", url: `/drivers/${driverId}/trips/${tripId}/delivered` });

describe("drivers", () => {
  it("the list is the office's: no login → 401", async () => {
    expect((await server.app.inject({ method: "GET", url: "/drivers" })).statusCode).toBe(401);
    const operator = await server.login(USER_A);
    const response = await server.app.inject({ method: "GET", url: "/drivers", headers: operator.auth });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      { id: "d-1", name: "Kovács István", plate: null, hasCode: false },
      { id: "d-2", name: "Pop Andrei", plate: null, hasCode: false },
    ]);
  });
});

describe("driver login with a code", () => {
  it("the office gets a code once; the driver logs in with it alone and sees only their own trips", async () => {
    const own = await createTestServer();
    try {
      const operator = await own.login(USER_A);
      const added = (await own.app.inject({ method: "POST", url: "/drivers", headers: operator.auth, payload: { name: "Ionescu Mihai", plate: "CJ01AAA" } })).json<{ id: string; code: string }>();
      expect(added.code).toMatch(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
      expect(JSON.stringify((await own.app.inject({ method: "GET", url: "/drivers", headers: operator.auth })).json())).not.toContain(added.code);

      // Typed in small letters without the dash: still the code.
      const login = await own.app.inject({ method: "POST", url: "/drivers/login", payload: { code: ` ${added.code.replace("-", "").toLowerCase()} ` } });
      expect(login.statusCode).toBe(200);
      const { driver, token } = login.json<{ driver: { id: string; name: string }; token: string }>();
      expect(driver).toEqual({ id: added.id, name: "Ionescu Mihai", plate: "CJ01AAA" });
      const auth = { authorization: `Bearer ${token}` };
      expect((await own.app.inject({ method: "GET", url: "/drivers/me", headers: auth })).json()).toEqual(driver);
      expect((await own.app.inject({ method: "GET", url: `/drivers/${added.id}/trips`, headers: auth })).statusCode).toBe(200);
      expect((await own.app.inject({ method: "GET", url: "/drivers/d-1/trips", headers: auth })).statusCode).toBe(403);
      expect((await own.app.inject({ method: "POST", url: "/drivers/d-1/trips/s-road-2/delivered", headers: auth })).statusCode).toBe(403);

      const wrong = await own.app.inject({ method: "POST", url: "/drivers/login", payload: { code: "AAAA-AAAA" } });
      expect(wrong.statusCode).toBe(401);
      expect(wrong.json()).toMatchObject({ error: { code: "WRONG_CODE" } });

      // A new code: the old code and the phone logged in with it stop working.
      const renewed = (await own.app.inject({ method: "POST", url: `/drivers/${added.id}/code`, headers: operator.auth })).json<{ code: string }>();
      expect(renewed.code).not.toBe(added.code);
      expect((await own.app.inject({ method: "GET", url: "/drivers/me", headers: auth })).statusCode).toBe(401);
      expect((await own.app.inject({ method: "POST", url: "/drivers/login", payload: { code: added.code } })).statusCode).toBe(401);
      const again = (await own.app.inject({ method: "POST", url: "/drivers/login", payload: { code: renewed.code } })).json<{ token: string }>();
      const auth2 = { authorization: `Bearer ${again.token}` };
      expect((await own.app.inject({ method: "GET", url: "/drivers/me", headers: auth2 })).statusCode).toBe(200);

      // Log out ends that phone's session; only the office can renew a code.
      expect((await own.app.inject({ method: "POST", url: "/drivers/logout", headers: auth2 })).statusCode).toBe(204);
      expect((await own.app.inject({ method: "GET", url: "/drivers/me", headers: auth2 })).statusCode).toBe(401);
      expect((await own.app.inject({ method: "POST", url: `/drivers/${added.id}/code` })).statusCode).toBe(401);
    } finally {
      await own.close();
    }
  });

  it("driver routes need the driver's own token", async () => {
    expect((await server.app.inject({ method: "GET", url: "/drivers/d-1/trips" })).statusCode).toBe(401);
    expect((await server.app.inject({ method: "GET", url: "/drivers/d-1/trips", headers: { authorization: "Bearer nonsense" } })).statusCode).toBe(401);
    expect((await get("/drivers/d-1/trips", "d-2")).statusCode).toBe(403);
  });
});

describe("driver trips", () => {
  it("shows only the driver's trips past review, without prices or supplier", async () => {
    const trips = (await get("/drivers/d-1/trips")).json<Array<Record<string, unknown>>>();
    expect(trips.map((t) => t.id).sort()).toEqual(["s-expiring", "s-road-2"]);
    const road2 = trips.find((t) => t.id === "s-road-2")!;
    expect(Object.keys(road2).sort()).toEqual(
      ["clientName", "declarationNeeded", "documentCount", "id", "plate", "routeFrom", "routeTo", "sentPages", "status", "truckChange", "uit", "uitStartDate", "uitValidityDays"].sort(),
    );
    expect(road2).toMatchObject({ routeFrom: "Petea", routeTo: "Cluj-Napoca", plate: "CJ12ABC", status: "declared", uitValidityDays: 15 });
    expect(JSON.stringify(trips)).not.toMatch(/valueLei|Kraus|GmbH/);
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
      expect(listDrivers(again)).toEqual([{ id: "d-real", name: "Real Driver", plate: null, hasCode: false }]);
      again.close();

      // A database made before driver codes and plates gains the columns and keeps its drivers.
      const oldPath = join(dir, "old.db");
      const old = new Database(oldPath);
      old.exec(`CREATE TABLE drivers (id TEXT PRIMARY KEY, name TEXT NOT NULL); INSERT INTO drivers VALUES ('d-old', 'Old Driver');`);
      old.close();
      const upgraded = openDatabase(oldPath);
      expect(listDrivers(upgraded)).toEqual([{ id: "d-old", name: "Old Driver", plate: null, hasCode: false }]);
      upgraded.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("POST /drivers: an operator adds a driver; no login → 401, bad name → 400", async () => {
    const own = await createTestServer();
    try {
      const operator = await own.login(USER_A);
      const added = await own.app.inject({ method: "POST", url: "/drivers", headers: operator.auth, payload: { name: "  Ionescu Mihai ", plate: "CJ01AAA" } });
      expect(added.statusCode).toBe(201);
      const driver = added.json<{ id: string; name: string; code: string }>();
      expect(driver.name).toBe("Ionescu Mihai");
      expect(driver.id).toMatch(/^d-[0-9a-f]{8}$/);
      expect((await own.app.inject({ method: "GET", url: "/drivers", headers: operator.auth })).json()).toContainEqual({ id: driver.id, name: driver.name, plate: "CJ01AAA", hasCode: true });
      expect((await own.app.inject({ method: "POST", url: "/drivers", payload: { name: "Nobody" } })).statusCode).toBe(401);
      expect((await own.app.inject({ method: "POST", url: "/drivers", headers: operator.auth, payload: { name: "X" } })).statusCode).toBe(400);
    } finally {
      await own.close();
    }
  });
});
