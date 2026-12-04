/**
 * modules/shipments/confirm.ts
 *
 * What: POST /shipments/:id/confirm. After the driver's "Delivered", the operator confirms the
 *       goods: full, partial or rejected. That is sent to ANAF as a `confirmare` message for
 *       the UIT (required for intra-EU acquisitions); when ANAF accepts it, the shipment closes.
 *         delivered ──confirmare ok──▶ closed (confirmation = full | partial | rejected)
 * Why:  the confirmation is part of the declaration, so it goes through the same ANAF client
 *       (the simulator unless ANAF_MODE=real) and the same wait as submit.
 */
import type { AppContext } from "../../context";
import { findShipment, saveShipment } from "../../db/shipments.repo";
import type { AuthUser } from "../../middleware/authGuard";
import { AppError, notFound } from "../../middleware/errors";
import { DECLARANT_CUI, buildConfirmationXml, type ConfirmationKind } from "./declaration";
import type { Shipment } from "./shipments.types";
import { waitForVerdict, type PollOptions } from "./submit";

/** Shipments being confirmed right now: a double click must not send two confirmations. */
const inProgress = new Set<string>();

export async function confirmDelivery(
  ctx: AppContext,
  user: AuthUser,
  id: string,
  input: { kind: ConfirmationKind; note?: string | null },
  poll?: PollOptions,
): Promise<Shipment> {
  const s = findShipment(ctx.db, id);
  if (!s) throw notFound();
  if (s.status !== "delivered" || !s.uit) throw new AppError(409, "WRONG_STATUS", "Confirm only a delivered shipment");
  if (inProgress.has(id)) throw new AppError(409, "IN_PROGRESS", "This confirmation is already being sent");

  inProgress.add(id);
  try {
    let upload;
    try {
      upload = await ctx.anaf.upload(buildConfirmationXml(s.uit, input.kind, input.note), DECLARANT_CUI, user.id);
    } catch (error) {
      throw new AppError(502, "ANAF_UNAVAILABLE", "ANAF did not answer. Try again.", undefined, error);
    }
    const errors = (upload.errors ?? []).map((e) => e.errorMessage);
    if (upload.ExecutionStatus === 1 || upload.index_incarcare === undefined) {
      throw new AppError(502, "ANAF_REFUSED", "ANAF could not read the confirmation.", errors);
    }
    const verdict = await waitForVerdict(ctx, upload.index_incarcare, user.id, poll);
    if (verdict.stare === "in prelucrare") throw new AppError(504, "ANAF_BUSY", "ANAF is still processing. Try again in a moment.");
    if (verdict.stare !== "ok") throw new AppError(409, "ANAF_REFUSED", "ANAF refused the confirmation.", verdict.errors);

    const fresh = findShipment(ctx.db, id)!;
    fresh.status = "closed";
    fresh.confirmation = input.kind;
    fresh.audit.push({
      at: new Date().toISOString(),
      who: user.email,
      what: `Delivery confirmed to ANAF (${input.kind}, upload ${upload.index_incarcare})${input.note ? `: ${input.note}` : ""}`,
    });
    saveShipment(ctx.db, fresh);
    return fresh;
  } finally {
    inProgress.delete(id);
  }
}
