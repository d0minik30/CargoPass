/**
 * modules/shipments/extract.ts
 *
 * What: POST /shipments/:id/extract. Reads every stored document photo of a draft (or a shipment
 *       in review), merges the readings into the fields and runs the checks.
 *         draft | needs_review ──extract──▶ needs_review (fields filled, errors/warnings set)
 * Why:  the reading is the AI task "shipment-extract" (Roby). Until it is registered, the demo
 *       readings of the Fliesen Weber invoice + CMR are used, so the app's flow works end to end.
 */
import type { AppContext } from "../../context";
import { findDocumentImage } from "../../db/documentImages.repo";
import { findShipment, saveShipment } from "../../db/shipments.repo";
import type { AuthUser } from "../../middleware/authGuard";
import { AppError, notFound } from "../../middleware/errors";
import { runTask, type RunnerLog } from "../ai/runner";
import { listTasks } from "../ai/tasks";
import type { AnyAiTask } from "../ai/tasks/types";
import { declarationNeeded } from "./declarationRule";
import { READ_TASK_ID, applyReadings, demoReading, documentReadingSchema, type ReadDocument } from "./extraction";
import { normaliseNc, recheck } from "./shipments.checks";
import type { Shipment } from "./shipments.types";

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
  task: AnyAiTask | undefined = listTasks().find((t) => t.id === READ_TASK_ID),
): Promise<Shipment> {
  const before = load(ctx, id);
  const photos = before.documents
    .map((d) => ({ doc: d, image: findDocumentImage(ctx.db, id, d.id) }))
    .filter((p) => p.image !== undefined);
  if (photos.length === 0) throw new AppError(409, "NO_PHOTOS", "Add a photo of the invoice or the CMR first");

  const today = new Date().toISOString().slice(0, 10);
  const docs: ReadDocument[] = [];
  for (const { doc, image } of photos) {
    let reading;
    if (task) {
      const { output } = await runTask(ctx.ai, task, { kind: doc.kind, imageBase64: image!.data.toString("base64") }, log);
      const parsed = documentReadingSchema.safeParse(output);
      if (!parsed.success) throw new AppError(502, "AI_OUTPUT_INVALID", "The AI did not return a valid result. Please try again.");
      reading = parsed.data;
    } else {
      // shortcut: no AI task "shipment-extract" yet → the demo invoice + CMR values, whatever the photo.
      reading = demoReading(doc.kind, today);
    }
    docs.push({ documentId: doc.id, kind: doc.kind, reading });
  }

  // The model can take seconds: work on the shipment as it is now, not as it was before.
  const s = load(ctx, id);
  const warnings = applyReadings(s, docs);
  for (const g of s.goods) if (g.ncCode) g.ncCode = normaliseNc(g.ncCode);
  // The reading's own warnings replace the ones from an earlier reading.
  s.checks = [...warnings, ...recheck({ ...s, checks: s.checks.filter((c) => c.field !== "goods") })];
  s.declarationNeeded = declarationNeeded(s);
  s.status = "needs_review";
  s.audit.push({
    at: new Date().toISOString(),
    who: user.email,
    what: `Fields read from ${docs.length} document${docs.length > 1 ? "s" : ""}${task ? "" : " (demo values: AI task not installed yet)"}`,
  });
  saveShipment(ctx.db, s);
  return s;
}
