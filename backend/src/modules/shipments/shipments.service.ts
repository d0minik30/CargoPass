/**
 * modules/shipments/shipments.service.ts
 *
 * What: list, read, create, edit, add a document to and approve shipments.
 * Why:  the status rules live here. Every change adds an audit line with the
 *       operator's email. All operators of the company share the shipments
 *       (one company per installation), so there is no per-user owner check.
 */
import { randomUUID } from "node:crypto";
import type { AppContext } from "../../context";
import { driverExists } from "../../db/drivers.repo";
import { findShipment, insertShipment, listShipments as listRows, saveShipment } from "../../db/shipments.repo";
import type { AuthUser } from "../../middleware/authGuard";
import { AppError, notFound } from "../../middleware/errors";
import { normaliseNc, recheck } from "./shipments.checks";
import type { AddDocumentInput, UpdateShipmentInput } from "./shipments.schema";
import type { Shipment, ShipmentStatus } from "./shipments.types";

/** Paper fields can be edited until the shipment is sent to ANAF. */
const EDITABLE: ShipmentStatus[] = ["draft", "needs_review", "ready"];
/** A driver can be (re)assigned until the trip is delivered. */
const ASSIGNABLE: ShipmentStatus[] = ["draft", "needs_review", "ready", "submitted", "declared"];

const wrongStatus = (message: string): AppError => new AppError(409, "WRONG_STATUS", message);

function mustBeIn(s: Shipment, allowed: ShipmentStatus[], message: string): void {
  if (!allowed.includes(s.status)) throw wrongStatus(message);
}

function load(ctx: AppContext, id: string): Shipment {
  const s = findShipment(ctx.db, id);
  if (!s) throw notFound();
  return s;
}

function save(ctx: AppContext, user: AuthUser, s: Shipment, what: string): Shipment {
  s.audit.push({ at: new Date().toISOString(), who: user.email, what });
  saveShipment(ctx.db, s);
  return s;
}

export function listShipments(ctx: AppContext): Shipment[] {
  return listRows(ctx.db);
}

export function getShipment(ctx: AppContext, id: string): Shipment {
  return load(ctx, id);
}

export function createShipment(ctx: AppContext, user: AuthUser): Shipment {
  const now = new Date().toISOString();
  const s: Shipment = {
    id: `s-${randomUUID()}`, status: "draft", createdAt: now, operationType: 10,
    partner: { name: null, country: null, taxId: null }, goods: [],
    transport: { plate: null, carrierName: null, carrierCountry: null, date: null },
    route: { borderCrossing: null, endAddress: "" }, documents: [], checks: [], declarationNeeded: null,
    driverId: null, uit: null, uitStartDate: null, uitValidityDays: null,
    confirmation: null, truckChange: null, audit: [{ at: now, who: user.email, what: "Shipment created" }],
  };
  insertShipment(ctx.db, s);
  return s;
}

export function updateShipment(ctx: AppContext, user: AuthUser, id: string, patch: UpdateShipmentInput): Shipment {
  const s = load(ctx, id);
  const { driverId, ...paper } = patch;

  if (Object.keys(paper).length > 0) {
    mustBeIn(s, EDITABLE, "This shipment was already sent to ANAF; its fields can no longer change");
    Object.assign(s, paper);
    for (const g of s.goods) if (g.ncCode) g.ncCode = normaliseNc(g.ncCode);
    s.checks = recheck(s);
    // An approved shipment that changed must be reviewed again.
    if (s.status === "ready") s.status = "needs_review";
  }
  if (driverId !== undefined) {
    mustBeIn(s, ASSIGNABLE, "The driver cannot change after delivery");
    if (driverId !== null && !driverExists(ctx.db, driverId)) {
      throw new AppError(400, "VALIDATION_ERROR", "The request data is not valid.", [{ field: "driverId", problem: "unknown driver" }]);
    }
    s.driverId = driverId;
  }
  return save(ctx, user, s, `Edited ${Object.keys(patch).join(", ")}`);
}

export function addDocument(ctx: AppContext, user: AuthUser, id: string, doc: AddDocumentInput): Shipment {
  const s = load(ctx, id);
  mustBeIn(s, ["draft", "needs_review"], "Add documents to a draft or a shipment in review");
  s.documents.push({ id: randomUUID(), kind: doc.kind, uri: doc.uri });
  return save(ctx, user, s, `Document added (${doc.kind})`);
}

export function approveShipment(ctx: AppContext, user: AuthUser, id: string): Shipment {
  const s = load(ctx, id);
  mustBeIn(s, ["needs_review"], "Approve only a shipment in review");
  if (s.checks.some((c) => c.level === "error")) throw new AppError(409, "HAS_ERRORS", "Fix the errors before approving");
  s.status = "ready";
  return save(ctx, user, s, "Approved");
}
