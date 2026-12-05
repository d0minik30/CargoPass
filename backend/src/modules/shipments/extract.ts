/**
 * modules/shipments/extract.ts
 *
 * What: POST /shipments/:id/extract. Reads every stored document photo of a draft (or a shipment
 *       in review), merges the readings into the fields and runs the checks.
 *         draft | needs_review ──extract──▶ needs_review (fields filled, errors/warnings set)
 *       Values in EUR, HUF... are converted to lei at BNR's rate of the document's date.
 * Why:  the reading is the AI task "shipment-extract" (ai/tasks/shipmentExtract.ts), one call per
 *       photo; the model only reads, this code decides. With AI_PROVIDER=mock it answers the demo
 *       Fliesen Weber values, so the demo runs offline.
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
import { READ_TASK_ID, applyReadings, documentReadingSchema, type ReadDocument } from "./extraction";
import { runChecks } from "./runChecks";
import { normaliseNc } from "./shipments.checks";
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

/** `task` is looked up in the registry; tests pass their own. */
export async function extractShipment(
  ctx: AppContext,
  user: AuthUser,
  id: string,
  log: RunnerLog,
  task: AnyAiTask = getTask(READ_TASK_ID),
): Promise<Shipment> {
  const before = load(ctx, id);
  const photos = before.documents
    .map((d) => ({ doc: d, image: findDocumentImage(ctx.db, id, d.id) }))
    .filter((p) => p.image !== undefined);
  if (photos.length === 0) throw new AppError(409, "NO_PHOTOS", "Add a photo of the invoice or the CMR first");

  const today = romanianDate();
  const docs: ReadDocument[] = [];
  for (const { doc, image } of photos) {
    const { output } = await runTask(ctx.ai, task, { kind: doc.kind, imageBase64: image!.data.toString("base64") }, log);
    const parsed = documentReadingSchema.safeParse(output);
    if (!parsed.success) throw new AppError(502, "AI_OUTPUT_INVALID", "The AI did not return a valid result. Please try again.");
    docs.push({ documentId: doc.id, kind: doc.kind, reading: parsed.data });
  }

  const converted = await convertToLei(ctx.rates, docs, today);

  // The model can take seconds: work on the shipment as it is now, not as it was before.
  const s = load(ctx, id);
  const warnings = [...converted, ...applyReadings(s, docs, user.email)];
  for (const g of s.goods) if (g.ncCode) g.ncCode = normaliseNc(g.ncCode);
  // The reading's own warnings replace the ones from an earlier reading.
  s.checks = s.checks.filter((c) => c.field !== "goods");
  await runChecks(ctx, s, warnings);
  s.status = "needs_review";
  s.audit.push({
    at: new Date().toISOString(),
    who: user.email,
    what: `Fields read from ${docs.length} document${docs.length > 1 ? "s" : ""}${ctx.ai.name === "mock" ? " (demo values: AI_PROVIDER=mock)" : ` (AI: ${ctx.ai.model})`}`,
  });
  saveShipment(ctx.db, s);
  return s;
}

const IN_LEI = ["RON", "LEI"];

/**
 * Values in another currency → lei at BNR's rate of the document's date (or the latest earlier
 * day), in place. Returns one note per currency and day. Without a rate the value stays as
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
      g.currency = "RON";
      notes.set(`${bnr.currency} ${bnr.date}`, {
        field: "goods",
        level: "ok",
        message: `Values in ${bnr.currency} converted to lei at the BNR rate of ${bnr.date}: ${bnr.rate}`,
      });
    }
  }
  return [...notes.values()];
}
