/**
 * tests/company.test.ts
 *
 * Proves: GET /company answers our company as declared to ANAF, to the office only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { USER_A, createTestServer, type TestServer } from "./helpers";

let server: TestServer;
beforeAll(async () => {
  server = await createTestServer();
});
afterAll(async () => {
  await server.close();
});

describe("GET /company", () => {
  it("answers the declarant's name and CUI; no login → 401", async () => {
    expect((await server.app.inject({ method: "GET", url: "/company" })).statusCode).toBe(401);
    const operator = await server.login(USER_A);
    const response = await server.app.inject({ method: "GET", url: "/company", headers: operator.auth });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ name: "DEMO INDUSTRIE SRL", cui: "90000650" });
  });
});
