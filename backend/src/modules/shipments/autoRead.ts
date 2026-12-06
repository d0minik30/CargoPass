/**
 * modules/shipments/autoRead.ts
 *
 * What: reads the driver's papers on its own once the phone says they are all sent
 *       (POST /drivers/:driverId/trips/:tripId/papers-sent): the same Read documents and checks
 *       the operator would run, with "CargoPass (automatic)" in the audit.
 *         draft ──papers sent──▶ autoRead "reading" ──▶ needs_review, autoRead "done"
 *                                                  └──▶ draft, autoRead "failed" (the papers card says why)
 * Why:  the office no longer starts each reading. After it, the Inbox sorts the shipment as usual:
 *       errors → To fix, warnings → Check, all clean → Ready to send, where the operator's
 *       Approve all is the final okay before ANAF. Nothing goes to ANAF without the operator.
 */
import type { AppContext } from "../../context";
import { findShipment, saveShipment } from "../../db/shipments.repo";
import type { AuthUser } from "../../middleware/authGuard";
import { AppError } from "../../middleware/errors";
import type { RunnerLog } from "../ai/runner";
import { extractShipment } from "./extract";
import type { AutoRead, Shipment } from "./shipments.types";

/** Who the audit names for an automatic reading. */
export const ENGINE: AuthUser = { id: "cargopass-engine", email: "CargoPass (automatic)", role: "user" };

// shortcut: the job lives in memory: a server restart while reading leaves the card on "reading"
// (the operator can still open the papers and tap Read documents).
/** Readings running now, per shipment; a second "papers sent" during one asks for one more run after it. */
const running = new Map<string, Promise<void>>();
const again = new Set<string>();

function setState(ctx: AppContext, id: string, state: AutoRead["state"], message: string | null): Shipment | undefined {
  const s = findShipment(ctx.db, id);
  if (!s) return undefined; // deleted meanwhile
  s.autoRead = { state, at: new Date().toISOString(), message };
  saveShipment(ctx.db, s);
  return s;
}

async function readOnce(ctx: AppContext, id: string, log: RunnerLog): Promise<void> {
  try {
    await extractShipment(ctx, ENGINE, id, log);
    setState(ctx, id, "done", null);
  } catch (error) {
    const message = error instanceof AppError ? error.message : "The papers could not be read";
    if (!(error instanceof AppError)) log.warn({ err: error, shipmentId: id }, "automatic reading failed");
    setState(ctx, id, "failed", message);
  }
}

/**
 * Starts reading `id` in the background and returns at once, with the shipment marked "reading".
 * Only papers still in the office are read; the returned promise is for tests.
 */
export function startAutoRead(ctx: AppContext, id: string, log: RunnerLog): Promise<void> {
  const busy = running.get(id);
  if (busy) {
    again.add(id);
    return busy;
  }
  const job = (async () => {
    do {
      again.delete(id);
      if (!setState(ctx, id, "reading", null)) return;
      await readOnce(ctx, id, log);
    } while (again.has(id));
  })().finally(() => running.delete(id));
  running.set(id, job);
  return job;
}

/** The reading running now for `id`, if any (tests wait for it). */
export const autoReadJob = (id: string): Promise<void> | undefined => running.get(id);
