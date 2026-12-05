/**
 * tests/officeLogin.test.ts
 * Proves: with OFFICE_LOGIN=off the office side works without a token (as the office account,
 * which cannot log in), a real token still names its own user, and "on" still asks for a login.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { USER_A, createTestServer, type TestServer } from "./helpers";

let open: TestServer;
let locked: TestServer;

beforeAll(async () => {
  open = await createTestServer({ env: { OFFICE_LOGIN: "off" } });
  locked = await createTestServer();
});
afterAll(async () => {
  await open.close();
  await locked.close();
});

describe("OFFICE_LOGIN", () => {
  it("off: no token acts as the office account", async () => {
    const me = await open.app.inject({ method: "GET", url: "/me" });
    expect(me.statusCode).toBe(200);
    expect(me.json().user).toMatchObject({ id: "u-office", role: "admin" });
    const list = await open.app.inject({ method: "GET", url: "/shipments" });
    expect(list.statusCode).toBe(200);
  });

  it("off: a real token still names its user; nobody can log in as the office", async () => {
    const session = await open.login(USER_A);
    const me = await open.app.inject({ method: "GET", url: "/me", headers: session.auth });
    expect(me.json().user.email).toBe(USER_A);
    const login = await open.app.inject({ method: "POST", url: "/auth/login", payload: { email: "office@office.local", password: "a-long-enough-password" } });
    expect(login.statusCode).toBe(401);
  });

  it("on: no token is refused", async () => {
    expect((await locked.app.inject({ method: "GET", url: "/me" })).statusCode).toBe(401);
  });
});
