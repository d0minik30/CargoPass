/**
 * tests/sources.test.ts
 *
 * Proves the operator can see where every paper and field came from: an office upload records
 * who handed it in (buyer / supplier / carrier / office) and who added it; driver photos are
 * driver_loading or driver_road; Read documents records which paper each field was read from;
 * an edit marks only the fields that changed as the operator's; older documents get a source
 * from their flags.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { documentSource } from "../src/modules/shipments/sources";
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

const call = (method: "POST" | "PATCH" | "GET", url: string, payload?: object) =>
  server.app.inject({ method, url, payload, headers: operator.auth });

describe("where papers and fields come from", () => {
  it("office uploads say who handed the paper in; Read documents says which paper each field is from", async () => {
    const s = (await call("POST", "/shipments")).json<Shipment>();
    await call("POST", `/shipments/${s.id}/documents`, { kind: "invoice", imageBase64: PNG, source: "supplier" });
    const withCmr = (await call("POST", `/shipments/${s.id}/documents`, { kind: "cmr", imageBase64: PNG })).json<Shipment>();
    const [invoice, cmr] = withCmr.documents;
    expect(invoice).toMatchObject({ source: "supplier", addedBy: operator.user.email });
    expect(cmr).toMatchObject({ source: "office", addedBy: operator.user.email });
    expect(typeof invoice!.addedAt).toBe("string");
    // A driver source cannot be claimed from the office.
    expect((await call("POST", `/shipments/${s.id}/documents`, { kind: "cmr", imageBase64: PNG, source: "driver_loading" })).statusCode).toBe(400);

    const read = (await call("POST", `/shipments/${s.id}/extract`)).json<Shipment>();
    const by = operator.user.email;
    expect(read.fieldSources).toMatchObject({
      partner: { from: "invoice", documentId: invoice!.id, by },
      goods: { from: "invoice", documentId: invoice!.id, by },
      "transport.plate": { from: "cmr", documentId: cmr!.id, by },
      "transport.carrier": { from: "cmr", documentId: cmr!.id, by },
      "transport.date": { from: "cmr", documentId: cmr!.id, by },
      "route.endAddress": { from: "cmr", documentId: cmr!.id, by },
    });

    // The operator fixes the plate (the whole transport part is sent): only the plate becomes theirs.
    const edited = (await call("PATCH", `/shipments/${s.id}`, { transport: { ...read.transport, plate: "HUABC124" } })).json<Shipment>();
    expect(edited.fieldSources?.["transport.plate"]).toMatchObject({ from: "operator", documentId: null, by });
    expect(edited.fieldSources?.["transport.carrier"]).toMatchObject({ from: "cmr" });
  });

  it("driver papers and road photos are the driver's", async () => {
    await server.finishTrips("d-1"); // new papers only once the trip on the road is delivered
    const trip = (await server.app.inject({ headers: server.driverAuth("d-1"), method: "POST", url: "/drivers/d-1/shipments", payload: { plate: "CJ99NEW" } })).json<{ id: string }>();
    await server.app.inject({ headers: server.driverAuth("d-1"), method: "POST", url: `/drivers/d-1/trips/${trip.id}/documents`, payload: { kind: "invoice", imageBase64: PNG } });
    await server.app.inject({ headers: server.driverAuth("d-1"), method: "POST", url: "/drivers/d-1/trips/s-road-2/documents", payload: { kind: "cmr", imageBase64: PNG } });

    const papers = (await call("GET", `/shipments/${trip.id}`)).json<Shipment>();
    expect(papers.documents[0]).toMatchObject({ source: "driver_loading", addedBy: "Driver Kovács István" });
    expect(papers.fieldSources?.["transport.plate"]).toMatchObject({ from: "driver", by: "Driver Kovács István" });
    expect(papers.fieldSources?.driverId).toMatchObject({ from: "driver" });
    const road = (await call("GET", "/shipments/s-road-2")).json<Shipment>();
    expect(road.documents.at(-1)).toMatchObject({ source: "driver_road", addedBy: "Driver Kovács István" });
  });

  it("older documents get a source from their flags", () => {
    expect(documentSource({ id: "a", kind: "invoice", uri: "" })).toBe("office");
    expect(documentSource({ id: "b", kind: "cmr", uri: "", byDriver: true })).toBe("driver_road");
    expect(documentSource({ id: "c", kind: "cmr", uri: "", byDriver: true, fromRoad: false })).toBe("driver_loading");
  });
});