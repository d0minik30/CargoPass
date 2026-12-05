/**
 * modules/shipments/confirm.ts
 *
 * What: POST /shipments/:id/confirm. After the driver's "Delivered", the operator confirms the
 *       goods: full, partial or rejected. That is sent to ANAF as a `confirmare` message for
 *       the UIT (required for intra-EU acquisitions); when ANAF accepts it, the shipment closes.
 *         delivered ──confirmare ok──▶ closed (confirmation = full | partial | rejected)
 *       No UIT needed (below both thresholds): closed right away, nothing goes to ANAF.
 * Why:  the confirmation is part of the declaration, so it goes through the same ANAF client
 *       (the simulator unless ANAF_MODE=real) and the same wait as submit.
 */
import type { AppContext } from "../../context";
import { findShipment, saveShipment } from "../../db/shipments.repo";
import type { AuthUser } from "../../middleware/authGuard";
import { AppError, notFound } from "../../middleware/errors";
import { sendOnce } from "./anafMessage";
import { noUitNeeded } from "./declarationRule";
import { buildConfirmationXml, type ConfirmationKind } from "./declaration";
import type { Shipment } from "./shipments.types";
import type { PollOptions } from "./submit";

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
  if (s.status !== "delivered") throw new AppError(409, "WRONG_STATUS", "Confirm only a delivered shipment");
  if (!s.uit) {
    if (!noUitNeeded(s)) throw new AppError(409, "WRONG_STATUS", "Confirm only a delivered shipment");
    s.status = "closed";
    s.confirmation = input.kind;
    s.audit.push({
      at: new Date().toISOString(),
      who: user.email,
      what: `Delivery confirmed (${input.kind}); no UIT needed, nothing sent to ANAF${input.note ? `: ${input.note}` : ""}`,
    });
    saveShipment(ctx.db, s);
    return s;
  }
  if (inProgress.has(id)) throw new AppError(409, "IN_PROGRESS", "This confirmation is already being sent");

  inProgress.add(id);
  try {
    const { index, sent } = await sendOnce(
      ctx, user, id, "confirmare", { confirmation: input.kind, note: input.note ?? null },
      () => buildConfirmationXml(s.uit!, input.kind, input.note), poll,
    );
    const fresh = findShipment(ctx.db, id)!;
    fresh.status = "closed";
    fresh.confirmation = sent.confirmation;
    fresh.anafPending = null;
    fresh.audit.push({
      at: new Date().toISOString(),
      who: user.email,
      what: `Delivery confirmed to ANAF (${sent.confirmation}, upload ${index})${sent.note ? `: ${sent.note}` : ""}`,
    });
    saveShipment(ctx.db, fresh);
    return fresh;
  } finally {
    inProgress.delete(id);
  }
}
