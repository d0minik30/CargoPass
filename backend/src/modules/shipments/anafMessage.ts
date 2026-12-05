/**
 * modules/shipments/anafMessage.ts
 *
 * What: sends one follow-up message about a UIT (`confirmare`, `modifVehicul`) and waits for
 *       ANAF's verdict, sending it only ONCE: the upload is remembered on the shipment
 *       (`anafPending`) until ANAF answers. Calling again while ANAF is still busy only asks
 *       for the status of that upload, with the values that were sent, whatever the new request.
 * Why:  a 504 "still processing" used to make the retry send a second message for the same UIT.
 */
import type { AppContext } from "../../context";
import { findShipment, saveShipment } from "../../db/shipments.repo";
import type { AuthUser } from "../../middleware/authGuard";
import { AppError } from "../../middleware/errors";
import { DECLARANT_CUI } from "./declaration";
import type { AnafPending } from "./shipments.types";
import { waitForVerdict, type PollOptions } from "./submit";

const WHAT = { confirmare: "confirmation", modifVehicul: "vehicle change" } as const;

/**
 * Returns what was actually sent and its upload index once ANAF says ok; throws 502 (ANAF down
 * or unreadable), 504 (still busy: call again) or 409 (refused). The caller clears
 * `anafPending` in the save that applies the result.
 */
export async function sendOnce<T extends AnafPending["sent"]>(
  ctx: AppContext,
  user: AuthUser,
  id: string,
  kind: AnafPending["kind"],
  sent: T,
  xml: () => string,
  poll?: PollOptions,
): Promise<{ index: number; sent: T }> {
  const s = findShipment(ctx.db, id)!;
  let pending = s.anafPending?.kind === kind ? s.anafPending : null;

  if (!pending) {
    let upload;
    try {
      upload = await ctx.anaf.upload(xml(), DECLARANT_CUI, user.id);
    } catch (error) {
      throw new AppError(502, "ANAF_UNAVAILABLE", "ANAF did not answer. Try again.", undefined, error);
    }
    const errors = (upload.errors ?? []).map((e) => e.errorMessage);
    if (upload.ExecutionStatus === 1 || upload.index_incarcare === undefined) {
      throw new AppError(502, "ANAF_REFUSED", `ANAF could not read the ${WHAT[kind]}.`, errors);
    }
    pending = { kind, index: upload.index_incarcare, ownerId: user.id, sent };
    const fresh = findShipment(ctx.db, id)!;
    fresh.anafPending = pending;
    saveShipment(ctx.db, fresh);
  }

  const verdict = await waitForVerdict(ctx, pending.index, pending.ownerId, poll);
  if (verdict.stare === "in prelucrare") {
    throw new AppError(504, "ANAF_BUSY", "ANAF is still processing. Try again in a moment: nothing will be sent twice.");
  }
  if (verdict.stare !== "ok") {
    const fresh = findShipment(ctx.db, id)!;
    fresh.anafPending = null;
    saveShipment(ctx.db, fresh);
    throw new AppError(409, "ANAF_REFUSED", `ANAF refused the ${WHAT[kind]}.`, verdict.errors);
  }
  return { index: pending.index, sent: pending.sent as T };
}
