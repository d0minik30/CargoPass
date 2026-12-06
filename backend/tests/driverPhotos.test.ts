/**
 * tests/driverPhotos.test.ts
 *
 * Proves: a driver sends a CMR photo from the road without a login; it lands in the shipment's
 * documents (served to operators, audit line, counted on the trip) but not in the ANAF XML;
 * another driver's trip is 404, a closed trip 409, a non-image 400.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppError } from "../src/middleware/errors";
import { createTestAi, testReading } from "./mockAi";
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
  server.app.inject({ headers: server.driverAuth(driverId), method: "POST", url: `/drivers/${driverId}/trips/${tripId}/documents`, payload });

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

describe("the trip says which papers the driver sent", () => {
  it("counts the driver's pages per paper type, not the office's", async () => {
    const before = (await send("d-1", "s-road-2", { kind: "cmr", imageBase64: PNG })).json<{ sentPages: { invoice: number; cmr: number } }>();
    const s = (await server.app.inject({ method: "GET", url: "/shipments/s-road-2", headers: operator.auth })).json<Shipment>();
    const byDriver = (kind: string) => s.documents.filter((d) => d.byDriver && d.kind === kind).length;
    expect(s.documents.some((d) => !d.byDriver && d.kind === "invoice")).toBe(true); // the office's invoice is there
    expect(before.sentPages).toEqual({ invoice: byDriver("invoice"), cmr: byDriver("cmr") });
    expect(before.sentPages.invoice).toBe(0);
    expect(before.sentPages.cmr).toBeGreaterThan(0);
  });
});

describe("driver photo validation", () => {
  it("rejects empty readings without saving the photo and keeps AI failures distinct", async () => {
    const ai = createTestAi(() => {
      if (offline) throw new AppError(503, "AI_UNAVAILABLE", "The model is unavailable.");
      return {
        ...testReading("cmr", "2026-12-05"),
        supplier: { name: " ", country: null, taxId: null },
        transport: { plate: null, carrierName: null, carrierCountry: null, carrierCode: null, date: null },
        deliveryAddress: null,
        document: { number: null, date: null },
        totalGrossKg: null,
        cmrWeight: { grossTotalKg: null, grossRowsKg: [], volumeTotalM3: null },
      };
    });
    let offline = false;
    const instance = await createTestServer({ ai });
    try {
      const upload = () => instance.app.inject({
        headers: instance.driverAuth("d-1"),
        method: "POST",
        url: "/drivers/d-1/trips/s-road-2/documents",
        payload: { kind: "cmr", imageBase64: PNG },
      });
      const empty = await upload();
      expect(empty.statusCode).toBe(422);
      expect(empty.json()).toMatchObject({ error: { code: "PHOTO_UNREADABLE" } });
      offline = true;
      const failure = await upload();
      expect(failure.statusCode).toBe(503);
      expect(failure.json()).toMatchObject({ error: { code: "AI_UNAVAILABLE" } });

      const trips = await instance.app.inject({ headers: instance.driverAuth("d-1"), method: "GET", url: "/drivers/d-1/trips" });
      expect(trips.json()).toContainEqual(expect.objectContaining({ id: "s-road-2", documentCount: 0 }));
    } finally {
      await instance.close();
    }
  });
});
