/**
 * tests/auth.test.ts
 * Proves: registration creates normal users only, login works and leaks nothing, access tokens are verified
 * strictly, refresh tokens rotate, and REUSING an old refresh token revokes
 * the whole token family.
 */
import jwt from "jsonwebtoken";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { JWT_AUDIENCE, JWT_ISSUER } from "../src/security/tokens";
import { ADMIN, USER_A, createTestServer, type TestServer } from "./helpers";

let server: TestServer;

beforeAll(async () => {
  server = await createTestServer();
});
afterAll(async () => {
  await server.close();
});

const refresh = (refreshToken: string) =>
  server.app.inject({ method: "POST", url: "/auth/refresh", payload: { refreshToken } });

describe("register", () => {
  const register = (payload: object) => server.app.inject({ method: "POST", url: "/auth/register", payload });

  it("creates a normal user, logs them in and returns tokens", async () => {
    const response = await register({ email: "New.Person@Example.test", password: "a-long-enough-password" });
    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.user).toEqual({ id: expect.any(String), email: "new.person@example.test", role: "user" });
    expect(body.accessToken).toEqual(expect.any(String));
    expect(response.body).not.toContain("a-long-enough-password");

    const me = await server.app.inject({ method: "GET", url: "/me", headers: { authorization: `Bearer ${body.accessToken}` } });
    expect(me.json().user.role).toBe("user");
  });

  it("can never create an admin, even when asked to", async () => {
    const response = await register({ email: "sneaky@example.test", password: "a-long-enough-password", role: "admin" });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects short passwords and duplicate emails", async () => {
    expect((await register({ email: "short@example.test", password: "too-short" })).statusCode).toBe(400);
    const duplicate = await register({ email: USER_A, password: "a-long-enough-password" });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json().error.code).toBe("EMAIL_TAKEN");
  });
});

describe("login", () => {
  it("returns tokens and the user, but never the password hash", async () => {
    const response = await server.app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: USER_A, password: server.passwords[USER_A] },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.user).toEqual({ id: expect.any(String), email: USER_A, role: "user" });
    expect(body.expiresIn).toBe(900); // 15 minutes
    expect(response.body).not.toContain("argon2");
    expect(response.body).not.toContain("passwordHash");
  });

  it("gives the SAME answer for a wrong password and an unknown email", async () => {
    const wrongPassword = await server.app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: USER_A, password: "definitely-wrong-password" },
    });
    const unknownEmail = await server.app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "nobody@example.test", password: "definitely-wrong-password" },
    });
    expect(wrongPassword.statusCode).toBe(401);
    expect(unknownEmail.statusCode).toBe(401);
    expect(wrongPassword.json()).toEqual(unknownEmail.json());
    expect(wrongPassword.json().error.code).toBe("INVALID_CREDENTIALS");
  });

  it("stores passwords as argon2id hashes", () => {
    const row = server.ctx.db.prepare("SELECT password_hash AS hash FROM users WHERE email = ?").get(USER_A) as { hash: string };
    expect(row.hash.startsWith("$argon2id$")).toBe(true);
    expect(row.hash).not.toContain(server.passwords[USER_A]!);
  });

  it("rejects malformed input with a validation error", async () => {
    const response = await server.app.inject({ method: "POST", url: "/auth/login", payload: { email: "not-an-email" } });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("VALIDATION_ERROR");
  });
});

describe("access token", () => {
  it("GET /me works with a valid token and fails without one", async () => {
    const session = await server.login(ADMIN);
    const ok = await server.app.inject({ method: "GET", url: "/me", headers: session.auth });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().user.role).toBe("admin");

    const missing = await server.app.inject({ method: "GET", url: "/me" });
    expect(missing.statusCode).toBe(401);
  });

  it("rejects garbage, expired, wrongly signed and unsigned ('alg: none') tokens", async () => {
    const session = await server.login(ADMIN);
    const claims = { role: "admin" };
    const options = { subject: session.user.id, issuer: JWT_ISSUER, audience: JWT_AUDIENCE };

    const expired = jwt.sign(claims, server.ctx.config.jwtSecret, { ...options, expiresIn: -60 });
    const wrongSecret = jwt.sign(claims, "a-completely-different-signing-secret-000", { ...options, expiresIn: 60 });
    const unsigned = jwt.sign(claims, "", { ...options, algorithm: "none" });
    const wrongAudience = jwt.sign(claims, server.ctx.config.jwtSecret, { ...options, audience: "other-app", expiresIn: 60 });

    for (const token of ["garbage", expired, wrongSecret, unsigned, wrongAudience]) {
      const response = await server.app.inject({ method: "GET", url: "/me", headers: { authorization: `Bearer ${token}` } });
      expect(response.statusCode).toBe(401);
    }
  });
});

describe("refresh token rotation", () => {
  it("stores only a hash of the refresh token", async () => {
    const session = await server.login(USER_A);
    const secret = session.refreshToken.split(".")[1]!;
    const rows = server.ctx.db.prepare("SELECT token_hash AS hash FROM refresh_tokens").all() as Array<{ hash: string }>;
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => !row.hash.includes(secret))).toBe(true);
  });

  it("exchanges a refresh token for a new pair", async () => {
    const session = await server.login(USER_A);
    const response = await refresh(session.refreshToken);
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.refreshToken).not.toBe(session.refreshToken);

    const me = await server.app.inject({ method: "GET", url: "/me", headers: { authorization: `Bearer ${body.accessToken}` } });
    expect(me.statusCode).toBe(200);
  });

  it("REUSE DETECTION: using an old refresh token again revokes the whole family", async () => {
    const session = await server.login(USER_A);

    // Legitimate rotation: token 1 -> token 2.
    const second = (await refresh(session.refreshToken)).json().refreshToken as string;

    // A thief (or the victim) presents token 1 again.
    const reuse = await refresh(session.refreshToken);
    expect(reuse.statusCode).toBe(401);
    expect(reuse.json().error.code).toBe("INVALID_REFRESH_TOKEN");

    // Token 2 was valid a moment ago, but its family is now revoked.
    const afterReuse = await refresh(second);
    expect(afterReuse.statusCode).toBe(401);
  });

  it("does not affect other logins of the same user (different family)", async () => {
    const phone = await server.login(USER_A);
    const tablet = await server.login(USER_A);
    await refresh(phone.refreshToken);
    await refresh(phone.refreshToken); // reuse -> phone family revoked
    expect((await refresh(tablet.refreshToken)).statusCode).toBe(200);
  });

  it("rejects unknown, malformed and tampered refresh tokens", async () => {
    const session = await server.login(USER_A);
    const [id] = session.refreshToken.split(".");
    const forged = `${id}.${"A".repeat(43)}`; // right id, wrong secret
    for (const token of ["x".repeat(30), `${"0".repeat(36)}.${"A".repeat(43)}`, forged]) {
      expect((await refresh(token)).statusCode).not.toBe(200);
    }
    // The real token still works: a wrong guess must not lock the user out.
    expect((await refresh(session.refreshToken)).statusCode).toBe(200);
  });

  it("logout revokes the session", async () => {
    const session = await server.login(USER_A);
    const logout = await server.app.inject({ method: "POST", url: "/auth/logout", payload: { refreshToken: session.refreshToken } });
    expect(logout.statusCode).toBe(204);
    expect((await refresh(session.refreshToken)).statusCode).toBe(401);
  });
});

describe("login and sign-up rate limit", () => {
  it("blocks password guessing after the configured number of attempts", async () => {
    const limited = await createTestServer({ env: { LOGIN_RATE_LIMIT_MAX: "3" } });
    const attempt = () =>
      limited.app.inject({ method: "POST", url: "/auth/login", payload: { email: USER_A, password: "guess-guess-guess" } });

    for (let i = 0; i < 3; i++) expect((await attempt()).statusCode).toBe(401);
    const blocked = await attempt();
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().error.code).toBe("RATE_LIMITED");
    await limited.close();
  });

  it("limits sign-ups the same way", async () => {
    const limited = await createTestServer({ env: { LOGIN_RATE_LIMIT_MAX: "2" } });
    const attempt = (n: number) =>
      limited.app.inject({ method: "POST", url: "/auth/register", payload: { email: `bulk${n}@example.test`, password: "a-long-enough-password" } });

    expect((await attempt(1)).statusCode).toBe(201);
    expect((await attempt(2)).statusCode).toBe(201);
    expect((await attempt(3)).statusCode).toBe(429);
    await limited.close();
  });
});
