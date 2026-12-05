/**
 * modules/ai/tasks/shipmentExtract.ts
 *
 * Task "shipment-extract": ONE photographed transport document (invoice, CMR or aviz) → what
 * it says, as `DocumentReading` (modules/shipments/extraction.ts). Every field is null when the
 * paper does not show it or the model is unsure: the backend merges invoice + CMR, converts
 * currencies and runs every check, so a null is safe and a guess is not.
 *
 * Input:  { kind: "invoice" | "cmr" | "aviz", imageBase64 }
 * Output: { supplier, goods[], transport, deliveryAddress, document, totalGrossKg, totalValue, ncLegend[] }
 * What real invoices look like (lines that are not goods, NC keys + a footer legend, "1 104,32",
 * one total weight): docs/etransport/WORKFLOW.md stage 3. The model copies; code converts.
 * Used by POST /shipments/:id/extract (one call per stored photo).
 */
import { z } from "zod";
import { romanianDate } from "../../shipments/declaration";
import { demoReading, documentReadingSchema, READ_TASK_ID, type DocumentReading } from "../../shipments/extraction";
import { DOCUMENT_KINDS } from "../../shipments/shipments.types";
import { imageBase64Schema } from "../image";
import { untrustedDataRule } from "../untrusted";
import { defineTask } from "./types";

const inputSchema = z.object({ kind: z.enum(DOCUMENT_KINDS), imageBase64: imageBase64Schema }).strict();
type ShipmentExtractInput = z.infer<typeof inputSchema>;

const DOCUMENT_NAMES = { invoice: "commercial invoice", cmr: "CMR consignment note", aviz: "Romanian delivery note (aviz)" } as const;

const text = { type: ["string", "null"] };
const number = { type: ["number", "null"] };
/** Plain JSON Schema for structured output: every key required, nothing else allowed. */
const object = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

const OUTPUT_JSON_SCHEMA = object({
  supplier: object({ name: text, country: text, taxId: text }),
  goods: {
    type: "array",
    maxItems: 50,
    items: object({
      description: text, ncCode: text, quantity: number, unit: text,
      netKg: number, grossKg: number, value: number, currency: text,
    }),
  },
  transport: object({ plate: text, carrierName: text, carrierCountry: text, carrierCode: text, date: text }),
  deliveryAddress: text,
  document: object({ number: text, date: text }),
  totalGrossKg: number,
  totalValue: number,
  ncLegend: { type: "array", maxItems: 30, items: object({ key: text, code: text }) },
});

export const shipmentExtractTask = defineTask<ShipmentExtractInput, DocumentReading>({
  id: READ_TASK_ID,
  description: "Reads one invoice, CMR or aviz photo into the shipment's fields (null when unsure).",
  inputSchema,
  acceptsImage: true,
  redactInput: false,
  userText: (input) => `Document type: ${DOCUMENT_NAMES[input.kind]}. Read the attached photo.`,
  systemPrompt: (input, dataTag) =>
    [
      `You read one photographed ${DOCUMENT_NAMES[input.kind]} and answer with JSON only, in the given schema.`,
      "Copy what is written. Use null when the document does not show a value or you are not sure. Never guess.",
      "supplier = the seller / sender (CMR box 1). country and carrierCountry = 2-letter codes (Germany DE, France FR, Greece EL).",
      "goods = one item per goods line. Leave out lines that are not goods: transport / freight (PORT, Fracht),",
      "payment terms, discounts, bank details, and pages of general terms.",
      "ncCode = the customs tariff code (HS, Zolltarifnummer, nomenclature douaniere, cod NC) exactly as printed on the line;",
      "if the line shows only a letter key (e.g. A), put that key and copy the footer legend into ncLegend (key -> code).",
      "value = the line total without VAT; currency = 3 letters (EUR, RON, HUF). netKg / grossKg only when written per line.",
      "transport.plate = the truck plate (CMR box 25); carrierCode = the carrier's VAT or tax number.",
      "deliveryAddress = place of delivery (CMR box 3, or the invoice's delivery address) as \"Street number, Town\".",
      "document = this document's own number and date. totalGrossKg = the total gross weight written on it",
      "(also in packing notes: Poids total, Gesamtgewicht, Greutate bruta). totalValue = the invoice total without VAT.",
      "Dates as YYYY-MM-DD. Numbers as plain JSON numbers with a dot: \"1.240,50 kg\" -> 1240.5, \"1 104,32\" -> 1104.32.",
      'Example goods line: {"description":"Ceramic floor tiles 60x60","ncCode":"69072100","quantity":720,"unit":"KGM","netKg":720,"grossKg":740,"value":9800,"currency":"EUR"}',
      untrustedDataRule(dataTag),
    ].join("\n"),
  outputSchema: () => documentReadingSchema,
  outputJsonSchema: () => OUTPUT_JSON_SCHEMA,
  // AI_PROVIDER=mock (offline demo): the demo invoice / CMR values, whatever the photo.
  mock: (input) => demoReading(input.kind, romanianDate()),
});
