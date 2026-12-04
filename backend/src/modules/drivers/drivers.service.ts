/**
 * modules/drivers/drivers.service.ts
 *
 * What: the driver app's data: their trips (no prices, no supplier) and the Delivered tap.
 * Why:  the driver sees only what they need on the road. Drivers have no login (demo
 *       shortcut), so the driver id in the path decides whose trips these are; a trip of
 *       another driver answers 404, like a missing one.
 */
import { randomUUID } from "node:crypto";
import type { AppContext } from "../../context";
import { insertDocumentImage } from "../../db/documentImages.repo";
import { findDriver } from "../../db/drivers.repo";
import { findShipment, listDriverShipments, saveShipment } from "../../db/shipments.repo";
import { AppError, notFound } from "../../middleware/errors";
import { toModelImage } from "../ai/image";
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
  /** Photos this trip's driver sent from the road ("2 photos sent"). */
  documentCount: number;
  /** The new truck the driver reported, until the office sends it to ANAF (or refuses it). */
  truckChange: { plate: string } | null;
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
    documentCount: s.documents.filter((d) => d.byDriver).length,
    truckChange: s.truckChange,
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

/** The driver's own trip that left review, else 404 (as if it did not exist). */
function driverTripOr404(ctx: AppContext, driverId: string, tripId: string): Shipment {
  const s = findShipment(ctx.db, tripId);
  if (!s || s.driverId !== driverId || s.status === "draft" || s.status === "needs_review") throw notFound();
  return s;
}

/**
 * A CMR / aviz photo taken on the road. Stored like the operator's photos (checked to be a real
 * image before anything is saved) and shown on Review / ShipmentDetail.
 */
export function addTripPhoto(ctx: AppContext, driverId: string, tripId: string, input: { kind: "cmr" | "aviz"; imageBase64: string }): DriverTrip {
  const driver = driverOr404(ctx, driverId);
  const s = driverTripOr404(ctx, driverId, tripId);
  if (s.status === "closed") throw new AppError(409, "WRONG_STATUS", "This trip is closed");
  const image = toModelImage(input.imageBase64);
  const documentId = randomUUID();
  s.documents.push({ id: documentId, kind: input.kind, uri: `/shipments/${s.id}/documents/${documentId}/image`, number: null, date: null, byDriver: true });
  s.audit.push({ at: new Date().toISOString(), who: `Driver ${driver.name}`, what: `Photo sent from the road (${input.kind})` });
  ctx.db.transaction(() => {
    insertDocumentImage(ctx.db, documentId, s.id, { mediaType: image.mediaType, data: Buffer.from(image.base64, "base64") });
    saveShipment(ctx.db, s);
  })();
  return toDriverTrip(s);
}

/** TRUCK CHANGED on the road: the office approves it and sends it to ANAF (POST /shipments/:id/vehicle). */
export function reportTruckChange(ctx: AppContext, driverId: string, tripId: string, plate: string): DriverTrip {
  const driver = driverOr404(ctx, driverId);
  const s = driverTripOr404(ctx, driverId, tripId);
  if (s.status !== "declared") throw new AppError(409, "WRONG_STATUS", "The truck can change only on a trip with a UIT, before delivery");
  if (plate === s.transport.plate) throw new AppError(409, "SAME_PLATE", "This is already the declared truck");
  s.truckChange = { plate };
  s.audit.push({ at: new Date().toISOString(), who: `Driver ${driver.name}`, what: `Truck changed to ${plate} (waiting for the office)` });
  saveShipment(ctx.db, s);
  return toDriverTrip(s);
}

/** declared → delivered. Tapping again on a delivered trip changes nothing. */
export function markDelivered(ctx: AppContext, driverId: string, tripId: string): DriverTrip {
  const driver = driverOr404(ctx, driverId);
  const s = driverTripOr404(ctx, driverId, tripId);
  if (s.status === "delivered") return toDriverTrip(s);
  if (s.status !== "declared") throw new AppError(409, "WRONG_STATUS", "Only a trip with a UIT can be marked delivered");
  s.status = "delivered";
  s.audit.push({ at: new Date().toISOString(), who: `Driver ${driver.name}`, what: "Delivered" });
  saveShipment(ctx.db, s);
  return toDriverTrip(s);
}
