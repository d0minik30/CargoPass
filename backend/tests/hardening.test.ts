/**
 * tests/hardening.test.ts
 * Proves: the server refuses to start with missing or weak secrets, sends
 * security headers, limits body size, and never leaks internals in errors.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config/env";
import { USER_A, createTestServer, testEnvVars, type TestServer } from "./helpers";

describe("configuration fails fast", () => {
  const without = (name: string): Record<string, string> => {
    const env = testEnvVars();
    delete env[name];
    return env;
  };

  it("accepts a complete, strong configuration", () => {
    const config = loadConfig(testEnvVars());
    expect(config.accessTokenTtlSeconds).toBe(900);
    expect(config.ai.provider).toBe("openai-compatible");
    expect(config.ai.model).toBe("test-model");
  });

  it("defaults to the local openai-compatible provider and requires AI_MODEL for it", () => {
    const env = testEnvVars();
    delete env["AI_PROVIDER"];
    delete env["AI_MODEL"];
    expect(() => loadConfig(env)).toThrow(/AI_MODEL/);
    const config = loadConfig({ ...env, AI_MODEL: "lfm3-1.7b", AI_BASE_URL: "http://localhost:11434/v1/" });
    expect(config.ai).toMatchObject({ provider: "openai-compatible", model: "lfm3-1.7b", baseUrl: "http://localhost:11434/v1" });
    expect(config.ai).toMatchObject({ timeoutMs: 600_000, maxTokens: 1024, temperature: 0.2, maxBodyBytes: 6_291_456 });
  });

  it("refuses a misconfigured AI provider", () => {
    expect(() => loadConfig(testEnvVars({ AI_PROVIDER: "anthropic" }))).toThrow(/ANTHROPIC_API_KEY/);
    expect(() => loadConfig(testEnvVars({ AI_PROVIDER: "skynet" }))).toThrow(/AI_PROVIDER/);
    // There is no offline mock in the app: the model is required.
    expect(() => loadConfig(testEnvVars({ AI_PROVIDER: "mock" }))).toThrow(/AI_PROVIDER/);
    expect(() => loadConfig(testEnvVars({ AI_BASE_URL: "file:///etc/passwd" }))).toThrow(/AI_BASE_URL/);
    const claude = loadConfig({ ...testEnvVars({ AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "sk-ant-test-0000000000" }), AI_MODEL: "" });
    expect(claude.ai.model).toBe("claude-sonnet-5-5");
  });

  it("refuses to start when DATA_KEY or JWT_SECRET is missing", () => {
    for (const name of ["DATA_KEY", "JWT_SECRET"]) {
      expect(() => loadConfig(without(name)), name).toThrow(new RegExp(name));
    }
  });

  it("refuses weak or placeholder secrets", () => {
    expect(() => loadConfig(testEnvVars({ JWT_SECRET: "short" }))).toThrow(/JWT_SECRET/);
    expect(() => loadConfig(testEnvVars({ JWT_SECRET: "change-me-change-me-change-me-change-me" }))).toThrow(/JWT_SECRET/);
    expect(() => loadConfig(testEnvVars({ DATA_KEY: "not-base64-and-too-short" }))).toThrow(/DATA_KEY/);
    expect(() => loadConfig(testEnvVars({ DATA_KEY: Buffer.alloc(32).toString("base64") }))).toThrow(/DATA_KEY/); // 32 zero bytes
  });

  it("never prints secret values in the error message", () => {
    const weak = "weak-secret-value-123";
    try {
      loadConfig(testEnvVars({ JWT_SECRET: weak }));
      expect.unreachable();
    } catch (error) {
      expect((error as Error).message).not.toContain(weak);
    }
  });
});

describe("HTTP hardening", () => {
  let server: TestServer;

  beforeAll(async () => {
    server = await createTestServer();
  });
  afterAll(async () => {
    await server.close();
  });

  it("GET /health works without login and reveals nothing sensitive", async () => {
    const response = await server.app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    expect(Object.keys(response.json()).sort()).toEqual(["ai", "status", "time"]);
    expect(response.json().ai).toEqual({ provider: "openai-compatible", model: "test-model" });
  });

  it("sends security headers and forbids caching", async () => {
    const response = await server.app.inject({ method: "GET", url: "/health" });
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-frame-options"]).toBeDefined();
    expect(response.headers["strict-transport-security"]).toBeDefined();
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["x-powered-by"]).toBeUndefined();
  });

  it("does not allow cross-origin browser calls by default", async () => {
    const response = await server.app.inject({ method: "GET", url: "/health", headers: { origin: "https://evil.example" } });
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("lets an allowed browser origin send PATCH (the web app edits shipments)", async () => {
    const web = await createTestServer({ env: { CORS_ORIGINS: "http://localhost:8081" } });
    const response = await web.app.inject({
      method: "OPTIONS",
      url: "/shipments/s-demo",
      headers: { origin: "http://localhost:8081", "access-control-request-method": "PATCH" },
    });
    await web.close();
    expect(response.headers["access-control-allow-methods"]).toContain("PATCH");
  });

  it("rejects bodies larger than the limit", async () => {
    const session = await server.login(USER_A);
    const response = await server.app.inject({
      method: "PATCH",
      url: "/shipments/s-demo",
      headers: session.auth,
      payload: { route: { borderCrossing: 1, endAddress: "x".repeat(200_000) } },
    });
    expect(response.statusCode).toBe(413);
    expect(response.json().error.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("answers unknown routes and broken JSON with generic errors", async () => {
    const unknown = await server.app.inject({ method: "GET", url: "/admin/secret-panel" });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json()).toEqual({ error: { code: "NOT_FOUND", message: "Not found." } });

    const brokenJson = await server.app.inject({
      method: "POST",
      url: "/auth/login",
      headers: { "content-type": "application/json" },
      payload: '{"email": ',
    });
    expect(brokenJson.statusCode).toBe(400);
    expect(brokenJson.json().error.code).toBe("BAD_REQUEST");
  });

  it("hides internal error details (no stack trace, no SQL) from the client", async () => {
    const session = await server.login(USER_A);
    // Force an unexpected failure: break the table the next request needs.
    server.ctx.db.exec("ALTER TABLE shipments RENAME TO shipments_broken");
    const response = await server.app.inject({ method: "GET", url: "/shipments", headers: session.auth });
    server.ctx.db.exec("ALTER TABLE shipments_broken RENAME TO shipments");

    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({ error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again later." } });
    expect(response.body).not.toMatch(/sqlite|no such table|stack|\.ts|node_modules/i);
  });
});
