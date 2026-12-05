/**
 * modules/shipments/sources.ts
 *
 * What: where each document and each field of a shipment came from, so the operator's dashboard
 *       can show it ("Invoice · from the driver at loading · Kovács István · 14:32",
 *       "Truck plate · read from the CMR").
 *         documents[].source   who handed the paper in (see DOCUMENT_SOURCES)
 *         fieldSources[key]    which document / person last set that field
 * Why:  papers reach the office in several ways (the buyer sends them, the supplier e-mails them,
 *       the driver photographs them at loading or on the road), and a wrong value must be
 *       traceable to the paper or person it came from. Backend extras: the app may ignore them.
 */
import type { DocumentKind, Shipment, ShipmentDocument } from "./shipments.types";

/**
 * Who handed the paper in:
 *   buyer           the buyer company sent it to the office (e-mail, hand-over, scan)
 *   supplier        the foreign supplier sent it straight to the office
 *   carrier         the carrier / forwarder sent it
 *   office          uploaded at the office, origin not given
 *   driver_loading  the driver photographed it at loading ("Send papers")
 *   driver_road     the driver photographed it during the trip (evidence, not declared)
 */
export const DOCUMENT_SOURCES = ["buyer", "supplier", "carrier", "office", "driver_loading", "driver_road"] as const;
export type DocumentSource = (typeof DOCUMENT_SOURCES)[number];
/** What the operator can pick when uploading. */
export const OFFICE_SOURCES = ["buyer", "supplier", "carrier", "office"] as const;

/** Documents stored before `source` existed: worked out from the old flags. */
export function documentSource(d: ShipmentDocument): DocumentSource {
  if (d.source) return d.source;
  if (!d.byDriver) return "office";
  return d.fromRoad === false ? "driver_loading" : "driver_road"; // older rows: every driver photo was a road photo
}

/** The fields the dashboard shows a source for (PATCH replaces these parts). */
export const FIELD_KEYS = [
  "partner", "goods", "transport.plate", "transport.trailerPlate", "transport.carrier", "transport.date", "route.endAddress",
  "route.borderCrossing", "driverId",
] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];

export interface FieldSource {
  /** A document kind = read from that paper; request = read from the transport e-mail;
   *  driver / operator = typed or picked by a person. */
  from: DocumentKind | "request" | "driver" | "operator";
  /** The document read, when `from` is a document kind ("request" for the e-mail). */
  documentId: string | null;
  /** Operator e-mail or "Driver <name>". */
  by: string;
  at: string;
}

export function setSource(s: Shipment, key: FieldKey, source: Omit<FieldSource, "at"> & { at?: string }): void {
  s.fieldSources = { ...(s.fieldSources ?? {}), [key]: { ...source, at: source.at ?? new Date().toISOString() } };
}

const VALUE: Record<FieldKey, (s: Shipment) => unknown> = {
  partner: (s) => s.partner,
  goods: (s) => s.goods,
  "transport.plate": (s) => s.transport.plate,
  "transport.trailerPlate": (s) => s.transport.trailerPlate ?? null,
  "transport.carrier": (s) => [s.transport.carrierName, s.transport.carrierCountry, s.transport.carrierCode ?? null],
  "transport.date": (s) => s.transport.date,
  "route.endAddress": (s) => s.route.endAddress,
  "route.borderCrossing": (s) => s.route.borderCrossing,
  driverId: (s) => s.driverId,
};

/** After an edit: every field whose value changed was set by this operator. */
export function markEdited(before: Shipment, after: Shipment, by: string): void {
  const at = new Date().toISOString();
  for (const key of FIELD_KEYS) {
    if (JSON.stringify(VALUE[key](before)) !== JSON.stringify(VALUE[key](after))) setSource(after, key, { from: "operator", documentId: null, by, at });
  }
}
