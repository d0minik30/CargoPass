/**
 * tests/items.test.ts
 * Proves the generic items module: full CRUD for the owner, validation,
 * idempotent create, and data stored as JSON.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { USER_A, createItem, createTestServer, type Session, type TestServer } from "./helpers";

let server: TestServer;
let user: Session;

beforeAll(async () => {
  server = await createTestServer();
  user = await server.login(USER_A);
});
afterAll(async () => {
  await server.close();
});

const call = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) =>
  server.app.inject({ method, url, headers: user.auth, ...(payload ? { payload } : {}) });

describe("items CRUD", () => {
  it("creates an item with defaults and returns it", async () => {
    const response = await call("POST", "/items", { title: "  First item  " });
    expect(response.statusCode).toBe(201);
    const item = response.json().item;
    expect(item).toMatchObject({ title: "First item", status: "open", data: {}, ownerId: user.user.id });
    expect(item.id).toEqual(expect.any(String));
  });

  it("stores and returns the free-form data object", async () => {
    const id = await createItem(server, user, { title: "With data", status: "draft", data: { color: "red", count: 3 } });
    const item = (await call("GET", `/items/${id}`)).json().item;
    expect(item.status).toBe("draft");
    expect(item.data).toEqual({ color: "red", count: 3 });
  });

  it("lists the user's items, newest first", async () => {
    const id = await createItem(server, user, { title: "Newest" });
    const items = (await call("GET", "/items")).json().items as Array<{ id: string }>;
    expect(items[0]!.id).toBe(id);
  });

  it("updates title, status and data", async () => {
    const id = await createItem(server, user, { title: "Before" });
    const response = await call("PATCH", `/items/${id}`, { title: "After", status: "done", data: { note: "x" } });
    expect(response.statusCode).toBe(200);
    expect(response.json().item).toMatchObject({ title: "After", status: "done", data: { note: "x" } });
  });

  it("deletes an item", async () => {
    const id = await createItem(server, user, { title: "To delete" });
    expect((await call("DELETE", `/items/${id}`)).statusCode).toBe(204);
    expect((await call("GET", `/items/${id}`)).statusCode).toBe(404);
  });
});

describe("validation", () => {
  it("rejects a missing title, unknown fields and a bad status", async () => {
    for (const payload of [{}, { title: "x", ownerId: randomUUID() }, { title: "x", status: "NOT VALID!" }]) {
      const response = await call("POST", "/items", payload);
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
      expect(response.json().error.code).toBe("VALIDATION_ERROR");
    }
  });

  it("rejects an empty PATCH and a non-uuid id", async () => {
    const id = await createItem(server, user);
    expect((await call("PATCH", `/items/${id}`, {})).statusCode).toBe(400);
    expect((await call("GET", "/items/not-a-uuid")).statusCode).toBe(400);
  });

  it("rejects a data object that is too large", async () => {
    const response = await call("POST", "/items", { title: "Big", data: { text: "x".repeat(20_000) } });
    expect(response.statusCode).toBe(400);
  });
});

describe("idempotent create", () => {
  it("returns the same item when the phone retries with the same clientRequestId", async () => {
    const clientRequestId = randomUUID();
    const first = await call("POST", "/items", { title: "Once", clientRequestId });
    const retry = await call("POST", "/items", { title: "Once", clientRequestId });
    expect(first.statusCode).toBe(201);
    expect(retry.statusCode).toBe(200);
    expect(retry.json().item.id).toBe(first.json().item.id);
  });
});
