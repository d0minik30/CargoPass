/**
 * modules/drivers/drivers.service.ts
 *
 * What: the driver app's data: their trips (no prices, no supplier) and the Delivered tap.
 * Why:  the driver sees only what they need on the road. Drivers log in with a code from the
 *       office (driverLogin); the route guard lets a token reach only its own driver's id, and
 *       a trip of another driver answers 404, like a missing one.
 *       Driver papers (docs/superpowers/specs/2026-12-05-driver-papers-design.md): at loading the
 *       driver starts a draft with their plate and sends the invoice / CMR / aviz photos; when all
 *       are sent the server reads them on its own (shipments/autoRead.ts), the office only steps in
 *       when a check fails and gives the final okay; the UIT reaches the same trip.
 */
import { randomUUID } from "node:crypto";
import type { AppContext } from "../../context";
import { insertDocumentImage, type DocumentImage } from "../../db/documentImages.repo";
import { PDF_MEDIA_TYPE, pdfText, toPdf } from "../shipments/pdfText";
import { deleteDriverRow, findDriver, findDriverByCodeHash, insertDriverSession, setDriverCode, updateDriverRow, type DriverRow } from "../../db/drivers.repo";
import { driverCodeHash, newDriverCode, normaliseDriverCode } from "../../security/driverCodes";
import { createRefreshToken } from "../../security/tokens";
import { findShipment, insertShipment, listDriverShipments, listShipmentsOfDriver, saveShipment } from "../../db/shipments.repo";
import type { AuthUser } from "../../middleware/authGuard";
import { AppError, notFound } from "../../middleware/errors";
import { runTask, type RunnerLog } from "../ai/runner";
import { getTask } from "../ai/tasks";
import { documentReadingSchema, READ_TASK_ID } from "../shipments/extraction";
import { toModelImage } from "../ai/image";
import { BORDER_CROSSINGS, COMPANY_NAME, splitAddress } from "../shipments/declaration";
import { noUitNeeded } from "../shipments/declarationRule";
import { blankShipment } from "../shipments/shipments.service";
import { setSource } from "../shipments/sources";
import { startAutoRead } from "../shipments/autoRead";
import type { DocumentKind, Shipment, ShipmentStatus } from "../shipments/shipments.types";

/** Papers a driver can have waiting in the office at once (the routes have no login). */
export const MAX_OPEN_PAPERS = 5;
const IN_OFFICE: ShipmentStatus[] = ["draft", "needs_review"];
/** On the road: a UIT issued (even an expired one), or approved with no UIT needed, and not delivered yet. */
const onTheRoad = (s: Shipment) => s.status === "declared" || (s.status === "ready" && noUitNeeded(s));

/** One trip as the driver sees it. Mirrors `DriverTrip` in frontend/src/types.ts. */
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
  /** Of those, pages per paper type, for the "Papers sent" checklist (an old aviz is in the count only). */
  sentPages: { invoice: number; cmr: number };
  /** The new truck the driver reported, until the office sends it to ANAF (or refuses it). */
  truckChange: { plate: string } | null;
  /**
   * Does this load need a UIT? `required: false` = no UIT (below 500 kg and 10,000 lei): the
   * trip is ready to drive once approved (`ready`), and Delivered works without a UIT.
   * null = not worked out yet (papers still in the office). `grossKg` is the load's gross weight, so
   * the phone can say the reason in its own language (`reason` is the office's English). No value: no prices.
   */
  declarationNeeded: { required: boolean; reason: string; grossKg: number } | null;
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
    sentPages: {
      invoice: s.documents.filter((d) => d.byDriver && d.kind === "invoice").length,
      cmr: s.documents.filter((d) => d.byDriver && d.kind === "cmr").length,
    },
    truckChange: s.truckChange,
    declarationNeeded: s.declarationNeeded && {
      ...s.declarationNeeded,
      grossKg: Math.round(s.goods.reduce((sum, g) => sum + (g.grossKg ?? 0), 0)),
    },
  };
}

function driverOr404(ctx: AppContext, driverId: string) {
  const driver = findDriver(ctx.db, driverId);
  if (!driver) throw notFound();
  return driver;
}

/** The office corrects a driver's name or usual truck; a plate left out stays as it was, null clears it. */
export function updateDriver(ctx: AppContext, driverId: string, changes: { name: string; plate?: string }): DriverRow {
  const driver = driverOr404(ctx, driverId);
  const plate = changes.plate === undefined ? driver.plate : changes.plate;
  updateDriverRow(ctx.db, driverId, changes.name, plate);
  return { id: driverId, name: changes.name, plate };
}

/**
 * The office removes a driver. Refused while the driver is on a shipment that is not closed (a
 * UIT on the road must keep its driver). Closed ones lose the link; their history says who it was.
 */
/** The office gives the driver a new code; the old code and its phones stop working. */
export function newCodeFor(ctx: AppContext, driverId: string): DriverRow & { code: string } {
  const driver = driverOr404(ctx, driverId);
  const code = newDriverCode();
  setDriverCode(ctx.db, driverId, driverCodeHash(code, ctx.config.dataKey));
  return { ...driver, code };
}

/** The phone's login: the driver's code → that driver and a token for their routes. A wrong code: 401, no hint which part. */
export function driverLogin(ctx: AppContext, typed: string): { driver: DriverRow; token: string } {
  const code = normaliseDriverCode(typed);
  const driver = code ? findDriverByCodeHash(ctx.db, driverCodeHash(code, ctx.config.dataKey)) : undefined;
  if (!driver) throw new AppError(401, "WRONG_CODE", "This code is not valid. Ask the office for your code.");
  const session = createRefreshToken();
  insertDriverSession(ctx.db, { id: session.id, driverId: driver.id, secretHash: session.secretHash });
  return { driver: { id: driver.id, name: driver.name, plate: driver.plate }, token: session.token };
}

export function deleteDriver(ctx: AppContext, user: AuthUser, driverId: string): void {
  const driver = driverOr404(ctx, driverId);
  const theirs = listShipmentsOfDriver(ctx.db, driverId);
  const open = theirs.filter((s) => s.status !== "closed").length;
  if (open > 0) {
    throw new AppError(409, "DRIVER_BUSY", `${driver.name} is on ${open} open shipment${open > 1 ? "s" : ""}: pick another driver there first`);
  }
  const at = new Date().toISOString();
  ctx.db.transaction(() => {
    for (const s of theirs) {
      s.driverId = null;
      s.audit.push({ at, who: user.email, what: `Driver ${driver.name} deleted` });
      saveShipment(ctx.db, s);
    }
    deleteDriverRow(ctx.db, driverId);
  })();
}

export function listTrips(ctx: AppContext, driverId: string): DriverTrip[] {
  driverOr404(ctx, driverId);
  return listDriverShipments(ctx.db, driverId).map(toDriverTrip);
}

/**
 * The driver's own trip, else 404 (as if it did not exist). A shipment still in the office counts
 * only if the driver started it (their papers); the office's own drafts stay hidden.
 */
function driverTripOr404(ctx: AppContext, driverId: string, tripId: string): Shipment {
  const s = findShipment(ctx.db, tripId);
  if (!s || s.driverId !== driverId || (IN_OFFICE.includes(s.status) && !s.fromDriver)) throw notFound();
  return s;
}

/** "Send papers" at loading: a draft with this driver and truck, waiting for the photos. */
export function startPapers(ctx: AppContext, driverId: string, plate: string): DriverTrip {
  const driver = driverOr404(ctx, driverId);
  const theirs = listDriverShipments(ctx.db, driverId);
  // One load at a time: the next papers only once the trip on the road is delivered.
  if (theirs.some(onTheRoad)) {
    throw new AppError(409, "TRIP_RUNNING", "Finish the trip on the road (Delivered) before sending new papers");
  }
  const open = theirs.filter((s) => s.fromDriver && IN_OFFICE.includes(s.status));
  if (open.length >= MAX_OPEN_PAPERS) {
    throw new AppError(409, "TOO_MANY_PAPERS", `${MAX_OPEN_PAPERS} papers are already waiting for the office`);
  }
  const s = blankShipment(`Driver ${driver.name}`, `Papers started at loading (truck ${plate})`);
  s.driverId = driverId;
  s.fromDriver = true;
  s.transport.plate = plate;
  setSource(s, "transport.plate", { from: "driver", documentId: null, by: `Driver ${driver.name}` });
  setSource(s, "driverId", { from: "driver", documentId: null, by: `Driver ${driver.name}` });
  insertShipment(ctx.db, s);
  return toDriverTrip(s);
}

/**
 * A photo from the driver, stored like the operator's photos (checked to be a real image before
 * anything is saved) and shown on Review / ShipmentDetail:
 *   - on papers they started (still in the office): invoice / CMR / aviz, read by the office
 *     and declared like the operator's;
 *   - on a trip that left review: a CMR / aviz from the road, evidence only (not in the XML).
 */
function tripForPhoto(ctx: AppContext, driverId: string, tripId: string, kind: DocumentKind): Shipment {
  const s = driverTripOr404(ctx, driverId, tripId);
  if (s.status === "closed") throw new AppError(409, "WRONG_STATUS", "This trip is closed");
  if (!IN_OFFICE.includes(s.status) && kind === "invoice") {
    throw new AppError(400, "VALIDATION_ERROR", "Send the invoice with the papers at loading; from the road only a CMR or aviz");
  }
  return s;
}

export async function addTripPhoto(
  ctx: AppContext,
  driverId: string,
  tripId: string,
  input: { kind: DocumentKind; imageBase64?: string; pdfBase64?: string },
  log: RunnerLog,
): Promise<DriverTrip> {
  driverOr404(ctx, driverId);
  tripForPhoto(ctx, driverId, tripId, input.kind);
  if (input.pdfBase64 !== undefined) return addTripPdf(ctx, driverId, tripId, input.kind, toPdf(input.pdfBase64));
  const image = toModelImage(input.imageBase64!);
  const { output } = await runTask(ctx.ai, getTask(READ_TASK_ID), { kind: input.kind, imageBase64: image.base64 }, log);
  const parsed = documentReadingSchema.safeParse(output);
  if (!parsed.success) throw new AppError(502, "AI_OUTPUT_INVALID", "The AI did not return a valid result. Please try again.");

  const reading = parsed.data;
  const fields = [
    ...Object.values(reading.supplier),
    ...Object.values(reading.buyer ?? {}),
    ...Object.values(reading.transport),
    ...Object.values(reading.document),
    ...reading.goods.flatMap((line) => Object.values(line)),
    ...(reading.ncLegend ?? []).map(({ code }) => code),
    reading.borderCrossing, reading.deliveryAddress, reading.totalGrossKg, reading.totalValue,
  ];
  if (!fields.some((value) => typeof value === "number" || (typeof value === "string" && value.trim() !== ""))) {
    throw new AppError(422, "PHOTO_UNREADABLE", "No document data could be read from this photo. Please retake it.");
  }

  // Reload after the model call so concurrent uploads do not overwrite each other.
  return storeTripPage(ctx, driverId, tripId, input.kind, { mediaType: image.mediaType, data: Buffer.from(image.base64, "base64") }, "Photo");
}

/** A PDF page set from the phone: kept only when it has a text layer the office can read (a scan has none). */
async function addTripPdf(ctx: AppContext, driverId: string, tripId: string, kind: DocumentKind, data: Buffer): Promise<DriverTrip> {
  if ((await pdfText(data)).text === "") {
    throw new AppError(422, "PHOTO_UNREADABLE", "This PDF has no text (a scan?). Take a photo of the paper instead.");
  }
  return storeTripPage(ctx, driverId, tripId, kind, { mediaType: PDF_MEDIA_TYPE, data }, "PDF");
}

function storeTripPage(ctx: AppContext, driverId: string, tripId: string, kind: DocumentKind, file: DocumentImage, what: "Photo" | "PDF"): DriverTrip {
  const driver = driverOr404(ctx, driverId);
  const s = tripForPhoto(ctx, driverId, tripId, kind);
  const papers = IN_OFFICE.includes(s.status);
  const documentId = randomUUID();
  s.documents.push({
    id: documentId, kind, uri: `/shipments/${s.id}/documents/${documentId}/image`,
    number: null, date: null, byDriver: true, fromRoad: !papers,
    source: papers ? "driver_loading" : "driver_road", addedBy: `Driver ${driver.name}`, addedAt: new Date().toISOString(),
  });
  const pdf = what === "PDF" ? ", PDF" : "";
  s.audit.push({ at: new Date().toISOString(), who: `Driver ${driver.name}`, what: papers ? `Papers sent (${kind}${pdf})` : `${what} sent from the road (${kind})` });
  ctx.db.transaction(() => {
    insertDocumentImage(ctx.db, documentId, s.id, file);
    saveShipment(ctx.db, s);
  })();
  return toDriverTrip(s);
}

/**
 * The phone sent every page of the papers: read them now, without waiting for the office.
 * Answers at once (reading takes a while); the office sees the result in its Inbox.
 */
export function papersSent(ctx: AppContext, driverId: string, tripId: string, log: RunnerLog): DriverTrip {
  const driver = driverOr404(ctx, driverId);
  const s = driverTripOr404(ctx, driverId, tripId);
  if (!s.fromDriver || !IN_OFFICE.includes(s.status)) throw new AppError(409, "WRONG_STATUS", "These papers are no longer in the office");
  if (!s.documents.some((d) => d.byDriver)) throw new AppError(409, "NO_PHOTOS", "Send a photo or PDF of the papers first");
  s.audit.push({ at: new Date().toISOString(), who: `Driver ${driver.name}`, what: "All papers sent: reading them automatically" });
  saveShipment(ctx.db, s);
  void startAutoRead(ctx, s.id, log);
  return toDriverTrip(findShipment(ctx.db, s.id)!);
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

/** declared → delivered; with no UIT needed, ready → delivered. Tapping again changes nothing. */
export function markDelivered(ctx: AppContext, driverId: string, tripId: string): DriverTrip {
  const driver = driverOr404(ctx, driverId);
  const s = driverTripOr404(ctx, driverId, tripId);
  if (s.status === "delivered") return toDriverTrip(s);
  if (!onTheRoad(s)) throw new AppError(409, "WRONG_STATUS", "Only a trip with a UIT (or one that needs none) can be marked delivered");
  // The truck change must reach ANAF (or be refused) while the UIT is still on the road.
  if (s.truckChange) throw new AppError(409, "TRUCK_CHANGE_PENDING", "The office has not answered the truck change yet");
  s.status = "delivered";
  s.audit.push({ at: new Date().toISOString(), who: `Driver ${driver.name}`, what: "Delivered" });
  saveShipment(ctx.db, s);
  return toDriverTrip(s);
}
