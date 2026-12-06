/**
 * modules/shipments/vehicle.ts
 *
 * What: POST /shipments/:id/vehicle. The truck of a declared shipment changed on the road
 *       (breakdown, reload): the driver reports the new plate (truckChange), the operator approves
 *       it here (or types a plate), and ANAF gets a `modifVehicul` message for the UIT. When ANAF
 *       accepts it, the plate changes and the request is cleared. The UIT stays the same.
 *         declared + truckChange ──modifVehicul ok──▶ declared, transport.plate = new plate
 *       The new plate also becomes the driver's usual truck.
 *       DELETE /shipments/:id/truck-change refuses the driver's request (nothing goes to ANAF).
 * Why:  after departure the plate is the only thing that may change (PROJECT.md §4); driving
 *       on with a plate ANAF does not know is a fine (20,000-100,000 lei).
 */
import type { AppContext } from "../../context";
import { findDriver, updateDriverRow } from "../../db/drivers.repo";
import { findShipment, saveShipment } from "../../db/shipments.repo";
import type { AuthUser } from "../../middleware/authGuard";
import { AppError, notFound } from "../../middleware/errors";
import { sendOnce } from "./anafMessage";
import { buildVehicleChangeXml } from "./declaration";
import type { Shipment } from "./shipments.types";
import type { PollOptions } from "./submit";
import { setSource } from "./sources";

/** Shipments whose vehicle change is being sent right now: a double click sends one message. */
const inProgress = new Set<string>();

function declaredOr409(ctx: AppContext, id: string): Shipment & { uit: string } {
  const s = findShipment(ctx.db, id);
  if (!s) throw notFound();
  if (s.status !== "declared" || !s.uit) throw new AppError(409, "WRONG_STATUS", "The truck can change only on a declared trip");
  return s as Shipment & { uit: string };
}

export async function changeVehicle(
  ctx: AppContext,
  user: AuthUser,
  id: string,
  input: { plate?: string; note?: string | null },
  poll?: PollOptions,
): Promise<Shipment> {
  const s = declaredOr409(ctx, id);
  const plate = input.plate ?? s.truckChange?.plate;
  if (!plate) throw new AppError(400, "VALIDATION_ERROR", "The request data is not valid.", [{ field: "plate", problem: "no new plate and no request from the driver" }]);
  if (plate === s.transport.plate) throw new AppError(409, "SAME_PLATE", "This is already the declared truck");
  if (inProgress.has(id)) throw new AppError(409, "IN_PROGRESS", "This vehicle change is already being sent");

  inProgress.add(id);
  try {
    const { index, sent } = await sendOnce(
      ctx, user, id, "modifVehicul", { plate, note: input.note ?? null },
      () => buildVehicleChangeXml(s.uit, plate, new Date(), input.note), poll,
    );
    const fresh = findShipment(ctx.db, id)!;
    const old = fresh.transport.plate;
    const fromDriver = fresh.truckChange?.plate === sent.plate && input.plate === undefined;
    fresh.transport.plate = sent.plate;
    setSource(fresh, "transport.plate", { from: fromDriver ? "driver" : "operator", documentId: null, by: user.email });
    fresh.truckChange = null;
    fresh.anafPending = null;
    fresh.audit.push({
      at: new Date().toISOString(),
      who: user.email,
      what: `Truck changed ${old ?? "?"} → ${sent.plate}, sent to ANAF (upload ${index})${sent.note ? `: ${sent.note}` : ""}`,
    });
    saveShipment(ctx.db, fresh);
    // The new truck is now the driver's usual one: the Drivers list and the phone's Send papers show it.
    const driver = fresh.driverId ? findDriver(ctx.db, fresh.driverId) : undefined;
    if (driver) updateDriverRow(ctx.db, driver.id, driver.name, sent.plate);
    return fresh;
  } finally {
    inProgress.delete(id);
  }
}

/** The operator refuses the driver's truck change: nothing goes to ANAF. */
export function refuseTruckChange(ctx: AppContext, user: AuthUser, id: string): Shipment {
  const s = findShipment(ctx.db, id);
  if (!s) throw notFound();
  if (!s.truckChange) throw new AppError(409, "NO_TRUCK_CHANGE", "The driver did not report a truck change");
  if (s.anafPending?.kind === "modifVehicul") throw new AppError(409, "IN_PROGRESS", "This truck change was already sent to ANAF");
  s.audit.push({ at: new Date().toISOString(), who: user.email, what: `Truck change to ${s.truckChange.plate} refused` });
  s.truckChange = null;
  saveShipment(ctx.db, s);
  return s;
}
