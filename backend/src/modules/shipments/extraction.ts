/**
 * modules/shipments/extraction.ts
 *
 * What: the contract between document reading (the AI task, ai/tasks/shipmentExtract.ts) and the shipment, and the code
 *       that merges the readings of an invoice and a CMR into the shipment's fields.
 *         AI task "shipment-extract": input { kind: "invoice" | "cmr" | "aviz" | "request", imageBase64 | text }
 *                                     output DocumentReading (below; every field null when unsure)
 *       "request" = the buyer's transport e-mail (carrier, plates, date, border), stored as text.
 * Why:  the model only reads; this file decides which document wins for which field and adds
 *       the CMR-vs-invoice weight warning. Plain code, so it is tested without a model.
 *       Phase 1 (docs/etransport/WORKFLOW.md §8): ONE invoice per shipment. Several invoice photos
 *       are pages of it; a photo with another invoice number is not used (warning). Its lines
 *       become ANAF rows in invoiceGoods.ts.
 */
import { z } from "zod";
import { matchBorderCrossing } from "./borderCrossing";
import { BORDER_CROSSINGS } from "./declaration";
import { invoiceGoods } from "./invoiceGoods";
import { setSource, type FieldKey } from "./sources";
import type { DocumentKind, FieldCheck, Shipment } from "./shipments.types";

/** The id of the AI task in backend/src/modules/ai/tasks/index.ts. */
export const READ_TASK_ID = "shipment-extract";

const str = z.string().max(300).nullable();
const num = z.number().finite().nonnegative().nullable();

/** What the model returns for ONE document photo. Missing on the paper or unsure → null. */
export const documentReadingSchema = z
  .object({
    supplier: z.object({ name: str, country: z.string().max(2).nullable(), taxId: str }).strict(),
    /** The customer billed (optional for older readings): read so the model keeps it apart from the supplier. */
    buyer: z.object({ name: str, taxId: str }).strict().optional(),
    goods: z
      .array(
        z
          .object({
            description: str,
            ncCode: str,
            quantity: num,
            unit: str,
            netKg: num,
            grossKg: num,
            /** Price per unit as printed, in `currency` (optional for older readings). */
            unitPrice: num.optional(),
            /** Line value excl. VAT, in `currency`. */
            value: num,
            currency: z.string().max(3).nullable(),
            /** A generic Romanian name for the goods (ANAF's denumireMarfa), written by the model. */
            nameRo: str.optional(),
          })
          .strict(),
      )
      .max(50),
    transport: z
      .object({
        plate: str, carrierName: str, carrierCountry: z.string().max(2).nullable(), carrierCode: str, date: str,
        /** The trailer's plate (optional for older readings). */
        trailerPlate: str.optional(),
      })
      .strict(),
    /** The border crossing as written ("vama Borș 2"), mapped to ANAF's code by borderCrossing.ts. */
    borderCrossing: str.optional(),
    /** Place of delivery as written (CMR box 3), e.g. "Str. Fabricii 12, Cluj-Napoca". */
    deliveryAddress: str,
    /** The document's own number and date (YYYY-MM-DD). */
    document: z.object({ number: str, date: str }).strict(),
    /** Total gross weight written on the document, kg. */
    totalGrossKg: num,
    /** Invoice total excl. VAT, in the lines' currency (completeness check). Optional for older readings. */
    totalValue: num.optional(),
    /** Footer legend of NC codes ("A -> 94 05 42 39 90") when lines carry only a key. */
    ncLegend: z.array(z.object({ key: str, code: str }).strict()).max(30).optional(),
  })
  .strict();
export type DocumentReading = z.infer<typeof documentReadingSchema>;

/** What was read: a document photo / PDF, or the transport request e-mail. */
export type ReadKind = DocumentKind | "request";

export interface ReadDocument {
  /** The document's id; "request" for the transport e-mail. */
  documentId: string;
  kind: ReadKind;
  reading: DocumentReading;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isoOrNull = (date: string | null): string | null => (date && ISO_DATE.test(date) ? date : null);
const upper = (code: string | null): string | null => (code ? code.trim().toUpperCase() : null);

/** "RE 2026/04817" and "RE-2026-04817" are the same invoice. */
const sameNumber = (a: string, b: string): boolean => a.replace(/[\s\-/.]/g, "").toUpperCase() === b.replace(/[\s\-/.]/g, "").toUpperCase();

/** EU VAT number prefixes (Greece = EL, as ANAF writes it). */
const VAT_PREFIXES = new Set("AT BE BG CY CZ DE DK EE EL ES FI FR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK".split(" "));
/** EU VAT number formats after the 2-letter prefix (EC VIES). */
const VAT_FORMAT: Record<string, RegExp> = {
  AT: /^U\d{8}$/, BE: /^[01]\d{9}$/, BG: /^\d{9,10}$/, CY: /^\d{8}[A-Z]$/, CZ: /^\d{8,10}$/, DE: /^\d{9}$/,
  DK: /^\d{8}$/, EE: /^\d{9}$/, EL: /^\d{9}$/, ES: /^[A-Z0-9]\d{7}[A-Z0-9]$/, FI: /^\d{8}$/,
  FR: /^[A-HJ-NP-Z0-9]{2}\d{9}$/, HR: /^\d{11}$/, HU: /^\d{8}$/, IE: /^\d[A-Z0-9+*]\d{5}[A-Z]{1,2}$/,
  IT: /^\d{11}$/, LT: /^(\d{9}|\d{12})$/, LU: /^\d{8}$/, LV: /^\d{11}$/, MT: /^\d{8}$/, NL: /^\d{9}B\d{2}$/,
  PL: /^\d{10}$/, PT: /^\d{9}$/, RO: /^\d{2,10}$/, SE: /^\d{12}$/, SI: /^\d{8}$/, SK: /^\d{10}$/,
};
/**
 * A VAT number with an EU prefix must have its country's format: "FR34382978400010" (a SIRET
 * with FR in front) or "RO27304389XX" is not one. Without a prefix it cannot be checked: kept.
 */
export const vatLooksValid = (taxId: string): boolean => {
  const compact = taxId.toUpperCase().replace(/[\s.-]/g, "");
  const format = VAT_FORMAT[compact.slice(0, 2)];
  return !format || format.test(compact.slice(2));
};

/** "DE 123456789", "FR00999999999", "ATU12345678" → "DE", "FR", "AT"; no EU prefix → null. */
export const vatCountry = (taxId: string | null): string | null => {
  const m = /^([A-Z]{2})[\s.-]?[0-9A-Z]{2,}/.exec(taxId?.trim().toUpperCase() ?? "");
  return m && VAT_PREFIXES.has(m[1]!) ? m[1]! : null;
};

/** More than 1 kg and 1% apart (rounding on paper is fine). */
const differ = (a: number, b: number): boolean => Math.abs(a - b) > Math.max(1, b * 0.01);

/**
 * Writes the readings into the shipment. The invoice wins for supplier and goods; the CMR wins
 * for transport and delivery address, then the transport e-mail ("request"), then the invoice;
 * whatever one leaves empty, the next may fill. Returns the extra checks (warnings) the readings
 * raise; the field checks run afterwards as for any edit.
 */
export function applyReadings(s: Shipment, docs: ReadDocument[], by = "AI reading"): FieldCheck[] {
  const invoices = docs.filter((d) => d.kind === "invoice").map((d) => d.reading);
  const cmr = docs.filter((d) => d.kind === "cmr" || d.kind === "aviz").map((d) => d.reading);
  const request = docs.filter((d) => d.kind === "request").map((d) => d.reading);
  // Phase 1: the first invoice number read; photos without a number are its pages.
  const invoiceNumber = invoices.map((r) => r.document.number).find((n) => n) ?? null;
  const invoice = invoices.filter((r) => !invoiceNumber || !r.document.number || sameNumber(r.document.number, invoiceNumber));
  const otherInvoices = [...new Set(invoices.filter((r) => !invoice.includes(r)).map((r) => r.document.number))];
  // A plate the driver or the operator set stays unless a CMR names the truck; one read from a
  // paper earlier is read again. Older rows (no source) keep theirs.
  const plateSource = s.fieldSources?.["transport.plate"]?.from;
  const plateBefore = !plateSource || plateSource === "driver" || plateSource === "operator" ? s.transport.plate : null;
  const first = <T>(pick: (r: DocumentReading) => T | null, ...groups: DocumentReading[][]): T | null => {
    for (const r of groups.flat()) {
      const value = pick(r);
      if (value !== null && value !== "") return value;
    }
    return null;
  };

  // A field nobody read keeps what is stored (e.g. typed by the operator). A VAT number in the
  // wrong format (a SIRET, the buyer's dirty "RO...XX") is not used.
  const readTaxIds = [...invoice, ...cmr].map((r) => r.supplier.taxId).filter((t): t is string => !!t && t.trim() !== "");
  const badTaxIds = readTaxIds.filter((t) => !vatLooksValid(t));
  s.partner = {
    name: first((r) => r.supplier.name, invoice, cmr) ?? s.partner.name,
    country: upper(first((r) => r.supplier.country, invoice, cmr)) ?? s.partner.country,
    taxId: first((r) => (r.supplier.taxId && vatLooksValid(r.supplier.taxId) ? r.supplier.taxId : null), invoice, cmr) ?? s.partner.taxId,
  };
  // No country read: the VAT number's prefix says it. A different one is the operator's to check.
  const vat = vatCountry(s.partner.taxId);
  const countryWarnings: FieldCheck[] = [];
  if (badTaxIds.length > 0 && !readTaxIds.some(vatLooksValid)) {
    countryWarnings.push({ field: "partner.taxId", level: "warning", message: `"${badTaxIds[0]}" is not a VAT number of that country: enter the supplier's VAT number` });
  }
  // The supplier and the buyer are never the same company: the model mixed them up.
  const buyer = invoice.map((r) => r.buyer).find((b) => b && (b.name || b.taxId));
  const same = (a: string | null | undefined, b: string | null | undefined) =>
    !!a && !!b && a.toUpperCase().replace(/[^A-Z0-9]/g, "") === b.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (buyer && (same(buyer.taxId, s.partner.taxId) || same(buyer.name, s.partner.name))) {
    countryWarnings.push({ field: "partner.name", level: "warning", message: "The supplier read is the invoice's buyer: enter the company that issued the invoice" });
  }
  if (vat && !s.partner.country) {
    s.partner.country = vat;
    countryWarnings.push({ field: "partner.country", level: "ok", message: `Supplier country ${vat} taken from the VAT number` });
  } else if (vat && s.partner.country && s.partner.country !== vat) {
    countryWarnings.push({ field: "partner.country", level: "warning", message: `Supplier country ${s.partner.country}, but the VAT number starts with ${vat}: check it` });
  }
  // The invoice's lines; only when it has none, the first CMR / aviz that lists goods.
  const goodsPages = invoice.some((r) => r.goods.length > 0) ? invoice : cmr.filter((r) => r.goods.length > 0).slice(0, 1);
  const rows = goodsPages.length > 0 ? invoiceGoods(goodsPages) : null;
  if (rows) s.goods = rows.goods;
  s.transport = {
    // The CMR names the truck that loaded; a plate already set (the driver's, the operator's)
    // beats the e-mail's and the invoice's, which are written before loading.
    plate: first((r) => r.transport.plate, cmr) ?? plateBefore ?? first((r) => r.transport.plate, request, invoice) ?? s.transport.plate,
    trailerPlate: first((r) => r.transport.trailerPlate ?? null, cmr, request, invoice) ?? s.transport.trailerPlate ?? null,
    carrierName: first((r) => r.transport.carrierName, cmr, request, invoice) ?? s.transport.carrierName,
    carrierCountry: upper(first((r) => r.transport.carrierCountry, cmr, request, invoice)) ?? s.transport.carrierCountry,
    carrierCode: first((r) => r.transport.carrierCode, cmr, request, invoice) ?? s.transport.carrierCode ?? null,
    date: isoOrNull(first((r) => isoOrNull(r.transport.date), cmr, request, invoice)) ?? s.transport.date,
  };
  // A plate is sent to ANAF without spaces or dashes: the e-mail's "CJ 34 XYZ" is that trailer.
  if (s.transport.trailerPlate) s.transport.trailerPlate = s.transport.trailerPlate.toUpperCase().replace(/[\s-]/g, "");
  const address = first((r) => r.deliveryAddress, cmr, request, invoice);
  if (address) s.route = { ...s.route, endAddress: address };

  // Which paper each field was read from (sources.ts), for the operator's dashboard.
  const docOf = new Map(docs.map((d) => [d.reading, d]));
  const readFrom = (key: FieldKey, pick: (r: DocumentReading) => unknown, ...groups: DocumentReading[][]) => {
    const reading = groups.flat().find((r) => { const v = pick(r); return v !== null && v !== undefined && v !== ""; });
    const d = reading && docOf.get(reading);
    if (d) setSource(s, key, { from: d.kind, documentId: d.documentId, by });
  };
  readFrom("partner", (r) => r.supplier.name, invoice, cmr);
  if (rows) readFrom("goods", (r) => (r.goods.length > 0 ? true : null), goodsPages);
  readFrom("transport.plate", (r) => r.transport.plate, cmr);
  if (!plateBefore && first((r) => r.transport.plate, cmr) === null) readFrom("transport.plate", (r) => r.transport.plate, request, invoice);
  readFrom("transport.trailerPlate", (r) => r.transport.trailerPlate, cmr, request, invoice);
  readFrom("transport.carrier", (r) => r.transport.carrierName ?? r.transport.carrierCode, cmr, request, invoice);
  readFrom("transport.date", (r) => isoOrNull(r.transport.date), cmr, request, invoice);
  readFrom("route.endAddress", (r) => r.deliveryAddress, cmr, request, invoice);
  const border = borderFrom(s, docs, [...request, ...cmr, ...invoice], by);
  for (const d of docs) {
    const doc = s.documents.find((x) => x.id === d.documentId);
    if (doc) {
      doc.number = d.reading.document.number;
      doc.date = isoOrNull(d.reading.document.date);
    }
  }

  const warnings: FieldCheck[] = [...countryWarnings, ...(rows?.warnings ?? []), ...border];
  if (otherInvoices.length > 0) {
    warnings.push({
      field: "goods",
      level: "warning",
      message: `Invoice ${otherInvoices.map((n) => n ?? "?").join(", ")} not used: one invoice per shipment for now (start another shipment for it)`,
    });
  }
  // Sums: the lines must add up to the total written on the same document.
  const sourceLines = goodsPages.flatMap((r) => r.goods);
  const linesGross = sourceLines.length === 0 ? null : sourceLines.reduce<number | null>((sum, g) => (sum === null || g.grossKg === null ? null : sum + g.grossKg), 0);
  const writtenGross = goodsPages.map((r) => r.totalGrossKg).find((v) => v !== null) ?? null;
  if (linesGross !== null && writtenGross !== null && differ(linesGross, writtenGross)) {
    warnings.push({ field: "goods", level: "warning", message: `Lines add up to ${linesGross} kg, the document's total says ${writtenGross} kg` });
  }
  const invoiceGross = first((r) => r.totalGrossKg, invoice);
  const cmrGross = first((r) => r.totalGrossKg, cmr);
  if (invoiceGross !== null && cmrGross !== null && differ(invoiceGross, cmrGross)) {
    warnings.push({ field: "goods", level: "warning", message: `Gross weight ${invoiceGross} kg differs from CMR ${cmrGross} kg` });
  }
  // The same truck on both papers (spaces and dashes do not count). On the plate field, so the
  // next edit (the operator picking the plate) clears it.
  const plain = (p: string | null) => (p ? p.toUpperCase().replace(/[\s-]/g, "") : null);
  const invoicePlate = plain(first((r) => r.transport.plate, invoice));
  const cmrPlate = plain(first((r) => r.transport.plate, cmr));
  const setPlate = plain(plateBefore);
  if (setPlate && cmrPlate && setPlate !== cmrPlate) {
    const who = s.fromDriver ? "The driver sent" : "The shipment had";
    warnings.push({ field: "transport.plate", level: "warning", message: `${who} truck ${setPlate}, the CMR names ${cmrPlate}` });
  }
  if (invoicePlate && cmrPlate && invoicePlate !== cmrPlate) {
    warnings.push({ field: "transport.plate", level: "warning", message: `The invoice names truck ${invoicePlate}, the CMR ${cmrPlate}` });
  }
  const requestPlate = plain(first((r) => r.transport.plate, request));
  if (requestPlate && cmrPlate && requestPlate !== cmrPlate) {
    warnings.push({ field: "transport.plate", level: "warning", message: `The transport e-mail names truck ${requestPlate}, the CMR ${cmrPlate}` });
  }
  const requestDate = isoOrNull(first((r) => isoOrNull(r.transport.date), request));
  const cmrDate = isoOrNull(first((r) => isoOrNull(r.transport.date), cmr));
  if (requestDate && cmrDate && requestDate !== cmrDate) {
    warnings.push({ field: "transport.date", level: "warning", message: `The transport e-mail says ${requestDate}, the CMR ${cmrDate}: check the transport date` });
  }
  return warnings;
}

/**
 * The border crossing as written (the e-mail first, then the CMR, the invoice) → ANAF's code.
 * One clear match is set, unless the operator picked one; a name that fits several crossings,
 * or none, is a warning on the field, so picking one clears it.
 */
function borderFrom(s: Shipment, docs: ReadDocument[], order: DocumentReading[], by: string): FieldCheck[] {
  const reading = order.find((r) => r.borderCrossing);
  if (!reading) return [];
  const written = reading.borderCrossing!;
  const field = "route.borderCrossing";
  const name = (code: number) => `${code} ${BORDER_CROSSINGS[code]}`;
  const match = matchBorderCrossing(written);
  if (match.kind === "none") return [{ field, level: "warning", message: `"${written}" is not a border crossing in ANAF's list: pick it` }];
  if (match.kind === "ambiguous") {
    return [{ field, level: "warning", message: `"${written}" may be ${match.codes.map(name).join(" or ")}: pick the crossing` }];
  }
  const picked = s.fieldSources?.[field]?.from === "operator" ? s.route.borderCrossing : null;
  if (picked !== null && picked !== match.code) {
    return [{ field, level: "warning", message: `The papers say ${name(match.code)}, the crossing picked is ${name(picked)}` }];
  }
  if (picked === null) {
    s.route = { ...s.route, borderCrossing: match.code };
    const d = docs.find((x) => x.reading === reading)!;
    setSource(s, field, { from: d.kind, documentId: d.documentId, by });
  }
  return [];
}

/**
 * What the demo invoice and CMR say (frontend/assets/demo/*-fliesen-weber.png, the same values as
 * the app's mockSeed s-demo). The AI task's answer with AI_PROVIDER=mock.
 */
export function demoReading(kind: ReadKind, today: string): DocumentReading {
  const empty: DocumentReading = {
    supplier: { name: null, country: null, taxId: null },
    goods: [],
    transport: { plate: null, carrierName: null, carrierCountry: null, carrierCode: null, date: null },
    deliveryAddress: null,
    document: { number: null, date: null },
    totalGrossKg: null,
  };
  if (kind === "invoice") {
    return {
      ...empty,
      supplier: { name: "Fliesen Weber GmbH", country: "DE", taxId: "DE287451903" },
      goods: [
        { description: "Ceramic floor tiles 60x60", ncCode: "69072100", quantity: 720, unit: "KGM", netKg: 720, grossKg: 740, value: 9800, currency: "RON", nameRo: "PLACI CERAMICE PENTRU PARDOSEALA" },
        // Planted problem: no NC code on the invoice line.
        { description: "Tile adhesive, 25 kg bags", ncCode: null, quantity: 480, unit: "KGM", netKg: 480, grossKg: 500, value: 3100, currency: "RON", nameRo: "ADEZIV PENTRU PLACI CERAMICE" },
      ],
      document: { number: "RE-2026-04817", date: today },
      totalGrossKg: 1240,
      totalValue: 12900,
      ncLegend: [],
    };
  }
  if (kind === "request") {
    // The buyer's e-mail: the same truck, its trailer, and the crossing.
    return {
      ...empty,
      transport: { plate: "HU ABC 123", trailerPlate: "HU XYZ 987", carrierName: "Transcarpat SRL", carrierCountry: "RO", carrierCode: "90000669", date: today },
      borderCrossing: "Borș 2 (A3)",
    };
  }
  return {
    ...empty,
    supplier: { name: "Fliesen Weber GmbH", country: "DE", taxId: null },
    // Planted problem: the plate as written on the CMR, with spaces.
    transport: { plate: "HU ABC 123", carrierName: "Transcarpat SRL", carrierCountry: "RO", carrierCode: "90000669", date: today },
    deliveryAddress: "Str. Fabricii 12, Cluj-Napoca",
    document: { number: "0047731", date: today },
    // Planted problem: the CMR weighs less than the invoice.
    totalGrossKg: 1180,
  };
}
