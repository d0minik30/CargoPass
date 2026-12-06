/**
 * modules/shipments/extract.ts
 *
 * What: POST /shipments/:id/extract. Reads every stored document of a draft (or a shipment in
 *       review): a photo as an image, a PDF by its text layer, and the transport e-mail's text;
 *       merges the readings into the fields and runs the checks.
 *         draft | needs_review ──extract──▶ needs_review (fields filled, errors/warnings set)
 *       Values in EUR, HUF... are converted to lei at BNR's rate of the document's date.
 * Why:  the reading is the AI task "shipment-extract" (ai/tasks/shipmentExtract.ts), one call per
 *       photo; the model only reads, this code decides. Needs the model (AI_PROVIDER, AI_MODEL).
 */
import type { AppContext } from "../../context";
import { findDocumentImage } from "../../db/documentImages.repo";
import { findShipment, saveShipment } from "../../db/shipments.repo";
import type { AuthUser } from "../../middleware/authGuard";
import { AppError, notFound } from "../../middleware/errors";
import { runTask, type RunnerLog } from "../ai/runner";
import { getTask } from "../ai/tasks";
import type { AnyAiTask } from "../ai/tasks/types";
import type { ExchangeRates } from "../rates/bnrRates";
import { romanianDate } from "./declaration";
import { READ_TASK_ID, applyReadings, documentReadingSchema, type ReadDocument, type ReadKind } from "./extraction";
import { applyPhotoOcr, photoOcrEvidence, readPhotoOcr } from "./photoOcr";
import { PDF_MEDIA_TYPE, pdfText } from "./pdfText";
import { runChecks } from "./runChecks";
import { normaliseNc } from "./shipments.checks";
import { deliveryNoteNumber, fillFromText } from "./textFallbacks";
import type { FieldCheck, Shipment } from "./shipments.types";

const READABLE = ["draft", "needs_review"];

function load(ctx: AppContext, id: string): Shipment {
  const s = findShipment(ctx.db, id);
  if (!s) throw notFound();
  if (!READABLE.includes(s.status)) {
    throw new AppError(409, "WRONG_STATUS", "Read documents only on a draft or a shipment in review");
  }
  return s;
}

const INVOICE_NUMBER = /\b(?:INVOICE|FACTURE|RECHNUNG|FACTURA|FATTURA|FAKTURA)\s*(?:N[°ºo]\.?|Nr\.?|No\.?|Number|Num[eé]ro)?\s*:?\s*([A-Z0-9][A-Z0-9\-/]{3,})/i;

/**
 * A PDF's text cut into its invoices: pages are grouped by the invoice number printed on them
 * ("INVOICE N° 26118460"); a page without one belongs to the invoice before it. One part when
 * the PDF holds one invoice (or none is found).
 */
export function splitInvoices(text: string): { number: string | null; text: string }[] {
  const pages = text.split(/(?=^--- page \d+ ---$)/m).filter((p) => p.trim() !== "");
  const parts: { number: string | null; text: string }[] = [];
  for (const page of pages) {
    const number = INVOICE_NUMBER.exec(page)?.[1] ?? null;
    const last = parts.at(-1);
    if (last && (!number || last.number === number || last.number === null)) {
      last.number ??= number;
      last.text += page;
    } else parts.push({ number, text: page });
  }
  return parts.length > 1 && parts.every((p) => p.number) ? parts : [{ number: parts[0]?.number ?? null, text }];
}

/** `task` is looked up in the registry; tests pass their own. */
export async function extractShipment(
  ctx: AppContext,
  user: AuthUser,
  id: string,
  log: RunnerLog,
  task: AnyAiTask = getTask(READ_TASK_ID),
): Promise<Shipment> {
  const before = load(ctx, id);
  const stored = before.documents
    .map((d) => ({ doc: d, file: findDocumentImage(ctx.db, id, d.id) }))
    .filter((p) => p.file !== undefined);
  const request = before.transportRequest?.text ?? null;
  if (stored.length === 0 && !request) throw new AppError(409, "NO_PHOTOS", "Add a photo or PDF of the invoice or the CMR first");

  // shortcut: exact copies only (same kind, same bytes); a second photo of the same page is still read.
  // The same page added twice (a double tap, or the driver and the office both send it) would be read
  // twice and double its goods: a paper of the same kind with the same bytes as an earlier one is read once.
  const duplicates: FieldCheck[] = [];
  const files = stored.filter(({ doc, file }, i) => {
    const first = stored.findIndex((p) => p.doc.kind === doc.kind && p.file!.data.equals(file!.data));
    if (first === i) return true;
    duplicates.push({ field: "documents", level: "warning", message: `Paper ${i + 1} is the same file as paper ${first + 1}: read once (remove the copy)` });
    return false;
  });

  const today = romanianDate();
  const read = async (documentId: string, kind: ReadKind, input: { imageBase64: string; ocrEvidence?: string } | { text: string }): Promise<ReadDocument> => {
    const { output } = await runTask(ctx.ai, task, { kind, ...input }, log);
    const parsed = documentReadingSchema.safeParse(output);
    if (!parsed.success) throw new AppError(502, "AI_OUTPUT_INVALID", "The AI did not return a valid result. Please try again.");
    return { documentId, kind, reading: parsed.data };
  };
  type Result = { doc: ReadDocument | null; more?: ReadDocument[]; notes: FieldCheck[]; text?: string };

  // All papers and the e-mail are sent to the model at once: a local server that serves requests in
  // parallel (LM Studio: "Max Concurrent Predictions") answers in about the time of the slowest one,
  // instead of their sum. Results are kept in paper order, so the merge is the same as before.
  const jobs: Promise<Result>[] = files.map(async ({ doc, file }): Promise<Result> => {
    const notes: FieldCheck[] = [];
    if (file!.mediaType !== PDF_MEDIA_TYPE) {
      const ocr = ctx.config.photoOcrScript
        ? await readPhotoOcr(ctx.config.photoOcrScript, ctx.config.photoOcrLanguage, file!.data, file!.mediaType, log, doc.kind === "invoice")
        : null;
      const ocrEvidence = photoOcrEvidence(ocr, doc.kind);
      const read1 = await read(doc.id, doc.kind, {
        imageBase64: file!.data.toString("base64"),
        ...(ocrEvidence ? { ocrEvidence } : {}),
      });
      // Code checks the reading against what OCR located (CMR box 11, the invoice's table).
      notes.push(...applyPhotoOcr(read1.reading, doc.kind, ocr));
      return { doc: read1, notes, ...(ocr ? { text: ocr.text } : {}) };
    }
    const pdf = await pdfText(file!.data);
    const name = `The ${doc.kind === "cmr" ? "CMR" : doc.kind} PDF${doc.number ? ` ${doc.number}` : ""}`;
    if (pdf.text === "") {
      notes.push({ field: "documents", level: "warning", message: `${name} has no text (a scan?): upload a photo of it instead` });
      return { doc: null, notes };
    }
    if (pdf.cut) notes.push({ field: "documents", level: "warning", message: `${name} is long (${pdf.pages} pages): only the first pages were read` });
    // A supplier PDF often holds several invoices: each is read on its own; the second and later
    // get a document of their own (same file), so the declaration lists every invoice number.
    const parts = doc.kind === "invoice" ? splitInvoices(pdf.text) : [{ number: null, text: pdf.text }];
    if (parts.length > 1) notes.push({ field: "documents", level: "ok", message: `${name} holds ${parts.length} invoices (${parts.map((p) => p.number).join(", ")}): each read on its own` });
    const readings = await Promise.all(parts.map(async (part, i) => {
      const read1 = await read(i === 0 ? doc.id : `${doc.id}-inv${i + 1}`, doc.kind, { text: part.text });
      // What the model left empty and the text says plainly (weight, supplier VAT): code fills it.
      for (const f of fillFromText(read1.reading, doc.kind, part.text, name.replace(/^The /, "the "))) notes.push({ ...f, level: "ok" });
      return read1;
    }));
    return { doc: readings[0]!, more: readings.slice(1), notes, text: pdf.text };
  });
  if (request) {
    jobs.push((async (): Promise<Result> => {
      const read1 = await read("request", "request", { text: request });
      const notes = fillFromText(read1.reading, "request", request, "the transport e-mail").map((f): FieldCheck => ({ ...f, level: "ok" }));
      return { doc: read1, notes, text: request };
    })());
  }
  const docs: ReadDocument[] = [];
  const notes: FieldCheck[] = [...duplicates];
  const texts: string[] = [];
  for (const r of await Promise.all(jobs)) {
    notes.push(...r.notes);
    if (r.doc) docs.push(r.doc, ...(r.more ?? []));
    if (r.text) texts.push(r.text);
  }
  // A CMR prints the delivery note's number in its boxes; a model may take it for the CMR's own.
  for (const d of docs) {
    const number = d.kind === "cmr" ? d.reading.document.number : null;
    const note = number ? deliveryNoteNumber(number, texts) : null;
    if (note) {
      notes.push({ field: "documents", level: "warning", message: `CMR number ${number} looks like the delivery note number (${note}): enter the CMR's own number` });
    }
  }
  if (docs.length === 0) throw new AppError(409, "NO_TEXT", notes[0]?.message ?? "Nothing to read");

  const converted = await convertToLei(ctx.rates, docs, today);

  // The model can take seconds: work on the shipment as it is now, not as it was before.
  const s = load(ctx, id);
  // The extra invoices of a PDF: their documents are made again from this reading.
  s.documents = s.documents.filter((d) => !/-inv\d+$/.test(d.id) || !stored.some((p) => d.id.startsWith(`${p.doc.id}-inv`)));
  for (const d of docs) {
    const parent = /-inv\d+$/.test(d.documentId) ? s.documents.find((x) => d.documentId.startsWith(`${x.id}-inv`)) : undefined;
    // shortcut: the extra invoice's document shares the PDF's file (its preview is the whole PDF).
    if (parent) s.documents.push({ ...parent, id: d.documentId, number: null, date: null });
  }
  const warnings = [...notes, ...converted, ...applyReadings(s, docs, user.email)];
  for (const g of s.goods) if (g.ncCode) g.ncCode = normaliseNc(g.ncCode);
  // The reading's own warnings replace the ones from an earlier reading.
  s.checks = s.checks.filter((c) => c.field !== "goods");
  await runChecks(ctx, s, warnings);
  s.status = "needs_review";
  const papers = docs.filter((d) => d.kind !== "request").length;
  s.audit.push({
    at: new Date().toISOString(),
    who: user.email,
    what: `Fields read from ${papers} document${papers === 1 ? "" : "s"}${request ? " and the transport e-mail" : ""} (AI: ${ctx.ai.model})`,
  });
  saveShipment(ctx.db, s);
  return s;
}

const IN_LEI = ["RON", "LEI"];

/**
 * Values in another currency → lei at BNR's rate of the document's date (or the latest earlier
 * day), in place (the unit price too). Returns one warning per currency and day: the operator
 * checks that the currency was read right, since a wrong one changes every amount. Without a rate the value stays as
 * read, and applyReadings leaves it empty with a warning.
 */
async function convertToLei(rates: ExchangeRates, docs: ReadDocument[], today: string): Promise<FieldCheck[]> {
  const notes = new Map<string, FieldCheck>();
  for (const { reading } of docs) {
    // shortcut: the invoice date's rate; the VAT rules may ask for another day's rate in some cases.
    const day = reading.document.date && /^\d{4}-\d{2}-\d{2}$/.test(reading.document.date) ? reading.document.date : today;
    // The invoice total is in the lines' currency: converted at the same rate (completeness check).
    const foreign = reading.goods.find((g) => g.currency !== null && !IN_LEI.includes(g.currency.toUpperCase()))?.currency;
    if (foreign && reading.totalValue != null) {
      const bnr = await rates(foreign, day);
      reading.totalValue = bnr ? Math.round(reading.totalValue * bnr.rate * 100) / 100 : null;
    }
    for (const g of reading.goods) {
      if (g.value === null || g.currency === null || IN_LEI.includes(g.currency.toUpperCase())) continue;
      const bnr = await rates(g.currency, day);
      if (!bnr) continue;
      g.value = Math.round(g.value * bnr.rate * 100) / 100;
      if (g.unitPrice != null) g.unitPrice = Math.round(g.unitPrice * bnr.rate * 10000) / 10000;
      g.currency = "RON";
      notes.set(`${bnr.currency} ${bnr.date}`, {
        field: "goods",
        level: "ok",
        message: `Values in ${bnr.currency} converted to lei at the BNR rate of ${bnr.date}: ${bnr.rate} (check that the invoice is in ${bnr.currency})`,
      });
    }
  }
  return [...notes.values()];
}
