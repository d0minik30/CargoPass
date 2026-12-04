/**
 * tests/drivers.test.ts
 *
 * Proves: the two demo drivers exist without any account and GET /drivers
 * lists them without a login.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestServer, type TestServer } from "./helpers";

let server: TestServer;
beforeAll(async () => {
  server = await createTestServer();
});
afterAll(async () => {
  await server.close();
});

describe("drivers", () => {
  it("lists the demo drivers without a login", async () => {
    const response = await server.app.inject({ method: "GET", url: "/drivers" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      { id: "d-1", name: "Kovács István" },
      { id: "d-2", name: "Pop Andrei" },
    ]);
  });
});
