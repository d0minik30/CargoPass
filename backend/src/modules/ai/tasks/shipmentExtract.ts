/**
 * modules/ai/tasks/shipmentExtract.ts
 *
 * Task "shipment-extract": ONE transport document (invoice, CMR or aviz: a photo, or a PDF's text)
 * or the buyer's transport e-mail ("request", text) → what it says, as `DocumentReading`
 * (modules/shipments/extraction.ts). Every field is null when the paper does not show it or the
 * model is unsure: the backend merges the readings, converts currencies, maps the border crossing
 * and runs every check, so a null is safe and a guess is not.
 *
 * Input:  { kind: "invoice" | "cmr" | "aviz" | "request", imageBase64 } or { kind, text }
 * Output: { supplier, goods[] (with nameRo), transport (with trailerPlate), deliveryAddress, document,
 *           totalGrossKg, totalValue, ncLegend[], borderCrossing }
 * What real invoices look like (lines that are not goods, NC keys + a footer legend, "1 104,32",
 * one total weight): docs/etransport/WORKFLOW.md stage 3. The model copies; code converts.
 * Used by POST /shipments/:id/extract (one call per stored photo).
 */
import { z } from "zod";
import { documentReadingSchema, READ_TASK_ID, type DocumentReading } from "../../shipments/extraction";
import { MAX_PDF_TEXT, parseAmount } from "../../shipments/pdfText";
import { DOCUMENT_KINDS } from "../../shipments/shipments.types";
import { imageBase64Schema } from "../image";
import { untrustedDataRule } from "../untrusted";
import { defineTask } from "./types";

const inputSchema = z
  .object({
    kind: z.enum([...DOCUMENT_KINDS, "request"]),
    /** A photo of the paper... */
    imageBase64: imageBase64Schema.optional(),
    ocrEvidence: z.string().min(1).max(10_000).optional(),
    /** ...or its text: a PDF's text layer, or the transport e-mail. */
    text: z.string().min(1).max(MAX_PDF_TEXT + 500).optional(),
  })
  .strict()
  .refine((v) => (v.imageBase64 === undefined) !== (v.text === undefined), { message: "send either imageBase64 or text" })
  .refine((v) => v.ocrEvidence === undefined || v.imageBase64 !== undefined, { message: "OCR evidence belongs to a photo" });
type ShipmentExtractInput = z.infer<typeof inputSchema>;

const DOCUMENT_NAMES = {
  invoice: "commercial invoice",
  cmr: "CMR consignment note",
  aviz: "Romanian delivery note (aviz)",
  request: "transport e-mail from the buyer (who carries the goods, with which truck, when, through which border crossing)",
} as const;

const text = { type: ["string", "null"] };
const number = { type: ["number", "null"] };
/** Plain JSON Schema for structured output: every key required, nothing else allowed. */
const object = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

const OUTPUT_FIELDS = {
  supplier: object({ name: text, country: text, taxId: text }),
  buyer: object({ name: text, taxId: text }),
  goods: {
    type: "array",
    maxItems: 50,
    items: object({
      description: text, ncCode: text, quantity: number, unit: text,
      netKg: number, grossKg: number, unitPrice: number, value: number, currency: text, nameRo: text,
    }),
  },
  transport: object({ plate: text, trailerPlate: text, carrierName: text, carrierCountry: text, carrierCode: text, date: text }),
  deliveryAddress: text,
  document: object({ number: text, date: text }),
  totalGrossKg: number,
  totalValue: number,
  ncLegend: { type: "array", maxItems: 30, items: object({ key: text, code: text }) },
  borderCrossing: text,
};

const CMR_WEIGHT_SCHEMA = object({
  grossTotalKg: number,
  grossRowsKg: { type: "array", items: number, maxItems: 50 },
  volumeTotalM3: number,
});

export const shipmentExtractTask = defineTask<ShipmentExtractInput, DocumentReading>({
  id: READ_TASK_ID,
  description: "Reads one invoice, CMR or aviz (photo or PDF text) or the transport e-mail into the shipment's fields (null when unsure).",
  inputSchema,
  acceptsImage: true,
  // Up to 50 goods lines with 9 fields each: more than the default AI_MAX_TOKENS.
  minMaxTokens: 6000,
  redactInput: false,
  userText: (input) =>
    input.text === undefined
      ? `Document type: ${DOCUMENT_NAMES[input.kind]}. Read the attached photo.` +
        (input.ocrEvidence ? "\nOCR evidence (may contain transcription errors):\n" + input.ocrEvidence : "")
      : `Document type: ${DOCUMENT_NAMES[input.kind]}. Its text:\n${input.text}`,
  systemPrompt: (input, dataTag) =>
    [
      `You read one ${input.text === undefined ? "photographed" : "text of a"} ${DOCUMENT_NAMES[input.kind]} and answer with JSON only, in the given schema.`,
      ...(input.ocrEvidence ? ["Use OCR evidence to locate fields, and check it against the photo. Copy only values that belong to the requested row and column."] : []),
      "Copy what is written. Use null when the document does not show a value or you are not sure. Never guess.",
      "supplier = the seller / sender (CMR box 1). country and carrierCountry = 2-letter codes (Germany DE, France FR, Greece EL).",
      "buyer = the customer billed (Client, Kunde, Cumparator; CMR box 2), often the address at the top. Supplier and buyer are two different companies.",
      "goods = one item per goods line. Leave out lines that are not goods: transport / freight (PORT, Fracht),",
      "payment terms, discounts, bank details, and pages of general terms.",
      "ncCode = only the printed customs tariff code (CN, HS, Zolltarif, Zolltarifnummer, nomenclature douaniere, cod NC). Two groups of four digits form one 8-digit code; join its digits, preserve the full printed code. Never use Pos., Art.-Nr., SKU or a placeholder such as 9999 as the tariff code. If missing or unclear, use null;",
      "if the line shows only a letter key (e.g. A), put only that key (\"A\") and copy the footer legend into ncLegend (key -> code).",
      "quantity = the number of units on the line; unitPrice = the price of one unit (PU, Einzelpreis, pret unitar); value = the line total.",
      "value is without VAT; currency = 3 letters (EUR, RON, HUF). netKg / grossKg only when written per line.",
      ...(input.kind === "invoice" ? ["Read invoice pages in order. Supplier is the issuing company, often in the legal footer. In an ANAF acquisition declaration this seller is the Partner; the Romanian buyer is the Declarant. Intracom is the seller's VAT ID: copy just the identifier, e.g. Intracom FR 12 345 678 901 gives FR12345678901. Keep buyer TVA, Siret and order references out of supplier.taxId. Use the invoice number and issue date for document.",
        "Follow the column headers for each row: Pos., Art.-Nr., description, customs code, QTY, weight, UNIT PRICE and TOTAL PRICE are distinct. netKg = the number under Netto kg / Net weight (kg); grossKg = Brutto kg / Gross weight (kg), if present on that row. Never use tariff digits as weight. Join wrapped descriptions to their item. Keep every physical goods row in printed order, including repeated NC codes. Skip services (workshop preparation, assembly, installation), freight, payment and bank rows even if they have a quantity or customs key.",
        "In a customs/origin cell such as A FR, ncCode is A. Copy only populated legend mappings; join spaced digits and preserve the full code. Do not group rows or distribute packing weights.",
        "Use an explicit line currency first, otherwise use the invoice currency printed in the heading or total (IN EUR, euro symbol = EUR, lei = RON). An EX WORKS goods total belongs in totalValue. Without printed currency use null.",
        "Use the delivery address block (Adresse Livraison, Lieferadresse, Adresa de livrare, Delivery address) for deliveryAddress, even if a freight route or buyer address names another town.",
      ] : []),
      "description = the original item text. nameRo = a short, literal Romanian technical name, capitals, no diacritics. Preserve printed model, size and standard identifiers (dimensions, DIN, ISO), including those in the item reference when clearly applicable. Translate a material by its exact meaning (laiton/Messing/brass = ALAMA, not another metal); never swap one material, colour or size for another. If unsure of the translation, copy the original item name and its specifications instead. Never invent a different product.",
      "transport.plate = the truck (tractor) plate (CMR box 25); trailerPlate = the trailer's plate (remorca, Anhanger, remorque);",
      "carrierCode = the carrier's VAT or tax number (CUI). transport.date = the loading / transport date.",
      "borderCrossing = the border crossing into Romania as written (vama, PTF, Grenzübergang), e.g. \"Bors 2\"; else null.",
      "deliveryAddress = place of delivery (CMR box 3, or the invoice's delivery address) as \"Street number, Town\".",
      "document = this document's own number and date. totalGrossKg = the total gross weight written on it",
      "(also in packing notes: Poids total, Gesamtgewicht, Greutate bruta).",
      "totalValue = the total of the goods without VAT (Total marchandises HT, Warenwert netto); null if the only total includes freight.",
      ...(input.kind === "cmr" ? ["Use CMR box 11 (Brutto kg / Gross weight kg) for totalGrossKg, never box 12 (volume, m3). On a Summe / Total row, copy the total from the kg column, not the adjacent volume. Use box 16 (carrier) for carrierName and carrier VAT/CUI; for a printed Romanian RO-prefixed CUI, put the digits alone in carrierCode and RO in carrierCountry. Do not use the sender's or consignee's tax ID. transport.date = the taking-over/loading date in box 4, not the issue date."] : []),
      ...(input.kind === "cmr" && input.imageBase64 !== undefined ? [
        "Transcribe the two neighbouring CMR columns separately. In cmrWeight.grossTotalKg copy only the printed box 11 total. In grossRowsKg copy each box 11 detail cell in goods row order (null for a blank or unreadable cell); omit the total row. In volumeTotalM3 copy only the printed box 12 volume total. Do not copy a box 12 number into box 11 or calculate missing entries.",
      ] : []),
      ...(input.kind === "request" ? ["Use goods = [] unless the e-mail lists goods. In the transport details, the company and VAT ID just above the vehicle line (Auto, Camion, LKW, Truck) are carrierName and carrierCode even without labels. In that line, tractor / trailer split the two full plates in that order. Copy the crossing name after phrases such as intrare prin, vama or PTF, including its number or motorway suffix; do not map it to a code. transport.date = the requested loading / transport day in the body (Incarcare, data transport), never the Date: header or forwarding timestamp. For a day.month without a year, use the body year or the header year when it makes the requested date unambiguous; otherwise null. document.number = an explicitly referenced order or invoice number."] : []),
      ...(input.text !== undefined && input.kind !== "request" ? ["In this text \" | \" separates the columns of a printed line."] : []),
      "Copy a plate in full, with its country letters (\"HU ABC 123\").",
      "Dates as YYYY-MM-DD. Numbers as plain JSON numbers with a dot: \"1.240,50 kg\" -> 1240.5, \"1 104,32\" -> 1104.32.",
      untrustedDataRule(dataTag),
    ].join("\n"),
  outputSchema: (input) => documentReadingSchema.transform((reading) => {
    if (input.kind === "cmr" && input.imageBase64 !== undefined) return checkCmrPhotoWeight(reading);
    if (input.kind !== "invoice" || input.text === undefined) return reading;
    const taxId = frenchInvoiceVat(input.text);
    const supplier = taxId !== null && (reading.supplier.country === null || reading.supplier.country === "FR")
      ? { ...reading.supplier, taxId }
      : reading.supplier;
    return { ...reading, supplier, goods: reconcileInvoiceGoods(input.text, reading.goods) };
  }),
  outputJsonSchema: (input) => object({
    ...OUTPUT_FIELDS,
    ...(input.kind === "cmr" && input.imageBase64 !== undefined ? { cmrWeight: CMR_WEIGHT_SCHEMA } : {}),
  }),
});

/** Keep a CMR photo total only when the distinct box readings support it. */
function checkCmrPhotoWeight(reading: DocumentReading): DocumentReading {
  const boxes = reading.cmrWeight;
  const gross = boxes?.grossTotalKg ?? null;
  const rows = boxes?.grossRowsKg ?? [];
  const rowSum = rows.length > 0 && rows.every((kg) => kg !== null && kg > 0)
    ? rows.reduce<number>((sum, kg) => sum + (kg ?? 0), 0)
    : null;
  const valid = gross !== null && gross > 0 && boxes?.volumeTotalM3 !== gross &&
    rowSum !== null && Math.abs(rowSum - gross) <= 0.01;
  const goods = reading.goods.map((line, index) => ({
    ...line,
    grossKg: valid && rows.length === reading.goods.length && rows[index] === line.grossKg ? line.grossKg : null,
  }));
  return { ...reading, totalGrossKg: valid ? gross : null, goods };
}

/** Repeated invoice footers agree on one explicitly labelled French VAT ID. */
function frenchInvoiceVat(text: string): string | null {
  const ids = new Set(
    Array.from(text.matchAll(/\bIntracom\s+(FR[ \t]*[A-HJ-NP-Z0-9][ \t]*[A-HJ-NP-Z0-9](?:[ \t]*\d){9})(?![ \t]*\d|[A-Z0-9])/gi),
      ([, id]) => id!.replace(/\s/g, "").toUpperCase()),
  );
  return ids.size === 1 ? [...ids][0]! : null;
}

/** Some EX WORKS invoices place service and packing notes inside the printed goods table. */
function reconcileInvoiceGoods(text: string, goods: DocumentReading["goods"]): DocumentReading["goods"] {
  const amounts = new Set(
    Array.from(text.matchAll(/^TOTAL PRICE EX WORKS[^|\n]*\|[ \t]*([\d., \t]+)$/gim),
      ([, amount]) => parseAmount(amount!)),
  );
  const [total] = amounts;
  if (amounts.size !== 1 || total == null || total <= 0) return goods;

  const trimmed = goods.filter((line) => {
    if (line.unitPrice != null) return true;
    if (line.value == null && /^(?:pr[eé]paration\s+des?\b|workshop preparation\b)/i.test(line.description?.trim() ?? "")) return false;
    return line.ncCode !== null || line.value !== total;
  });
  if (trimmed.length === goods.length || trimmed.some((line) => line.unitPrice == null || line.value === null)) return goods;
  const cents = trimmed.reduce((sum, line) => sum + Math.round((line.value ?? 0) * 100), 0);
  return cents === Math.round(total * 100) ? trimmed : goods;
}
