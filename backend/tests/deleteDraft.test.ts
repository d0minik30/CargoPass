/**
 * tests/deleteDraft.test.ts
 *
 * Proves: the office can delete a draft or a shipment still in review, with its stored papers;
 * a shipment that was approved or sent cannot be deleted; the route needs a login.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Shipment } from "../src/modules/shipments/shipments.types";
import { USER_A, createTestServer, type Session, type TestServer } from "./helpers";

const PNG_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

let server: TestServer;
let operator: Session;

beforeAll(async () => {
  server = await createTestServer();
  operator = await server.login(USER_A);
});
afterAll(async () => {
  await server.close();
});

describe("DELETE /shipments/:id", () => {
  it("deletes a draft and its stored papers", async () => {
    const draft = (await server.app.inject({ method: "POST", url: "/shipments", headers: operator.auth })).json<Shipment>();
    const withPaper = (await server.app.inject({
      method: "POST", url: `/shipments/${draft.id}/documents`, headers: operator.auth,
      payload: { kind: "invoice", imageBase64: `data:image/png;base64,${PNG_BASE64}` },
    })).json<Shipment>();
    const uri = withPaper.documents[0]!.uri;

    const deleted = await server.app.inject({ method: "DELETE", url: `/shipments/${draft.id}`, headers: operator.auth });
    expect(deleted.statusCode).toBe(204);
    expect((await server.app.inject({ method: "GET", url: `/shipments/${draft.id}`, headers: operator.auth })).statusCode).toBe(404);
    expect((await server.app.inject({ method: "GET", url: uri, headers: operator.auth })).statusCode).toBe(404);
  });

  it("refuses a shipment that was approved or sent", async () => {
    const response = await server.app.inject({ method: "DELETE", url: "/shipments/s-not-needed", headers: operator.auth });
    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe("WRONG_STATUS");
    expect((await server.app.inject({ method: "GET", url: "/shipments/s-not-needed", headers: operator.auth })).statusCode).toBe(200);
  });

  it("deletes a shipment still in review (Remove shipment on Review)", async () => {
    expect((await server.app.inject({ method: "DELETE", url: "/shipments/s-demo", headers: operator.auth })).statusCode).toBe(204);
    expect((await server.app.inject({ method: "GET", url: "/shipments/s-demo", headers: operator.auth })).statusCode).toBe(404);
  });

  it("answers 404 for an unknown shipment and 401 without a login", async () => {
    expect((await server.app.inject({ method: "DELETE", url: "/shipments/s-nope", headers: operator.auth })).statusCode).toBe(404);
    expect((await server.app.inject({ method: "DELETE", url: "/shipments/s-not-needed" })).statusCode).toBe(401);
  });
});
