/**
 * tests/driverLogin.test.ts
 *
 * Proves: the CNP is checked (digits, date, check digit), stored only as a keyed hash and never
 * answered or logged; one CNP = one driver; drivers sign in with CNP (+ PIN) and get a token
 * for their own routes only; wrong CNP and wrong PIN look the same; tries are limited; logout,
 * a new PIN, the office's sign-out and deleting the driver all end the sign-in; an old database
 * gets the new columns.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDatabase } from "../src/db/database";
import { createAttemptLimiter, driverLogin } from "../src/modules/drivers/driverAuth.service";
import { isValidCnp } from "../src/security/cnp";
import { USER_A, createTestServer, type Session, type TestServer } from "./helpers";

const CNP_A = "1800101123450";
const CNP_B = "2851231123462";
const CNP_LEAP = "5000229123471"; // born 2000-02-29
const CNP_FEB_30 = "1990230123458"; // right check digit, no such date

let server: TestServer;
let operator: Session;
beforeAll(async () => {
  server = await createTestServer();
  operator = await server.login(USER_A);
});
afterAll(async () => {
  await server.close();
});

const inject = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object, headers: Record<string, string> = {}) =>
  server.app.inject({ method, url, payload, headers });
const addDriver = (payload: object) => inject("POST", "/drivers", payload, operator.auth);
const login = (payload: object) => inject("POST", "/drivers/login", payload);
const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
const code = (r: { json: () => unknown }) => (r.json() as { error: { code: string } }).error.code;

describe("CNP check", () => {
  it("needs 13 digits, a real date and the check digit", () => {
    for (const ok of [CNP_A, CNP_B, CNP_LEAP]) expect(isValidCnp(ok)).toBe(true);
    expect(isValidCnp(CNP_FEB_30)).toBe(false);
    expect(isValidCnp("1800101123451")).toBe(false); // wrong check digit
    expect(isValidCnp("0800101123450")).toBe(false);
    expect(isValidCnp("180010112345")).toBe(false);
  });
});

describe("the office adds a driver with a CNP", () => {
  it("answers { id, name } only; stores a hash, never the CNP", async () => {
    const added = await addDriver({ name: "Ionescu Mihai", cnp: CNP_A, pin: "4821" });
    expect(added.statusCode).toBe(201);
    expect(Object.keys(added.json()).sort()).toEqual(["id", "name"]);
    const row = server.ctx.db.prepare(`SELECT * FROM drivers WHERE id = ?`).get(added.json().id) as Record<string, string>;
    expect(JSON.stringify(row)).not.toContain(CNP_A);
    expect(JSON.stringify(row)).not.toContain("4821");
    expect(row.cnp_hash).toMatch(/^[0-9a-f]{64}$/);

    const list = await inject("GET", "/drivers", undefined, operator.auth);
    expect(list.json()).toContainEqual({ id: added.json().id, name: "Ionescu Mihai", hasCnp: true, hasPin: true });
    expect(list.body).not.toContain(CNP_A);
  });

  it("400 INVALID_CNP, 409 CNP_TAKEN, 400 for a bad PIN", async () => {
    const bad = await addDriver({ name: "Bad Date", cnp: CNP_FEB_30 });
    expect([bad.statusCode, code(bad)]).toEqual([400, "INVALID_CNP"]);
    expect(bad.body).not.toContain(CNP_FEB_30);
    const taken = await addDriver({ name: "Same Person", cnp: CNP_A });
    expect([taken.statusCode, code(taken)]).toEqual([409, "CNP_TAKEN"]);
    expect((await addDriver({ name: "Short Pin", cnp: CNP_LEAP, pin: "12" })).statusCode).toBe(400);
    expect((await inject("POST", "/drivers", { name: "No Office", cnp: CNP_LEAP })).statusCode).toBe(401);
  });

  it("PATCH sets the CNP of a driver who had none; another driver's CNP is 409", async () => {
    expect((await inject("PATCH", "/drivers/d-2", { cnp: CNP_B }, operator.auth)).json()).toEqual({ id: "d-2", name: "Pop Andrei" });
    expect((await login({ cnp: CNP_B })).statusCode).toBe(200);
    const taken = await inject("PATCH", "/drivers/d-1", { cnp: CNP_B }, operator.auth);
    expect([taken.statusCode, code(taken)]).toEqual([409, "CNP_TAKEN"]);
    expect((await inject("PATCH", "/drivers/d-2", { cnp: CNP_B }, operator.auth)).statusCode).toBe(200); // own CNP again
    expect((await inject("PATCH", "/drivers/d-2", {}, operator.auth)).statusCode).toBe(400);
  });
});

describe("driver login", () => {
  it("CNP + PIN → the driver and a token for their own routes only", async () => {
    const response = await login({ cnp: CNP_A, pin: "4821" });
    expect(response.statusCode).toBe(200);
    const { driver, token } = response.json<{ driver: { id: string; name: string }; token: string }>();
    expect(driver.name).toBe("Ionescu Mihai");
    expect(response.body).not.toContain(CNP_A);

    expect((await inject("GET", `/drivers/${driver.id}/trips`, undefined, bearer(token))).statusCode).toBe(200);
    expect((await inject("GET", "/drivers/d-1/trips", undefined, bearer(token))).statusCode).toBe(403);
    expect((await inject("POST", "/drivers/d-1/trips/s-road-2/delivered", undefined, bearer(token))).statusCode).toBe(403);
    // A driver token is not an office token, and an office token is not a driver token.
    expect((await inject("GET", "/shipments", undefined, bearer(token))).statusCode).toBe(401);
    expect((await inject("GET", `/drivers/${driver.id}/trips`, undefined, operator.auth)).statusCode).toBe(401);
  });

  it("wrong CNP, wrong PIN and a missing PIN get the same 401 WRONG_CREDENTIALS", async () => {
    const answers = await Promise.all([
      login({ cnp: CNP_LEAP, pin: "4821" }), // nobody has it
      login({ cnp: CNP_A, pin: "0000" }),
      login({ cnp: CNP_A }),
      login({ cnp: "1800101123451" }), // not a valid CNP
    ]);
    for (const a of answers) {
      expect(a.statusCode).toBe(401);
      expect(a.json()).toEqual(answers[0]!.json());
    }
    expect(code(answers[0]!)).toBe("WRONG_CREDENTIALS");
  });

  it("logs a failed try without the CNP", async () => {
    const lines: unknown[] = [];
    const log = { warn: (...args: unknown[]) => void lines.push(args) };
    await expect(driverLogin(server.ctx, { cnp: CNP_LEAP }, "1.2.3.4", createAttemptLimiter(100), log)).rejects.toMatchObject({ code: "WRONG_CREDENTIALS" });
    expect(lines).toHaveLength(1);
    expect(JSON.stringify(lines)).not.toContain(CNP_LEAP);
  });

  it("logout ends this phone's sign-in only; a new PIN or the office's sign-out ends all", async () => {
    const one = (await login({ cnp: CNP_A, pin: "4821" })).json<{ driver: { id: string }; token: string }>();
    const two = (await login({ cnp: CNP_A, pin: "4821" })).json<{ token: string }>();
    const trips = (token: string) => inject("GET", `/drivers/${one.driver.id}/trips`, undefined, bearer(token));

    expect((await inject("POST", "/drivers/logout", undefined, bearer(one.token))).statusCode).toBe(204);
    expect((await trips(one.token)).statusCode).toBe(401);
    expect((await trips(two.token)).statusCode).toBe(200);
    expect((await inject("POST", "/drivers/logout")).statusCode).toBe(204); // no token: still fine

    expect((await inject("DELETE", `/drivers/${one.driver.id}/sessions`, undefined, operator.auth)).statusCode).toBe(204);
    expect((await trips(two.token)).statusCode).toBe(401);
    expect((await inject("DELETE", `/drivers/${one.driver.id}/sessions`)).statusCode).toBe(401);

    const three = (await login({ cnp: CNP_A, pin: "4821" })).json<{ token: string }>();
    await inject("PATCH", `/drivers/${one.driver.id}`, { pin: "7777" }, operator.auth);
    expect((await trips(three.token)).statusCode).toBe(401);
    expect((await login({ cnp: CNP_A, pin: "4821" })).statusCode).toBe(401);
    expect((await login({ cnp: CNP_A, pin: "7777" })).statusCode).toBe(200);
    // pin: null removes it: the CNP alone signs in.
    await inject("PATCH", `/drivers/${one.driver.id}`, { pin: null }, operator.auth);
    expect((await login({ cnp: CNP_A })).statusCode).toBe(200);
  });

  it("cnp: null removes the CNP: signed out, cannot sign in, the CNP is free again", async () => {
    const id = (await addDriver({ name: "No Cnp Later", cnp: CNP_LEAP })).json<{ id: string }>().id;
    const { token } = (await login({ cnp: CNP_LEAP })).json<{ token: string }>();
    expect((await inject("PATCH", `/drivers/${id}`, { cnp: null }, operator.auth)).statusCode).toBe(200);
    expect((await inject("GET", `/drivers/${id}/trips`, undefined, bearer(token))).statusCode).toBe(401);
    expect((await login({ cnp: CNP_LEAP })).statusCode).toBe(401);
    expect((await inject("GET", "/drivers", undefined, operator.auth)).json()).toContainEqual({ id, name: "No Cnp Later", hasCnp: false, hasPin: false });
    await inject("DELETE", `/drivers/${id}`, undefined, operator.auth);
  });

  it("deleting a driver removes their CNP and ends their sign-ins", async () => {
    const id = (await addDriver({ name: "Short Stay", cnp: CNP_LEAP })).json<{ id: string }>().id;
    const { token } = (await login({ cnp: CNP_LEAP })).json<{ token: string }>();
    expect((await inject("DELETE", `/drivers/${id}`, undefined, operator.auth)).statusCode).toBe(204);
    expect((await inject("GET", `/drivers/${id}/trips`, undefined, bearer(token))).statusCode).toBe(401);
    expect((await login({ cnp: CNP_LEAP })).statusCode).toBe(401);
    // The CNP is gone with the row: a new driver can take it.
    expect((await addDriver({ name: "Next Driver", cnp: CNP_LEAP })).statusCode).toBe(201);
  });
});

describe("rate limit", () => {
  it("per phone and per CNP: then 429 TOO_MANY_ATTEMPTS", async () => {
    const limited = await createTestServer({ env: { LOGIN_RATE_LIMIT_MAX: "3" } });
    try {
      const tryLogin = (cnp: string, ip: string) =>
        limited.app.inject({ method: "POST", url: "/drivers/login", payload: { cnp }, remoteAddress: ip });
      for (let i = 0; i < 3; i++) expect((await tryLogin(CNP_A, "10.0.0.1")).statusCode).toBe(401);
      const blocked = await tryLogin(CNP_B, "10.0.0.1"); // same phone, another CNP
      expect([blocked.statusCode, code(blocked)]).toEqual([429, "TOO_MANY_ATTEMPTS"]);
      for (let i = 0; i < 2; i++) await tryLogin(CNP_LEAP, `10.0.1.${i}`);
      expect((await tryLogin(CNP_LEAP, "10.0.1.9")).statusCode).toBe(401); // 3rd try of this CNP
      expect((await tryLogin(CNP_LEAP, "10.0.1.10")).statusCode).toBe(429); // same CNP, new phone
    } finally {
      await limited.close();
    }
  });
});

describe("older databases", () => {
  it("get the CNP and PIN columns and keep their drivers", () => {
    const dir = mkdtempSync(join(tmpdir(), "driver-login-"));
    try {
      const path = join(dir, "old.db");
      const old = new Database(path);
      old.exec(`CREATE TABLE drivers (id TEXT PRIMARY KEY, name TEXT NOT NULL); INSERT INTO drivers VALUES ('d-old', 'Old Driver');`);
      old.close();
      const db = openDatabase(path);
      const columns = (db.prepare(`PRAGMA table_info(drivers)`).all() as Array<{ name: string }>).map((c) => c.name);
      expect(columns).toEqual(expect.arrayContaining(["cnp_hash", "pin_hash"]));
      expect(db.prepare(`SELECT name FROM drivers`).all()).toEqual([{ name: "Old Driver" }]);
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
