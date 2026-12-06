/**
 * modules/shipments/shipments.service.ts
 *
 * What: list, read, create, edit, add a document to, approve shipments and build their XML.
 * Why:  the status rules live here. Every change adds an audit line with the
 *       operator's email. All operators of the company share the shipments
 *       (one company per installation), so there is no per-user owner check.
 */
import { randomUUID } from "node:crypto";
import type { AppContext } from "../../context";
import { deleteDocumentImage, findDocumentImage, insertDocumentImage, type DocumentImage } from "../../db/documentImages.repo";
import { driverExists } from "../../db/drivers.repo";
import { deleteShipment, findShipment, insertShipment, listShipments as listRows, saveShipment } from "../../db/shipments.repo";
import type { AuthUser } from "../../middleware/authGuard";
import { AppError, notFound } from "../../middleware/errors";
import { toModelImage } from "../ai/image";
import { validateDeclaration } from "../anaf/validator";
import { buildXml } from "./declaration";
import { runChecks } from "./runChecks";
import { fieldChecks, normaliseNc } from "./shipments.checks";
import { PDF_MEDIA_TYPE, toPdf } from "./pdfText";
import type { AddDocumentInput, TransportRequestInput, UpdateShipmentInput } from "./shipments.schema";
import type { Shipment, ShipmentStatus } from "./shipments.types";
import { markEdited } from "./sources";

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
  const s = blankShipment(user.email, "Shipment created");
  insertShipment(ctx.db, s);
  return s;
}

/** An empty draft (not stored); `what` is its first audit line. */
export function blankShipment(who: string, what: string): Shipment {
  const now = new Date().toISOString();
  return {
    id: `s-${randomUUID()}`, status: "draft", createdAt: now, operationType: 10,
    partner: { name: null, country: null, taxId: null }, goods: [],
    transport: { plate: null, carrierName: null, carrierCountry: null, date: null },
    route: { borderCrossing: null, endAddress: "" }, documents: [], checks: [], declarationNeeded: null,
    driverId: null, uit: null, uitStartDate: null, uitValidityDays: null,
    confirmation: null, truckChange: null, audit: [{ at: now, who, what }],
  };
}

export async function updateShipment(ctx: AppContext, user: AuthUser, id: string, patch: UpdateShipmentInput): Promise<Shipment> {
  const s = load(ctx, id);
  const before = structuredClone(s);
  const { driverId, ...paper } = patch;

  if (Object.keys(paper).length > 0) {
    mustBeIn(s, EDITABLE, "This shipment was already sent to ANAF; its fields can no longer change");
    const { carrierCode, trailerPlate } = s.transport;
    Object.assign(s, paper);
    if (paper.transport && paper.transport.carrierCode === undefined) s.transport.carrierCode = carrierCode;
    if (paper.transport && paper.transport.trailerPlate === undefined) s.transport.trailerPlate = trailerPlate;
    for (const g of s.goods) if (g.ncCode) g.ncCode = normaliseNc(g.ncCode);
    // shortcut: the live CUI lookup awaits between load and save; an edit landing in that
    // moment (two operators on one shipment) is overwritten. Answers are cached for a day.
    await runChecks(ctx, s);
    // Fields written on a draft (by hand or from document reading) → review.
    // An approved shipment that changed must be reviewed again.
    if (s.status === "draft" || s.status === "ready") s.status = "needs_review";
  }
  if (driverId !== undefined) {
    mustBeIn(s, ASSIGNABLE, "The driver cannot change after delivery");
    if (driverId !== null && !driverExists(ctx.db, driverId)) {
      throw new AppError(400, "VALIDATION_ERROR", "The request data is not valid.", [{ field: "driverId", problem: "unknown driver" }]);
    }
    s.driverId = driverId;
  }
  markEdited(before, s, user.email);
  return save(ctx, user, s, `Edited ${Object.keys(patch).join(", ")}`);
}

export function addDocument(ctx: AppContext, user: AuthUser, id: string, doc: AddDocumentInput): Shipment {
  const s = load(ctx, id);
  mustBeIn(s, ["draft", "needs_review"], "Add documents to a draft or a shipment in review");
  const documentId = randomUUID();
  // Checked BEFORE anything is stored: the first bytes must be a real JPEG/PNG/WebP/GIF or PDF.
  const photo = doc.imageBase64 === undefined ? undefined : toModelImage(doc.imageBase64);
  const image: DocumentImage | undefined = photo
    ? { mediaType: photo.mediaType, data: Buffer.from(photo.base64, "base64") }
    : doc.pdfBase64 !== undefined ? { mediaType: PDF_MEDIA_TYPE, data: toPdf(doc.pdfBase64) } : undefined;
  // The same route serves a photo or a PDF (its content type says which).
  const uri = image ? `/shipments/${s.id}/documents/${documentId}/image` : doc.uri!;
  s.documents.push({
    id: documentId, kind: doc.kind, uri, number: doc.number ?? null, date: doc.date ?? null,
    source: doc.source ?? "office", addedBy: user.email, addedAt: new Date().toISOString(),
  });
  ctx.db.transaction(() => {
    if (image) insertDocumentImage(ctx.db, documentId, s.id, image);
    save(ctx, user, s, `Document added (${doc.kind}${photo ? ", photo" : image ? ", PDF" : ""})`);
  })();
  return s;
}

/**
 * Removes one wrong page before the shipment is sent. Fields already read keep their values
 * (and their fieldSources): the operator can Read documents again.
 */
export function removeDocument(ctx: AppContext, user: AuthUser, id: string, documentId: string): Shipment {
  const s = load(ctx, id);
  mustBeIn(s, ["draft", "needs_review"], "Remove documents from a draft or a shipment in review");
  const doc = s.documents.find((d) => d.id === documentId);
  if (!doc) throw notFound();
  s.documents = s.documents.filter((d) => d.id !== documentId && !d.id.startsWith(`${documentId}-inv`));
  ctx.db.transaction(() => {
    deleteDocumentImage(ctx.db, s.id, documentId);
    save(ctx, user, s, `Document removed (${doc.kind})`);
  })();
  return s;
}

/** A shipment the office does not keep ("Discard" on Capture, "Delete draft", "Remove shipment" on Review): gone with its papers.
 *  Only before approval: nothing approved or sent to ANAF is lost. */
/** Removes a shipment in any status, with its papers and the driver's trip. A declared UIT stays
 *  at ANAF: this only takes it out of CargoPass (the office's choice, confirmed on screen). */
export function removeShipment(ctx: AppContext, id: string): void {
  // shortcut: a declared UIT is not cancelled at ANAF (no cancel call in the simulator yet).
  load(ctx, id); // 404 for an unknown id
  deleteShipment(ctx.db, id);
}

/** Stores (or, with empty text, removes) the buyer's transport e-mail; Read documents reads it. */
export function setTransportRequest(ctx: AppContext, user: AuthUser, id: string, input: TransportRequestInput): Shipment {
  const s = load(ctx, id);
  mustBeIn(s, ["draft", "needs_review"], "Add the transport e-mail to a draft or a shipment in review");
  const text = input.text.trim();
  s.transportRequest = text === "" ? null : { text, source: input.source ?? "buyer", addedBy: user.email, addedAt: new Date().toISOString() };
  return save(ctx, user, s, text === "" ? "Transport e-mail removed" : "Transport e-mail added");
}

/** The stored photo of one document; 404 when the shipment or photo does not exist. */
export function getDocumentImage(ctx: AppContext, shipmentId: string, documentId: string): DocumentImage {
  const image = findDocumentImage(ctx.db, shipmentId, documentId);
  if (!image) throw notFound();
  return image;
}

export async function approveShipment(ctx: AppContext, user: AuthUser, id: string): Promise<Shipment> {
  const s = load(ctx, id);
  mustBeIn(s, ["needs_review"], "Approve only a shipment in review");
  // Re-check on the server: stored checks may predate a rule.
  await runChecks(ctx, s);
  if (s.checks.some((c) => c.level === "error")) {
    saveShipment(ctx.db, s);
    throw new AppError(409, "HAS_ERRORS", "Fix the errors before approving");
  }
  // The UIT goes to the driver's app: no driver, nobody to give it to.
  if (!s.driverId) throw new AppError(409, "NO_DRIVER", "Assign a driver before approving");
  s.status = "ready";
  return save(ctx, user, s, "Approved");
}

export interface XmlResult {
  xml: string;
  /** True only when our field checks, ANAF's XSD and ANAF's business rules all pass. */
  valid: boolean;
  /** Our field errors first (English), then ANAF's XSD and Schematron texts (Romanian). */
  errors: string[];
}

export async function getXml(ctx: AppContext, id: string): Promise<XmlResult> {
  const s = load(ctx, id);
  const xml = buildXml(s);
  const ours = fieldChecks(s).filter((c) => c.level === "error").map((c) => `${c.field}: ${c.message}`);
  const anaf = await validateDeclaration(xml);
  const errors = [...ours, ...anaf.schemaErrors, ...anaf.ruleErrors];
  return { xml, valid: anaf.wellFormed && errors.length === 0, errors };
}
