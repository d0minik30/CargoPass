/**
 * tests/driverPapers.test.ts
 *
 * Proves the driver papers flow (docs/superpowers/specs/2026-12-05-driver-papers-design.md):
 * a driver starts a draft with their truck, sends invoice + CMR photos, sees it on their trips;
 * the office reads them (the CMR's plate wins, with a warning when it differs), and the photos
 * are declared documents in the XML. Other drivers get 404, the office's own drafts stay hidden,
 * open papers per driver are capped.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildXml } from "../src/modules/shipments/declaration";
import { MAX_OPEN_PAPERS } from "../src/modules/drivers/drivers.service";
import { autoReadJob } from "../src/modules/shipments/autoRead";
import type { Shipment } from "../src/modules/shipments/shipments.types";
import { USER_A, createTestServer, type Session, type TestServer } from "./helpers";
import { createTestAi } from "./mockAi";

const fixture = (name: string) => readFileSync(join(__dirname, "../eval/extract", name)).toString("base64");
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

let server: TestServer;
let operator: Session;
beforeAll(async () => {
  server = await createTestServer();
  operator = await server.login(USER_A);
  // Both test drivers start with a trip on the road; new papers come only after it is delivered.
  await server.finishTrips("d-1");
  await server.finishTrips("d-2");
});
afterAll(async () => {
  await server.close();
});

const start = (driverId: string, payload: object) =>
  server.app.inject({ headers: server.driverAuth(driverId), method: "POST", url: `/drivers/${driverId}/shipments`, payload });
const photo = (driverId: string, tripId: string, kind: string) =>
  server.app.inject({ headers: server.driverAuth(driverId), method: "POST", url: `/drivers/${driverId}/trips/${tripId}/documents`, payload: { kind, imageBase64: PNG } });
const trips = async (driverId: string) =>
  (await server.app.inject({ headers: server.driverAuth(driverId), method: "GET", url: `/drivers/${driverId}/trips` })).json<Array<{ id: string; status: string }>>();
const office = async (id: string) =>
  (await server.app.inject({ method: "GET", url: `/shipments/${id}`, headers: operator.auth })).json<Shipment>();

describe("driver sends the papers", () => {
  it("refuses new papers while a trip is on the road, until it is delivered", async () => {
    const road = await createTestServer();
    try {
      const send = () => road.app.inject({ headers: road.driverAuth("d-1"), method: "POST", url: "/drivers/d-1/shipments", payload: { plate: "CJ99NEW" } });
      const refused = await send();
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toMatchObject({ error: { code: "TRIP_RUNNING" } });
      await road.finishTrips("d-1");
      expect((await send()).statusCode).toBe(201);
    } finally {
      await road.close();
    }
  });

  it("starts a draft with the driver's truck, shown on their trips", async () => {
    const response = await start("d-1", { plate: "cj 99-new" });
    expect(response.statusCode).toBe(201);
    const trip = response.json<{ id: string; status: string; plate: string; documentCount: number; uit: null }>();
    expect(trip).toMatchObject({ status: "draft", plate: "CJ99NEW", documentCount: 0, uit: null });
    expect((await trips("d-1")).map((t) => t.id)).toContain(trip.id);

    const s = await office(trip.id);
    expect(s).toMatchObject({ driverId: "d-1", fromDriver: true, status: "draft" });
    expect(s.audit[0]).toMatchObject({ who: "Driver Kovács István", what: "Papers started at loading (truck CJ99NEW)" });
  });

  it("takes invoice and CMR photos; the office reads them; they are declared documents", async () => {
    const { id } = (await start("d-1", { plate: "CJ99NEW" })).json<{ id: string }>();
    expect((await photo("d-1", id, "invoice")).statusCode).toBe(200);
    const last = await photo("d-1", id, "cmr");
    expect(last.json()).toMatchObject({ id, documentCount: 2 });

    const sent = await office(id);
    expect(sent.documents.map((d) => [d.kind, d.byDriver, d.fromRoad])).toEqual([["invoice", true, false], ["cmr", true, false]]);
    expect(sent.audit.at(-1)?.what).toBe("Papers sent (cmr)");

    // The demo CMR names truck "HU ABC 123": it wins, with a warning naming the driver's plate.
    const read = (await server.app.inject({ method: "POST", url: `/shipments/${id}/extract`, headers: operator.auth })).json<Shipment>();
    expect(read.status).toBe("needs_review");
    expect(read.transport.plate).toBe("HUABC123"); // sent to ANAF without spaces
    expect(read.checks).toContainEqual({ field: "transport.plate", level: "warning", message: "The driver sent truck CJ99NEW, the CMR names HUABC123" });
    expect(buildXml(read).match(/<documenteTransport/g)).toHaveLength(2);
    expect((await trips("d-1")).find((t) => t.id === id)?.status).toBe("needs_review");
  });

  it("the same truck on the CMR: no plate warning", async () => {
    const { id } = (await start("d-2", { plate: "HU-ABC-123" })).json<{ id: string }>();
    await photo("d-2", id, "cmr");
    const read = (await server.app.inject({ method: "POST", url: `/shipments/${id}/extract`, headers: operator.auth })).json<Shipment>();
    expect(read.checks.some((c) => c.message.startsWith("The driver sent"))).toBe(false);
  });

  it("only the driver's own papers; the office's drafts stay hidden; bad input refused", async () => {
    const { id } = (await start("d-1", { plate: "CJ99NEW" })).json<{ id: string }>();
    expect((await photo("d-2", id, "cmr")).statusCode).toBe(404);
    expect((await server.app.inject({ method: "POST", url: "/drivers/d-1/shipments", payload: { plate: "CJ99NEW" } })).statusCode).toBe(401);
    expect((await start("d-1", { plate: "!" })).statusCode).toBe(400);
    expect((await start("d-1", {})).statusCode).toBe(400);

    // An office draft assigned to a driver is not the driver's until approved.
    const draft = (await server.app.inject({ method: "POST", url: "/shipments", headers: operator.auth })).json<Shipment>();
    await server.app.inject({ method: "PATCH", url: `/shipments/${draft.id}`, headers: operator.auth, payload: { driverId: "d-1" } });
    expect((await office(draft.id)).driverId).toBe("d-1");
    expect((await trips("d-1")).map((t) => t.id)).not.toContain(draft.id);
    expect((await photo("d-1", draft.id, "cmr")).statusCode).toBe(404);
  });

  it("takes several pages per paper and a PDF, like the office; a scan PDF or both at once is refused", async () => {
    const { id } = (await start("d-1", { plate: "CJ99NEW" })).json<{ id: string }>();
    const send = (body: object) =>
      server.app.inject({ headers: server.driverAuth("d-1"), method: "POST", url: `/drivers/d-1/trips/${id}/documents`, payload: body });
    expect((await send({ kind: "invoice", imageBase64: PNG })).statusCode).toBe(200);
    expect((await send({ kind: "invoice", imageBase64: PNG })).statusCode).toBe(200); // page 2
    const pdf = await send({ kind: "invoice", pdfBase64: fixture("invoice-lumiere.pdf") });
    expect(pdf.statusCode).toBe(200);
    expect(pdf.json()).toMatchObject({ documentCount: 3 });

    const scan = await send({ kind: "cmr", pdfBase64: fixture("scan-blank.pdf") });
    expect(scan.statusCode).toBe(422);
    expect(scan.json()).toMatchObject({ error: { code: "PHOTO_UNREADABLE" } });
    expect((await send({ kind: "cmr", pdfBase64: Buffer.from("not a pdf at all, really").toString("base64") })).statusCode).toBe(400);
    expect((await send({ kind: "cmr", imageBase64: PNG, pdfBase64: fixture("invoice-lumiere.pdf") })).statusCode).toBe(400);
    expect((await send({ kind: "cmr" })).statusCode).toBe(400);

    const sent = await office(id);
    expect(sent.documents.map((d) => d.kind)).toEqual(["invoice", "invoice", "invoice"]);
    expect(sent.audit.at(-1)?.what).toBe("Papers sent (invoice, PDF)");
    const file = await server.app.inject({ method: "GET", url: sent.documents[2]!.uri, headers: operator.auth });
    expect(file.headers["content-type"]).toBe("application/pdf");
  });

  it("reads the papers on its own once the phone says all are sent; the office only gives the final okay", async () => {
    const { id } = (await start("d-1", { plate: "HU-ABC-123" })).json<{ id: string }>();
    const sent = (tripId: string, driverId = "d-1") =>
      server.app.inject({ headers: server.driverAuth(driverId), method: "POST", url: `/drivers/${driverId}/trips/${tripId}/papers-sent` });

    // Nothing to read yet; another driver's papers are not found.
    expect((await sent(id)).json()).toMatchObject({ error: { code: "NO_PHOTOS" } });
    await photo("d-1", id, "invoice");
    await photo("d-1", id, "cmr");
    expect((await sent(id, "d-2")).statusCode).toBe(404);

    const answer = await sent(id);
    expect(answer.statusCode).toBe(200);
    await autoReadJob(id);

    const read = await office(id);
    expect(read.status).toBe("needs_review");
    expect(read.autoRead).toMatchObject({ state: "done", message: null });
    expect(read.transport.plate).toBe("HUABC123");
    expect(read.audit.map((a) => a.who)).toContain("CargoPass (automatic)");
    // The test papers carry planted problems: the office is called in, it is not sent to ANAF.
    expect(read.checks.some((c) => c.level === "error")).toBe(true);
    expect(read.uit).toBeNull();
  });

  it("a failed automatic reading keeps the draft and says why", async () => {
    const down = await createTestServer({ ai: createTestAi(() => { throw new Error("model down"); }) });
    try {
      await down.finishTrips("d-1");
      const as = { headers: down.driverAuth("d-1") };
      const id = (await down.app.inject({ ...as, method: "POST", url: "/drivers/d-1/shipments", payload: { plate: "CJ99NEW" } })).json<{ id: string }>().id;
      // A PDF is kept by its text layer, without the model; the reading then fails.
      const pdf = await down.app.inject({ ...as, method: "POST", url: `/drivers/d-1/trips/${id}/documents`, payload: { kind: "invoice", pdfBase64: fixture("invoice-lumiere.pdf") } });
      expect(pdf.statusCode).toBe(200);
      expect((await down.app.inject({ ...as, method: "POST", url: `/drivers/d-1/trips/${id}/papers-sent` })).statusCode).toBe(200);
      await autoReadJob(id);
      const me = await down.login(USER_A);
      const s = (await down.app.inject({ method: "GET", url: `/shipments/${id}`, headers: me.auth })).json<Shipment>();
      expect(s.status).toBe("draft");
      expect(s.autoRead?.state).toBe("failed");
      expect(s.autoRead?.message).toBeTruthy();
    } finally {
      await down.close();
    }
  });

  it(`caps open papers at ${MAX_OPEN_PAPERS} per driver`, async () => {
    const open = async () => (await trips("d-2")).filter((t) => t.status === "draft" || t.status === "needs_review").length;
    while ((await open()) < MAX_OPEN_PAPERS) expect((await start("d-2", { plate: "B123ABC" })).statusCode).toBe(201);
    const refused = await start("d-2", { plate: "B123ABC" });
    expect(refused.statusCode).toBe(409);
    expect(refused.json<{ error: { code: string } }>().error.code).toBe("TOO_MANY_PAPERS");
    expect(await open()).toBe(MAX_OPEN_PAPERS);
  });
});
