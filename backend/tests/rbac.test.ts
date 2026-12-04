/**
 * tests/rbac.test.ts
 * Proves the access rules on the SERVER:
 *   - user A cannot read, change or delete user B's item (the key rule),
 *   - an admin can read all items,
 *   - the role guard lets only the listed roles through,
 *   - the role comes from the database, not from the token,
 *   - nothing works without a token.
 */
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthGuard } from "../src/middleware/authGuard";
import { registerErrorHandler } from "../src/middleware/errorHandler";
import { createRoleGuard } from "../src/middleware/roleGuard";
import { ADMIN, USER_A, USER_B, createItem, createTestServer, type Session, type TestServer } from "./helpers";

let server: TestServer;
let admin: Session;
let userA: Session;
let userB: Session;
let itemOfA: string;
let itemOfB: string;

beforeAll(async () => {
  server = await createTestServer();
  admin = await server.login(ADMIN);
  userA = await server.login(USER_A);
  userB = await server.login(USER_B);
  itemOfA = await createItem(server, userA, { title: "Item written by user A" });
  itemOfB = await createItem(server, userB, { title: "Item written by user B" });
});
afterAll(async () => {
  await server.close();
});

const get = (url: string, session?: Session) => server.app.inject({ method: "GET", url, headers: session?.auth ?? {} });

describe("item ownership", () => {
  it("user A can read their own item", async () => {
    const response = await get(`/items/${itemOfA}`, userA);
    expect(response.statusCode).toBe(200);
    expect(response.json().item.title).toBe("Item written by user A");
  });

  it("user A CANNOT read user B's item (404, and nothing leaks)", async () => {
    const response = await get(`/items/${itemOfB}`, userA);
    expect(response.statusCode).toBe(404);
    expect(response.body).not.toContain("user B");
  });

  it("gives the same answer for someone else's item and an item that does not exist", async () => {
    const foreign = await get(`/items/${itemOfB}`, userA);
    const missing = await get(`/items/${randomUUID()}`, userA);
    expect(foreign.statusCode).toBe(missing.statusCode);
    expect(foreign.json()).toEqual(missing.json());
  });

  it("user A CANNOT change or delete user B's item", async () => {
    const patch = await server.app.inject({ method: "PATCH", url: `/items/${itemOfB}`, headers: userA.auth, payload: { title: "Hijacked" } });
    const remove = await server.app.inject({ method: "DELETE", url: `/items/${itemOfB}`, headers: userA.auth });
    expect(patch.statusCode).toBe(404);
    expect(remove.statusCode).toBe(404);
    expect((await get(`/items/${itemOfB}`, userB)).json().item.title).toBe("Item written by user B");
  });

  it("a user's list contains only their own items", async () => {
    const items = (await get("/items", userA)).json().items as Array<{ id: string; ownerId: string }>;
    expect(items.map((item) => item.id)).toEqual([itemOfA]);
    expect(items.every((item) => item.ownerId === userA.user.id)).toBe(true);
  });

  it("an admin sees and can read all items", async () => {
    const ids = ((await get("/items", admin)).json().items as Array<{ id: string }>).map((item) => item.id);
    expect(ids).toEqual(expect.arrayContaining([itemOfA, itemOfB]));
    expect((await get(`/items/${itemOfB}`, admin)).statusCode).toBe(200);
  });

  it("the role comes from the database, not from what the token claims", async () => {
    // Demote the admin directly in the database: the old token must lose its power at once.
    server.ctx.db.prepare("UPDATE users SET role = 'user' WHERE id = ?").run(admin.user.id);
    expect((await get(`/items/${itemOfB}`, admin)).statusCode).toBe(404);
    server.ctx.db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(admin.user.id);
    expect((await get(`/items/${itemOfB}`, admin)).statusCode).toBe(200);
  });
});

describe("role guard", () => {
  it("allows only the listed roles (admin-only route)", async () => {
    // A tiny app with one admin-only route, built from the real guards.
    const app = Fastify({ logger: false });
    registerErrorHandler(app);
    const requireRole = createRoleGuard();
    app.get("/admin-only", { preHandler: [createAuthGuard(server.ctx), requireRole("admin")] }, async () => ({ ok: true }));

    const asUser = await app.inject({ method: "GET", url: "/admin-only", headers: userA.auth });
    expect(asUser.statusCode).toBe(403);
    expect(asUser.json().error.code).toBe("FORBIDDEN");
    expect((await app.inject({ method: "GET", url: "/admin-only", headers: admin.auth })).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/admin-only" })).statusCode).toBe(401);
    await app.close();
  });
});

describe("authentication is required everywhere", () => {
  it("every protected route answers 401 without a token", async () => {
    const routes = [
      { method: "GET", url: "/me" },
      { method: "GET", url: "/items" },
      { method: "POST", url: "/items" },
      { method: "GET", url: `/items/${itemOfA}` },
      { method: "PATCH", url: `/items/${itemOfA}` },
      { method: "DELETE", url: `/items/${itemOfA}` },
    ] as const;

    for (const route of routes) {
      const response = await server.app.inject(route);
      expect(response.statusCode, `${route.method} ${route.url}`).toBe(401);
    }
  });
});
