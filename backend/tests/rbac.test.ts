/**
 * tests/rbac.test.ts
 * Proves the access rules on the SERVER:
 *   - the role guard lets only the listed roles through,
 *   - the role comes from the database, not from the token,
 *   - nothing protected works without a token.
 */
import Fastify, { type FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthGuard } from "../src/middleware/authGuard";
import { registerErrorHandler } from "../src/middleware/errorHandler";
import { createRoleGuard } from "../src/middleware/roleGuard";
import { ADMIN, USER_A, createTestServer, type Session, type TestServer } from "./helpers";

let server: TestServer;
let admin: Session;
let userA: Session;
let adminApp: FastifyInstance;

beforeAll(async () => {
  server = await createTestServer();
  admin = await server.login(ADMIN);
  userA = await server.login(USER_A);
  // A tiny app with one admin-only route, built from the real guards.
  adminApp = Fastify({ logger: false });
  registerErrorHandler(adminApp);
  adminApp.get("/admin-only", { preHandler: [createAuthGuard(server.ctx), createRoleGuard()("admin")] }, async () => ({ ok: true }));
});
afterAll(async () => {
  await adminApp.close();
  await server.close();
});

const adminOnly = (session?: Session) => adminApp.inject({ method: "GET", url: "/admin-only", headers: session?.auth ?? {} });

describe("role guard", () => {
  it("allows only the listed roles (admin-only route)", async () => {
    const asUser = await adminOnly(userA);
    expect(asUser.statusCode).toBe(403);
    expect(asUser.json().error.code).toBe("FORBIDDEN");
    expect((await adminOnly(admin)).statusCode).toBe(200);
    expect((await adminOnly()).statusCode).toBe(401);
  });

  it("the role comes from the database, not from what the token claims", async () => {
    // Demote the admin directly in the database: the old token must lose its power at once.
    server.ctx.db.prepare("UPDATE users SET role = 'user' WHERE id = ?").run(admin.user.id);
    expect((await adminOnly(admin)).statusCode).toBe(403);
    server.ctx.db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(admin.user.id);
    expect((await adminOnly(admin)).statusCode).toBe(200);
  });
});

describe("authentication is required everywhere", () => {
  it("every protected route answers 401 without a token", async () => {
    const routes = [
      { method: "GET", url: "/me" },
      { method: "GET", url: "/shipments" },
      { method: "POST", url: "/shipments" },
      { method: "GET", url: "/shipments/s-demo" },
      { method: "PATCH", url: "/shipments/s-demo" },
      { method: "POST", url: "/shipments/s-demo/documents" },
      { method: "POST", url: "/shipments/s-demo/approve" },
    ] as const;

    for (const route of routes) {
      const response = await server.app.inject(route);
      expect(response.statusCode, `${route.method} ${route.url}`).toBe(401);
    }
  });
});
