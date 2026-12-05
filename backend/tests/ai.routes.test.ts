/**
 * tests/ai.routes.test.ts
 * Proves the AI routes end to end with the test AI (tests/mockAi.ts: no
 * model, no network): login required, unknown task rejected, valid output returned,
 * big photo bodies accepted only on /ai/run, per-user rate limit.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { USER_A, USER_B, createTestServer, type Session, type TestServer } from "./helpers";

/** 1x1 transparent PNG. */
const PNG_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

let server: TestServer;
let user: Session;

beforeAll(async () => {
  server = await createTestServer();
  user = await server.login(USER_A);
});
afterAll(async () => {
  await server.close();
});

const run = (payload: object, session: Session | undefined = user) =>
  server.app.inject({ method: "POST", url: "/ai/run", headers: session?.auth ?? {}, payload });

describe("AI routes", () => {
  it("require login", async () => {
    for (const route of [
      { method: "GET", url: "/ai/tasks" },
      { method: "GET", url: "/ai/health" },
      { method: "POST", url: "/ai/run" },
    ] as const) {
      expect((await server.app.inject(route)).statusCode, route.url).toBe(401);
    }
  });

  it("GET /ai/tasks lists the example tasks and the shipment reader", async () => {
    const tasks = (await server.app.inject({ method: "GET", url: "/ai/tasks", headers: user.auth })).json().tasks;
    expect(tasks).toEqual([
      { id: "extract", description: expect.any(String), acceptsImage: true },
      { id: "classify", description: expect.any(String), acceptsImage: false },
      { id: "shipment-extract", description: expect.any(String), acceptsImage: true },
    ]);
  });

  it("GET /ai/health returns provider, model and reachability", async () => {
    const health = (await server.app.inject({ method: "GET", url: "/ai/health", headers: user.auth })).json();
    expect(health).toEqual({ provider: "openai-compatible", model: "test-model", reachable: true });
  });

  it("rejects an unknown task with 400 UNKNOWN_TASK", async () => {
    const response = await run({ task: "launch-rockets", input: {} });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("UNKNOWN_TASK");
  });

  it("rejects invalid task input with 400 VALIDATION_ERROR", async () => {
    const response = await run({ task: "classify", input: { text: "hi" } });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("VALIDATION_ERROR");
  });

  it("runs classify end to end with the test AI", async () => {
    const response = await run({ task: "classify", input: { text: "This is clearly a bug", labels: ["question", "bug"] } });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body).toMatchObject({ task: "classify", provider: "openai-compatible", model: "test-model", output: { label: "bug" } });
    expect(body.durationMs).toEqual(expect.any(Number));
  });

  it("runs extract with a photo bigger than the global body limit", async () => {
    // ~100 KB of base64: above BODY_LIMIT_BYTES (64 KB), below AI_MAX_BODY_BYTES.
    const padded = PNG_BASE64 + "A".repeat(100_000);
    const response = await run({ task: "extract", input: { text: "name: Ana", fields: ["name", "city"], imageBase64: padded } });
    expect(response.statusCode).toBe(200);
    expect(response.json().output).toEqual({ name: "Ana", city: null });

    // The same size is still refused on other routes.
    const other = await server.app.inject({ method: "PATCH", url: "/shipments/s-demo", headers: user.auth, payload: { route: { borderCrossing: 1, endAddress: padded } } });
    expect(other.statusCode).toBe(413);
  });
});

describe("AI rate limit", () => {
  it("is counted per user", async () => {
    const limited = await createTestServer({ env: { AI_RATE_LIMIT_MAX: "2" } });
    const a = await limited.login(USER_A);
    const b = await limited.login(USER_B);
    const call = (session: Session) => limited.app.inject({ method: "GET", url: "/ai/health", headers: session.auth });

    expect((await call(a)).statusCode).toBe(200);
    expect((await call(a)).statusCode).toBe(200);
    expect((await call(a)).statusCode).toBe(429);
    // Another user from the same IP still has their own budget.
    expect((await call(b)).statusCode).toBe(200);
    await limited.close();
  });
});
