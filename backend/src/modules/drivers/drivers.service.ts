/**
 * modules/drivers/drivers.service.ts
 *
 * What: the driver app's data: their trips (no prices, no supplier) and the Delivered tap.
 * Why:  the driver sees only what they need on the road. Drivers have no login (demo
 *       shortcut), so the driver id in the path decides whose trips these are; a trip of
 *       another driver answers 404, like a missing one.
 */
import type { AppContext } from "../../context";
import { findDriver } from "../../db/drivers.repo";
import { findShipment, listDriverShipments, saveShipment } from "../../db/shipments.repo";
import { AppError, notFound } from "../../middleware/errors";
import { BORDER_CROSSINGS, COMPANY_NAME, splitAddress } from "../shipments/declaration";
import type { Shipment, ShipmentStatus } from "../shipments/shipments.types";

/** One trip as the driver sees it. Mirrors `DriverTrip` in mobile/src/types.ts. */
export interface DriverTrip {
  id: string;
  status: ShipmentStatus;
  routeFrom: string;
  routeTo: string;
  clientName: string;
  plate: string;
  uit: string | null;
  uitStartDate: string | null;
  uitValidityDays: number | null;
}

/** Built field by field, so nothing else of the shipment (prices, supplier) can leak. */
export function toDriverTrip(s: Shipment): DriverTrip {
  return {
    id: s.id,
    status: s.status,
    routeFrom: (s.route.borderCrossing !== null && BORDER_CROSSINGS[s.route.borderCrossing]) || "Border crossing",
    routeTo: splitAddress(s.route.endAddress).town || s.route.endAddress,
    clientName: COMPANY_NAME,
    plate: s.transport.plate ?? "",
    uit: s.uit,
    uitStartDate: s.uitStartDate,
    uitValidityDays: s.uitValidityDays,
  };
}

function driverOr404(ctx: AppContext, driverId: string) {
  const driver = findDriver(ctx.db, driverId);
  if (!driver) throw notFound();
  return driver;
}

export function listTrips(ctx: AppContext, driverId: string): DriverTrip[] {
  driverOr404(ctx, driverId);
  return listDriverShipments(ctx.db, driverId).map(toDriverTrip);
}

/** declared → delivered. Tapping again on a delivered trip changes nothing. */
export function markDelivered(ctx: AppContext, driverId: string, tripId: string): DriverTrip {
  const driver = driverOr404(ctx, driverId);
  const s = findShipment(ctx.db, tripId);
  if (!s || s.driverId !== driverId || s.status === "draft" || s.status === "needs_review") throw notFound();
  if (s.status === "delivered") return toDriverTrip(s);
  if (s.status !== "declared") throw new AppError(409, "WRONG_STATUS", "Only a trip with a UIT can be marked delivered");
  s.status = "delivered";
  s.audit.push({ at: new Date().toISOString(), who: `Driver ${driver.name}`, what: "Delivered" });
  saveShipment(ctx.db, s);
  return toDriverTrip(s);
}
