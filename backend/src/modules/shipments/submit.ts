/**
 * modules/shipments/submit.ts
 *
 * What: POST /shipments/:id/submit. Sends the XML to ANAF (ctx.anaf: the simulator unless
 *       ANAF_MODE=real), waits for ANAF's verdict and stores the UIT.
 *         ready ──upload──▶ submitted ──ok──▶ declared (UIT, start date, 15 days)
 *                                    └─nok / XML errors──▶ needs_review (ANAF's errors as checks)
 * Why:  ANAF answers "in prelucrare" first; the operator waits on one request (a few seconds)
 *       instead of polling. If ANAF is still busy at the end, the shipment stays `submitted`
 *       and calling submit again only asks ANAF for the status (no second upload).
 */
import type { AppContext } from "../../context";
import { findShipment, saveShipment } from "../../db/shipments.repo";
import type { AuthUser } from "../../middleware/authGuard";
import { AppError, notFound } from "../../middleware/errors";
import type { Stare } from "../anaf/anafClient";
import { DECLARANT_CUI, buildXml } from "./declaration";
import { runChecks } from "./runChecks";
import type { Shipment } from "./shipments.types";
import { noUitNeeded } from "./declarationRule";

/** UIT validity for operation 10 (intra-EU acquisition), in calendar days. */
const UIT_DAYS_OP10 = 15;

export interface PollOptions {
  intervalMs: number;
  maxWaitMs: number;
}
const DEFAULT_POLL: PollOptions = { intervalMs: 500, maxWaitMs: 15_000 };

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function audit(s: Shipment, user: AuthUser, what: string): void {
  s.audit.push({ at: new Date().toISOString(), who: user.email, what });
}

function load(ctx: AppContext, id: string): Shipment {
  const s = findShipment(ctx.db, id);
  if (!s) throw notFound();
  return s;
}

export async function submitShipment(ctx: AppContext, user: AuthUser, id: string, poll: PollOptions = DEFAULT_POLL): Promise<Shipment> {
  let s = load(ctx, id);
  if (s.status === "submitted" && s.anaf) return waitForAnaf(ctx, user, s, poll);
  if (s.status !== "ready") throw new AppError(409, "WRONG_STATUS", "Approve the shipment first");
  // Approve checks it too, but the driver can be removed again while the shipment is ready.
  if (!s.driverId) throw new AppError(409, "NO_DRIVER", "Assign a driver before sending");

  // The live CUI lookup may take a moment: check a copy, then claim the row as it is now.
  const checked = structuredClone(s);
  await runChecks(ctx, checked);
  s = load(ctx, id);
  if (s.status !== "ready") throw new AppError(409, "WRONG_STATUS", "This shipment is already being sent");
  s.checks = checked.checks;
  s.declarationNeeded = checked.declarationNeeded;
  if (s.checks.some((c) => c.level === "error")) {
    saveShipment(ctx.db, s);
    throw new AppError(409, "HAS_ERRORS", "Fix the errors before sending");
  }
  // Below 500 kg and 10,000 lei: no declaration, so no UIT is wasted. The driver already has the trip.
  if (noUitNeeded(s)) {
    saveShipment(ctx.db, s);
    throw new AppError(409, "NOT_NEEDED", `No UIT needed (${s.declarationNeeded!.reason}): nothing to send to ANAF`);
  }

  // Claim it before the first await, so a double click cannot upload twice.
  s.status = "submitted";
  saveShipment(ctx.db, s);

  let upload;
  try {
    upload = await ctx.anaf.upload(buildXml(s), DECLARANT_CUI, user.id);
  } catch (error) {
    s = load(ctx, id);
    s.status = "ready";
    saveShipment(ctx.db, s);
    throw new AppError(502, "ANAF_UNAVAILABLE", "ANAF did not answer. Try again.", undefined, error);
  }

  s = load(ctx, id);
  if (upload.ExecutionStatus === 1 || upload.index_incarcare === undefined) {
    return reject(ctx, user, s, (upload.errors ?? []).map((e) => e.errorMessage), "ANAF could not read the XML");
  }
  s.anaf = { index: upload.index_incarcare, ownerId: user.id, uit: upload.UIT ?? null, state: "in prelucrare" };
  audit(s, user, `Sent to ANAF (upload ${upload.index_incarcare})`);
  saveShipment(ctx.db, s);
  return waitForAnaf(ctx, user, s, poll);
}

/** Asks ANAF for the upload's status until it is decided or `maxWaitMs` has passed. */
export async function waitForVerdict(
  ctx: AppContext,
  index: number,
  ownerId: string,
  poll: PollOptions = DEFAULT_POLL,
): Promise<{ stare: Stare; errors: string[] }> {
  const deadline = Date.now() + poll.maxWaitMs;
  for (;;) {
    const status = await ctx.anaf.status(index, ownerId);
    if (!status) throw new AppError(502, "ANAF_UNKNOWN_UPLOAD", "ANAF does not know this upload.");
    const errors = (status.errors ?? []).map((e) => e.errorMessage);
    if (status.stare !== "in prelucrare" || Date.now() + poll.intervalMs > deadline) return { stare: status.stare, errors };
    await sleep(poll.intervalMs);
  }
}

async function waitForAnaf(ctx: AppContext, user: AuthUser, s: Shipment, poll: PollOptions): Promise<Shipment> {
  const anaf = s.anaf!;
  const { stare, errors } = await waitForVerdict(ctx, anaf.index, anaf.ownerId, poll);

  // Another request may have finished it while we waited: start from the stored row.
  const fresh = load(ctx, s.id);
  if (fresh.status !== "submitted") return fresh;
  if (stare === "in prelucrare") return fresh; // still busy: submit again to ask once more

  if (stare === "ok" && anaf.uit) {
    fresh.status = "declared";
    fresh.uit = anaf.uit;
    fresh.uitStartDate = fresh.transport.date;
    fresh.uitValidityDays = UIT_DAYS_OP10;
    fresh.anaf = { ...anaf, state: stare };
    audit(fresh, user, `UIT issued by ANAF: ${anaf.uit}`);
    saveShipment(ctx.db, fresh);
    return fresh;
  }
  fresh.anaf = { ...anaf, state: stare };
  return reject(ctx, user, fresh, errors, `ANAF refused the declaration (${stare})`);
}

/** Back to review, with ANAF's messages shown as errors (cleared by the next edit). */
function reject(ctx: AppContext, user: AuthUser, s: Shipment, errors: string[], what: string): Shipment {
  s.status = "needs_review";
  const messages = errors.length > 0 ? errors : [what];
  s.checks = [...s.checks.filter((c) => c.field !== "anaf"), ...messages.map((message) => ({ field: "anaf", level: "error" as const, message }))];
  audit(s, user, what);
  saveShipment(ctx.db, s);
  return s;
}
