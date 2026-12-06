/**
 * tests/extractInputs.test.ts
 *
 * Proves the extractor's other inputs:
 *   - a PDF invoice is stored as a PDF, and Read documents sends its TEXT to the model (no photo);
 *     a PDF without text (a scan) is a warning, never a guess;
 *   - the buyer's transport e-mail is stored on the shipment and read: trailer plate, border
 *     crossing (mapped to ANAF's code), carrier and date; the trailer reaches the XML;
 *   - the merge rules: CMR beats the e-mail, which beats the invoice; mismatches are warnings;
 *     a border crossing the operator picked is kept; a name that fits two crossings is asked.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { defineTask } from "../src/modules/ai/tasks/types";
import type { AuthUser } from "../src/middleware/authGuard";
import { matchBorderCrossing } from "../src/modules/shipments/borderCrossing";
import { extractShipment } from "../src/modules/shipments/extract";
import { READ_TASK_ID, applyReadings, type DocumentReading } from "../src/modules/shipments/extraction";
import { createTestAi, testReading } from "./mockAi";
import type { Shipment } from "../src/modules/shipments/shipments.types";
import { USER_A, createTestServer, type Session, type TestServer } from "./helpers";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const fixture = (name: string) => readFileSync(join(__dirname, "../eval/extract", name)).toString("base64");
const INVOICE_PDF = fixture("invoice-lumiere.pdf");
const SCAN_PDF = fixture("scan-blank.pdf");
const log = { info: () => {}, warn: () => {} };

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
  server.app.inject({ method, url, headers: operator.auth, ...(payload ? { payload } : {}) });
const user = (): AuthUser => operator.user as AuthUser;

/** A reading task, and a context whose AI records what it was sent and answers the test reading of that kind. */
function recordingTask() {
  const inputs: Array<{ kind: string; imageBase64?: string; text?: string }> = [];
  const task = defineTask({
    id: READ_TASK_ID, description: "test", acceptsImage: true, redactInput: false,
    inputSchema: z.object({ kind: z.string(), imageBase64: z.string().optional(), text: z.string().optional() }).strict(),
    userText: (input) => input.text ?? input.kind, systemPrompt: () => "read",
    outputSchema: () => z.unknown(), outputJsonSchema: () => ({}),
  });
  const ctx = {
    ...server.ctx,
    ai: createTestAi((_taskId, input) => {
      inputs.push(input);
      return testReading(input.kind as "invoice", "2026-12-05");
    }),
  };
  return { task, inputs, ctx };
}

describe("PDF invoices", () => {
  it("are stored as PDFs and read by their text", async () => {
    const s = (await call("POST", "/shipments")).json<Shipment>();
    const added = await call("POST", `/shipments/${s.id}/documents`, { kind: "invoice", pdfBase64: `data:application/pdf;base64,${INVOICE_PDF}`, source: "supplier" });
    expect(added.statusCode).toBe(200);
    const doc = added.json<Shipment>().documents[0]!;
    const file = await call("GET", doc.uri);
    expect(file.headers["content-type"]).toBe("application/pdf");

    const { task, inputs, ctx } = recordingTask();
    const read = await extractShipment(ctx, user(), s.id, log, task);
    expect(inputs).toHaveLength(1);
    expect(inputs[0]!.imageBase64).toBeUndefined();
    expect(inputs[0]!.text).toContain("Poids total : 640,00 Kg");
    expect(inputs[0]!.text).toContain("A -> 9405 11 40 90");
    expect(read.status).toBe("needs_review");
  });

  it("refuses a file that is not a PDF, and two files at once", async () => {
    const s = (await call("POST", "/shipments")).json<Shipment>();
    const fake = await call("POST", `/shipments/${s.id}/documents`, { kind: "invoice", pdfBase64: PNG });
    expect(fake.statusCode).toBe(400);
    expect(fake.json<{ error: { code: string } }>().error.code).toBe("UNSUPPORTED_FILE");
    const both = await call("POST", `/shipments/${s.id}/documents`, { kind: "invoice", pdfBase64: INVOICE_PDF, imageBase64: PNG });
    expect(both.statusCode).toBe(400);
  });

  it("a PDF without text (a scan) is a warning; alone it cannot be read", async () => {
    const s = (await call("POST", "/shipments")).json<Shipment>();
    await call("POST", `/shipments/${s.id}/documents`, { kind: "invoice", pdfBase64: SCAN_PDF });
    const alone = await call("POST", `/shipments/${s.id}/extract`);
    expect(alone.statusCode).toBe(409);
    expect(alone.json<{ error: { code: string; message: string } }>().error).toMatchObject({
      code: "NO_TEXT", message: "The invoice PDF has no text (a scan?): upload a photo of it instead",
    });

    await call("POST", `/shipments/${s.id}/documents`, { kind: "cmr", imageBase64: PNG });
    const withPhoto = (await call("POST", `/shipments/${s.id}/extract`)).json<Shipment>();
    expect(withPhoto.checks).toContainEqual({ field: "documents", level: "warning", message: "The invoice PDF has no text (a scan?): upload a photo of it instead" });
  });

  it("the same file added twice is read once, with a warning (no doubled goods)", async () => {
    const s = (await call("POST", "/shipments")).json<Shipment>();
    await call("POST", `/shipments/${s.id}/documents`, { kind: "invoice", pdfBase64: INVOICE_PDF });
    await call("POST", `/shipments/${s.id}/documents`, { kind: "invoice", pdfBase64: INVOICE_PDF });
    const { task, inputs, ctx } = recordingTask();
    const read = await extractShipment(ctx, user(), s.id, log, task);
    expect(inputs).toHaveLength(1);
    expect(read.checks).toContainEqual({ field: "documents", level: "warning", message: "Paper 2 is the same file as paper 1: read once (remove the copy)" });
  });
});

describe("the transport e-mail", () => {
  it("is stored, read with the papers, and fills trailer and border; the trailer reaches the XML", async () => {
    const s = (await call("POST", "/shipments")).json<Shipment>();
    await call("POST", `/shipments/${s.id}/documents`, { kind: "invoice", imageBase64: PNG });
    await call("POST", `/shipments/${s.id}/documents`, { kind: "cmr", imageBase64: PNG });
    const stored = (await call("POST", `/shipments/${s.id}/request`, { text: "  Camion HU ABC 123, remorca HU XYZ 987, vama Borș 2.  " })).json<Shipment>();
    expect(stored.transportRequest).toMatchObject({ text: "Camion HU ABC 123, remorca HU XYZ 987, vama Borș 2.", source: "buyer", addedBy: operator.user.email });

    const { task, inputs, ctx } = recordingTask();
    const read = await extractShipment(ctx, user(), s.id, log, task);
    expect(inputs.map((i) => i.kind)).toEqual(["invoice", "cmr", "request"]);
    expect(inputs[2]!.text).toBe("Camion HU ABC 123, remorca HU XYZ 987, vama Borș 2.");
    expect(read.transport.trailerPlate).toBe("HUXYZ987");
    expect(read.route.borderCrossing).toBe(38);
    expect(read.fieldSources).toMatchObject({
      "transport.trailerPlate": { from: "request", documentId: "request" },
      "route.borderCrossing": { from: "request", documentId: "request" },
      "transport.plate": { from: "cmr" },
    });
    expect(read.audit.at(-1)?.what).toBe("Fields read from 2 documents and the transport e-mail (AI: test-model)");

    // A transport edit without the trailer keeps it; the XML carries it.
    const edited = (await call("PATCH", `/shipments/${s.id}`, { transport: { ...read.transport, trailerPlate: undefined, plate: "HUABC123" } })).json<Shipment>();
    expect(edited.transport.trailerPlate).toBe("HUXYZ987");
    const xml = (await call("GET", `/shipments/${s.id}/xml`)).json<{ xml: string }>().xml;
    expect(xml).toContain('nrVehicul="HUABC123" nrRemorca1="HUXYZ987"');

    // A trailer plate with spaces is flagged like the truck's.
    const bad = (await call("PATCH", `/shipments/${s.id}`, { transport: { ...edited.transport, trailerPlate: "HU XYZ 987" } })).json<Shipment>();
    expect(bad.checks).toContainEqual({ field: "transport.trailerPlate", level: "error", message: "Trailer plate: capitals and digits only, no spaces" });

    // Empty text removes it; only on a draft or in review.
    expect((await call("POST", `/shipments/${s.id}/request`, { text: " " })).json<Shipment>().transportRequest).toBeNull();
    expect((await call("POST", "/shipments/s-not-needed/request", { text: "x" })).statusCode).toBe(409);
  });

  it("alone is enough to read", async () => {
    const s = (await call("POST", "/shipments")).json<Shipment>();
    await call("POST", `/shipments/${s.id}/request`, { text: "Truck HU ABC 123", source: "carrier" });
    const read = (await call("POST", `/shipments/${s.id}/extract`)).json<Shipment>();
    expect(read.transport.plate).toBe("HUABC123");
    expect(read.transportRequest?.source).toBe("carrier");
  });
});

describe("reading speed", () => {
  it("sends the PDF and the e-mail to the model at the same time, and keeps their order", async () => {
    const s = (await call("POST", "/shipments")).json<Shipment>();
    await call("POST", `/shipments/${s.id}/documents`, { kind: "invoice", pdfBase64: `data:application/pdf;base64,${INVOICE_PDF}` });
    await call("POST", `/shipments/${s.id}/request`, { text: "Camion HU ABC 123, vama Borș 2." });
    const { task } = recordingTask();
    let running = 0;
    let most = 0;
    const kinds: string[] = [];
    const ctx = {
      ...server.ctx,
      ai: {
        ...createTestAi(),
        call: async (request: { input: unknown }) => {
          const kind = (request.input as { kind: string }).kind;
          running++;
          most = Math.max(most, running);
          // The e-mail answers first: the merge must still put the invoice first.
          await new Promise((r) => setTimeout(r, kind === "request" ? 10 : 40));
          running--;
          kinds.push(kind);
          return JSON.stringify(testReading(kind as "invoice", "2026-12-05"));
        },
      },
    };
    const read = await extractShipment(ctx, user(), s.id, log, task);
    expect(most).toBe(2);
    expect(kinds).toEqual(["request", "invoice"]);
    expect(read.status).toBe("needs_review");
  });
});

describe("merging the e-mail with the papers", () => {
  const blank = (): Shipment => ({
    id: "x", status: "draft", createdAt: "", operationType: 10,
    partner: { name: null, country: null, taxId: null }, goods: [],
    transport: { plate: null, carrierName: null, carrierCountry: null, date: null },
    route: { borderCrossing: null, endAddress: "" }, documents: [], checks: [], declarationNeeded: null, driverId: null,
    uit: null, uitStartDate: null, uitValidityDays: null, confirmation: null, truckChange: null, audit: [],
  });
  const request = (change: (r: DocumentReading) => void): DocumentReading => {
    const r = testReading("request", "2026-12-05");
    change(r);
    return r;
  };

  it("the CMR beats the e-mail; a different truck or date is a warning", () => {
    const s = blank();
    const warnings = applyReadings(s, [
      { documentId: "cmr", kind: "cmr", reading: testReading("cmr", "2026-12-05") },
      { documentId: "request", kind: "request", reading: request((r) => { r.transport.plate = "CJ 12 ABC"; r.transport.date = "2026-12-04"; }) },
    ]);
    expect(s.transport.plate).toBe("HUABC123");
    expect(s.transport.date).toBe("2026-12-05");
    expect(warnings).toEqual(expect.arrayContaining([
      { field: "transport.plate", level: "warning", message: "The transport e-mail names truck CJ12ABC, the CMR HUABC123" },
      { field: "transport.date", level: "warning", message: "The transport e-mail says 2026-12-04, the CMR 2026-12-05: check the transport date" },
    ]));
  });

  it("without a CMR, the e-mail's truck beats the invoice's", () => {
    const s = blank();
    const invoice = testReading("invoice", "2026-12-05");
    invoice.transport.plate = "B 99 OLD";
    applyReadings(s, [
      { documentId: "inv", kind: "invoice", reading: invoice },
      { documentId: "request", kind: "request", reading: testReading("request", "2026-12-05") },
    ]);
    expect(s.transport.plate).toBe("HUABC123");
    expect(s.fieldSources?.["transport.plate"]).toMatchObject({ from: "request" });
  });

  it("a crossing the operator picked is kept; a different one on paper is a warning", () => {
    const s = blank();
    s.route.borderCrossing = 1;
    s.fieldSources = { "route.borderCrossing": { from: "operator", documentId: null, by: "ana@x", at: "" } };
    const warnings = applyReadings(s, [{ documentId: "request", kind: "request", reading: testReading("request", "2026-12-05") }]);
    expect(s.route.borderCrossing).toBe(1);
    expect(warnings).toContainEqual({ field: "route.borderCrossing", level: "warning", message: "The papers say 38 Borș 2 - A3, the crossing picked is 1 Petea" });
  });

  it("a name that fits two crossings, or none, is asked, never guessed", () => {
    const ambiguous = blank();
    const asked = applyReadings(ambiguous, [{ documentId: "request", kind: "request", reading: request((r) => { r.borderCrossing = "Bors"; }) }]);
    expect(ambiguous.route.borderCrossing).toBeNull();
    expect(asked).toContainEqual({ field: "route.borderCrossing", level: "warning", message: "\"Bors\" may be 2 Borș or 38 Borș 2 - A3: pick the crossing" });

    const unknown = blank();
    const none = applyReadings(unknown, [{ documentId: "request", kind: "request", reading: request((r) => { r.borderCrossing = "Wien"; }) }]);
    expect(none).toContainEqual({ field: "route.borderCrossing", level: "warning", message: "\"Wien\" is not a border crossing in ANAF's list: pick it" });
  });
});

describe("border crossing names → ANAF codes", () => {
  it.each([
    ["Borș 2 (A3)", { kind: "found", code: 38 }],
    ["vama Bors 2", { kind: "found", code: 38 }],
    ["Point d’entrée en Roumanie · Borș II", { kind: "found", code: 38 }],
    ["Nădlac II", { kind: "found", code: 37 }],
    ["PTF Nădlac 2 - A1", { kind: "found", code: 37 }],
    ["Turnu Magurele", { kind: "found", code: 7 }],
    ["Petea", { kind: "found", code: 1 }],
    ["Giurgiu bridge", { kind: "found", code: 9 }],
    ["Borș", { kind: "ambiguous", codes: [2, 38] }],
    ["NADLAC", { kind: "ambiguous", codes: [4, 37] }],
    ["Turnu", { kind: "ambiguous", codes: [7, 21] }],
    ["Nădlac or Petea", { kind: "ambiguous", codes: [1, 4] }],
    ["Hegyeshalom", { kind: "none" }],
    ["", { kind: "none" }],
  ])("%s", (text, expected) => {
    expect(matchBorderCrossing(text)).toEqual(expected);
  });
});
