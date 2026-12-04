/**
 * tests/drivers.test.ts
 *
 * Proves: seeded drivers can log in with role "driver"; GET /drivers lists
 * them for operators and admins only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ADMIN, DRIVER_1, USER_A, createTestServer, type TestServer } from "./helpers";

let server: TestServer;
beforeAll(async () => {
  server = await createTestServer();
});
afterAll(async () => {
  await server.close();
});

describe("drivers", () => {
  it("a seeded driver logs in with role driver", async () => {
    const session = await server.login(DRIVER_1);
    expect(session.user.role).toBe("driver");
  });

  it("operators and admins get the driver list", async () => {
    for (const email of [USER_A, ADMIN]) {
      const session = await server.login(email);
      const response = await server.app.inject({ method: "GET", url: "/drivers", headers: session.auth });
      expect(response.statusCode).toBe(200);
      const names = response.json<{ drivers: { id: string; name: string }[] }>().drivers.map((d) => d.name);
      expect(names).toEqual(["Kovács István", "Pop Andrei"]);
    }
  });

  it("drivers and anonymous callers cannot list drivers", async () => {
    const driver = await server.login(DRIVER_1);
    expect((await server.app.inject({ method: "GET", url: "/drivers", headers: driver.auth })).statusCode).toBe(403);
    expect((await server.app.inject({ method: "GET", url: "/drivers" })).statusCode).toBe(401);
  });
});
