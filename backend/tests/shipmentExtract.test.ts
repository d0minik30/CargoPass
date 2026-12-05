/**
 * tests/shipmentExtract.test.ts
 *
 * Proves: the "shipment-extract" task takes a document kind + photo; its structured-output schema
 * suits strict mode (every key required, nothing extra); a model answer in fences is read; a
 * wrong answer is retried then refused; the test reading follows the contract; the photo is
 * sent and the document type named; POST /extract reads with a real-shaped model answer.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AiProvider, ModelRequest } from "../src/modules/ai/modelCall";
import { runTask } from "../src/modules/ai/runner";
import { getTask } from "../src/modules/ai/tasks";
import { documentReadingSchema } from "../src/modules/shipments/extraction";
import { testReading } from "./mockAi";
import type { Shipment } from "../src/modules/shipments/shipments.types";
import { USER_A, createTestServer, type Session, type TestServer } from "./helpers";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const log = { info: () => {}, warn: () => {} };
const task = getTask("shipment-extract");

/** A model that answers `answers` in turn and records what it was sent. */
function fakeModel(...answers: string[]): AiProvider & { requests: ModelRequest[] } {
  const requests: ModelRequest[] = [];
  return {
    name: "openai-compatible", model: "qwen-test", requests, isReachable: async () => true,
    call: async (request) => (requests.push(request), answers.shift() ?? ""),
  };
}

/** Every object in a JSON schema lists all its keys as required and allows nothing else. */
function strictEverywhere(schema: Record<string, unknown>): boolean {
  if (schema.type === "object") {
    const keys = Object.keys(schema.properties as object);
    if (schema.additionalProperties !== false || JSON.stringify([...(schema.required as string[])].sort()) !== JSON.stringify(keys.sort())) return false;
    return Object.values(schema.properties as Record<string, Record<string, unknown>>).every(strictEverywhere);
  }
  if (schema.type === "array") return strictEverywhere(schema.items as Record<string, unknown>);
  return true;
}

describe("task shipment-extract", () => {
  it("has a strict-mode output schema; the test reading follows the contract", () => {
    expect(strictEverywhere(task.outputJsonSchema({}))).toBe(true);
    for (const kind of ["invoice", "cmr", "request"] as const) expect(documentReadingSchema.safeParse(testReading(kind, "2026-12-05")).success).toBe(true);
  });

  it("sends the photo, names the document type, and reads a fenced JSON answer", async () => {
    const reading = { ...testReading("cmr", "2026-12-05"), deliveryAddress: "Str. Mare 1, Arad" };
    const model = fakeModel("```json\n" + JSON.stringify(reading) + "\n```");
    const { output } = await runTask(model, task, { kind: "cmr", imageBase64: PNG }, log);
    expect(output).toEqual(reading);
    expect(model.requests[0]?.image?.mediaType).toBe("image/png");
    expect(model.requests[0]?.system).toContain("CMR consignment note");
    expect(model.requests[0]?.jsonSchema?.name).toBe("shipment-extract");
  });

  it("uses reconciled CMR box 11 cells and rejects a total copied from box 12", async () => {
    const reading = { ...testReading("cmr", "2026-12-05"), totalGrossKg: 1.5 };
    const verified = { ...reading, cmrWeight: { grossTotalKg: 640, grossRowsKg: [330, 310], volumeTotalM3: 1.5 } };
    const swapped = { ...reading, cmrWeight: { ...verified.cmrWeight, grossTotalKg: 1.5 } };
    const volumeOnly = { ...reading, cmrWeight: { grossTotalKg: 1.5, grossRowsKg: [0.8, 0.7], volumeTotalM3: 1.5 } };
    const partial = { ...reading, totalGrossKg: 0.8, cmrWeight: { grossTotalKg: 0.8, grossRowsKg: [null, 0.7], volumeTotalM3: 1.5 } };
    const model = fakeModel(...[verified, swapped, volumeOnly, partial].map((answer) => JSON.stringify(answer)));
    const read = () => runTask(model, task, { kind: "cmr", imageBase64: PNG }, log);
    expect((await read()).output).toMatchObject({ totalGrossKg: 640 });
    expect((await read()).output).toMatchObject({ totalGrossKg: null });
    expect((await read()).output).toMatchObject({ totalGrossKg: null });
    expect((await read()).output).toMatchObject({ totalGrossKg: null });
    expect(strictEverywhere(model.requests[0]!.jsonSchema!.schema)).toBe(true);
  });

  it("uses a unique labelled VAT ID from the invoice text", async () => {
    const reading = testReading("invoice", "2026-12-05");
    const footer = "Siret 12345678900010 - Intracom FR 12 123 456 789";
    reading.supplier = { name: "Test SAS", country: "FR", taxId: footer };
    const model = fakeModel(JSON.stringify(reading), JSON.stringify(reading));
    const agreed = await runTask(model, task, { kind: "invoice", text: footer + "\n" + footer }, log);
    expect(agreed.output).toMatchObject({ supplier: { taxId: "FR12123456789" } });

    const ambiguous = await runTask(model, task, { kind: "invoice", text: footer + "\nIntracom FR 13 123 456 789" }, log);
    expect(ambiguous.output).toEqual(reading);
  });

  it("removes service and duplicate total lines only when priced goods match the printed total", async () => {
    const reading = testReading("invoice", "2026-12-05");
    const item = { ...reading.goods[0]!, quantity: 2, unitPrice: 15, value: 30 };
    const service = { ...item, description: "Preparation des pieces", unitPrice: null, value: null };
    const total = { ...item, description: "Packing summary", ncCode: null, unitPrice: null };
    reading.goods = [item, service, total];
    const model = fakeModel(JSON.stringify(reading), JSON.stringify(reading));
    const agreed = await runTask(model, task, { kind: "invoice", text: "TOTAL PRICE EX WORKS IN EUR | 30,00" }, log);
    expect(agreed.output).toMatchObject({ goods: [item] });

    const mismatch = await runTask(model, task, { kind: "invoice", text: "TOTAL PRICE EX WORKS IN EUR | 60,00" }, log);
    expect(mismatch.output).toEqual(reading);
  });

  it("a wrong answer is retried once, then refused", async () => {
    const model = fakeModel('{"total": 5}', '{"supplier": "Weber"}');
    await expect(runTask(model, task, { kind: "invoice", imageBase64: PNG }, log)).rejects.toMatchObject({ code: "AI_OUTPUT_INVALID" });
    expect(model.requests).toHaveLength(2);
  });

  it("refuses an unknown kind or a missing photo", async () => {
    await expect(runTask(fakeModel(), task, { kind: "letter", imageBase64: PNG }, log)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(runTask(fakeModel(), task, { kind: "cmr" }, log)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

describe("POST /shipments/:id/extract with a real-shaped model", () => {
  let server: TestServer;
  let operator: Session;
  beforeAll(async () => {
    server = await createTestServer();
    operator = await server.login(USER_A);
  });
  afterAll(async () => {
    await server.close();
  });

  it("fills the draft from what the model read and names the model in the audit", async () => {
    const reading = testReading("invoice", "2026-12-05");
    reading.supplier.name = "Baustoffe Müller GmbH";
    server.ctx.ai = fakeModel(JSON.stringify(reading));
    const post = (url: string, payload?: object) => server.app.inject({ method: "POST", url, headers: operator.auth, ...(payload ? { payload } : {}) });
    const draft = (await post("/shipments")).json<Shipment>();
    await post(`/shipments/${draft.id}/documents`, { kind: "invoice", imageBase64: PNG });
    const s = (await post(`/shipments/${draft.id}/extract`)).json<Shipment>();
    expect(s.partner.name).toBe("Baustoffe Müller GmbH");
    expect(s.audit.at(-1)?.what).toBe("Fields read from 1 document (AI: qwen-test)");
  });
});
