/**
 * modules/shipments/shipments.types.ts
 *
 * What: the Shipment shape the API sends. Mirrors `Shipment` in frontend/src/types.ts;
 *       change both together.
 */
import type { DocumentSource, FieldKey, FieldSource } from "./sources";

export const SHIPMENT_STATUSES = ["draft", "needs_review", "ready", "submitted", "declared", "delivered", "closed"] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export type CheckLevel = "ok" | "warning" | "error";
/** `field` is a path such as "transport.plate" or "goods.1.ncCode". */
export interface FieldCheck { field: string; level: CheckLevel; message: string }
export interface GoodsLine {
  description: string; ncCode: string | null; quantity: number | null; unit: string | null;
  netKg: number | null; grossKg: number | null; valueLei: number | null;
}
export const DOCUMENT_KINDS = ["invoice", "cmr", "aviz"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];
/** `number`, `date`, `byDriver` (photographed by the driver) and `fromRoad` (sent after the shipment
 *  left review: evidence, not a declared document) are backend extras (the app may ignore them);
 *  without a date the XML uses the transport date. */
export interface ShipmentDocument {
  id: string; kind: DocumentKind; uri: string; number?: string | null; date?: string | null; byDriver?: boolean; fromRoad?: boolean;
  /** Who handed the paper in, who added it and when (sources.ts). Older rows: see documentSource(). */
  source?: DocumentSource; addedBy?: string; addedAt?: string;
}
export interface AuditEntry { at: string; who: string; what: string }

export interface Shipment {
  id: string; status: ShipmentStatus; createdAt: string;
  operationType: 10;
  partner: { name: string | null; country: string | null; taxId: string | null };
  goods: GoodsLine[];
  /** `carrierCode` (carrier CUI / VAT code) is a backend extra: ANAF needs it for a Romanian carrier (BR-043). */
  transport: {
    plate: string | null; carrierName: string | null; carrierCountry: string | null; carrierCode?: string | null; date: string | null;
    /** The trailer's plate (backend extra; nrRemorca1 in the XML). */
    trailerPlate?: string | null;
  };
  route: { borderCrossing: number | null; endAddress: string };
  documents: ShipmentDocument[];
  checks: FieldCheck[];
  declarationNeeded: { required: boolean; reason: string } | null;
  driverId: string | null;
  uit: string | null; uitStartDate: string | null; uitValidityDays: number | null;
  confirmation: "full" | "partial" | "rejected" | null;
  truckChange: { plate: string } | null;
  audit: AuditEntry[];
  /** Backend extra: the last ANAF upload (the app may ignore it). */
  anaf?: { index: number; ownerId: string; uit: string | null; state: string } | null;
  /** Backend extra: which document or person last set each field (sources.ts). */
  fieldSources?: Partial<Record<FieldKey, FieldSource>>;
  /** Backend extra: the driver started it by sending the papers (POST /drivers/:driverId/shipments). */
  fromDriver?: boolean;
  /** Backend extra: the buyer's transport e-mail as pasted (POST /shipments/:id/request); Read documents reads it. */
  transportRequest?: TransportRequest | null;
  /** Backend extra: a confirmation / vehicle change sent to ANAF and not answered yet. */
  anafPending?: AnafPending | null;
  /** Backend extra: the automatic reading of the driver's papers (autoRead.ts); null or missing: never ran. */
  autoRead?: AutoRead | null;
}

/** "reading" while it runs; "failed" keeps the shipment a draft and says why (`message`). */
export interface AutoRead { state: "reading" | "done" | "failed"; at: string; message: string | null }

/** The transport e-mail: carrier, truck and trailer plates, loading date, border crossing. */
export interface TransportRequest { text: string; source: DocumentSource; addedBy: string; addedAt: string }

/** One follow-up message waiting for ANAF's verdict, with the values that were sent. */
export interface AnafPending {
  kind: "confirmare" | "modifVehicul";
  index: number;
  ownerId: string;
  sent: { confirmation: "full" | "partial" | "rejected"; note: string | null } | { plate: string; note: string | null };
}
