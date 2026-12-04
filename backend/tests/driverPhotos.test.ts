/**
 * tests/driverPhotos.test.ts
 *
 * Proves: a driver sends a CMR photo from the road without a login; it lands in the shipment's
 * documents (served to operators, audit line, counted on the trip) but not in the ANAF XML;
 * another driver's trip is 404, a closed trip 409, a non-image 400.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildXml } from "../src/modules/shipments/declaration";
import type { Shipment } from "../src/modules/shipments/shipments.types";
import { USER_A, createTestServer, type Session, type TestServer } from "./helpers";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

let server: TestServer;
let operator: Session;
beforeAll(async () => {
  server = await createTestServer();
  operator = await server.login(USER_A);
});
afterAll(async () => {
  await server.close();
});

const send = (driverId: string, tripId: string, payload: object) =>
  server.app.inject({ method: "POST", url: `/drivers/${driverId}/trips/${tripId}/documents`, payload });

describe("driver photos from the road", () => {
  it("stores the photo on the shipment, counts it on the trip, keeps it out of the XML", async () => {
    const response = await send("d-1", "s-road-2", { kind: "cmr", imageBase64: `data:image/png;base64,${PNG}` });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ id: "s-road-2", documentCount: 1 });

    const s = (await server.app.inject({ method: "GET", url: "/shipments/s-road-2", headers: operator.auth })).json<Shipment>();
    const doc = s.documents.at(-1)!;
    expect(doc).toMatchObject({ kind: "cmr", byDriver: true });
    expect(s.audit.at(-1)).toMatchObject({ who: "Driver Kovács István", what: "Photo sent from the road (cmr)" });
    const image = await server.app.inject({ method: "GET", url: doc.uri, headers: operator.auth });
    expect(image.rawPayload.equals(Buffer.from(PNG, "base64"))).toBe(true);
    expect(buildXml(s).match(/<documenteTransport/g)).toHaveLength(2); // the invoice and CMR, not the road photo
  });

  it("only the driver's own open trip, only a real image", async () => {
    expect((await send("d-2", "s-road-2", { kind: "cmr", imageBase64: PNG })).statusCode).toBe(404);
    expect((await send("d-2", "s-not-needed", { kind: "cmr", imageBase64: PNG })).statusCode).toBe(409); // closed
    expect((await send("d-1", "s-road-2", { kind: "invoice", imageBase64: PNG })).statusCode).toBe(400);
    expect((await send("d-1", "s-road-2", { kind: "cmr", imageBase64: Buffer.from("not an image").toString("base64") })).statusCode).toBe(400);
  });
});
