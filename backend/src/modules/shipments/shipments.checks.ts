/**
 * modules/shipments/shipments.checks.ts
 *
 * What: the field checks behind the Review screen's colours, re-run after every edit and
 *       before approve: everything the op-10 declaration needs, in plain English, on the
 *       field it belongs to. Plate / NC / weight messages match mobile/src/services/shipmentsCore.ts.
 * Why:  the operator sees exactly which field is red. ANAF's own XSD and Schematron run on
 *       the XML afterwards (GET /shipments/:id/xml) as the final word.
 */
import { isValidCui } from "../companies/cui";
import { EU_PARTNER_COUNTRIES, splitAddress, unitCode } from "./declaration";
import type { FieldCheck, Shipment } from "./shipments.types";

/** nrVehicul in the ANAF XSD: digits and capitals, no spaces. */
const PLATE = /^[0-9A-Z]{2,20}$/;
const NC_CODE = /^(\d{4}|\d{6}|\d{8})$/;

/** Fields these checks own; their old results are replaced on every run. Others (e.g. the
 *  "goods" CMR weight warning from document reading) are kept. ANAF's refusal
 *  messages (field "anaf") are cleared too: the next edit or approve starts fresh. */
const OWNED_FIELD = /^(partner\.\w+|transport\.\w+|route\.\w+|documents|goods\.\d+\.\w+|anaf)$/;

export const normaliseNc = (code: string): string => code.replace(/\s+/g, "");

const blank = (v: string | null | undefined): boolean => v === null || v === undefined || v.trim() === "";

export function fieldChecks(s: Shipment): FieldCheck[] {
  const checks: FieldCheck[] = [];
  const error = (field: string, message: string) => checks.push({ field, level: "error", message });

  // Partner: the EU supplier.
  if (blank(s.partner.name)) error("partner.name", "Supplier name is missing");
  if (blank(s.partner.country)) error("partner.country", "Supplier country is missing");
  else if (!EU_PARTNER_COUNTRIES.has(s.partner.country!)) error("partner.country", "Intra-EU acquisition needs a supplier from another EU country");

  // Goods lines.
  if (s.goods.length === 0) error("goods.0.description", "Add at least one goods line");
  s.goods.forEach((g, i) => {
    const f = (name: string) => `goods.${i}.${name}`;
    if (blank(g.description)) error(f("description"), "Description is missing");
    if (g.ncCode === null || g.ncCode === "") error(f("ncCode"), "NC code is missing");
    else if (!NC_CODE.test(g.ncCode)) error(f("ncCode"), "NC code must have 4, 6 or 8 digits");
    if (g.quantity === null || g.quantity <= 0) error(f("quantity"), "Quantity must be above 0");
    if (blank(g.unit)) error(f("unit"), "Unit is missing");
    else if (!unitCode(g.unit)) error(f("unit"), "Unknown unit: use a code such as KGM or H87");
    if (g.netKg === null || g.netKg <= 0) error(f("netKg"), "Net weight must be above 0");
    if (g.grossKg === null || g.grossKg <= 0) error(f("grossKg"), "Gross weight must be above 0");
    else if (g.netKg !== null && g.grossKg < g.netKg) error(f("grossKg"), "Gross weight is below net weight");
    if (g.valueLei === null) error(f("valueLei"), "Value in lei is missing");
  });

  // Transport.
  const plate = s.transport.plate;
  if (blank(plate)) error("transport.plate", "Truck plate is missing");
  else if (/\s/.test(plate!)) error("transport.plate", "No spaces allowed");
  else if (!PLATE.test(plate!)) error("transport.plate", "Use capitals and digits only");
  else checks.push({ field: "transport.plate", level: "ok", message: "Plate format is valid" });
  if (blank(s.transport.carrierName)) error("transport.carrierName", "Carrier name is missing");
  if (blank(s.transport.carrierCountry)) error("transport.carrierCountry", "Carrier country is missing");
  else if (s.transport.carrierCountry === "RO") {
    if (blank(s.transport.carrierCode)) error("transport.carrierCode", "Carrier CUI is missing (needed for a Romanian carrier)");
    else if (!isValidCui(s.transport.carrierCode!)) error("transport.carrierCode", "Carrier CUI is not valid (check digit)");
  }
  if (blank(s.transport.date)) error("transport.date", "Transport date is missing");

  // Route: border crossing in, our address out.
  if (s.route.borderCrossing === null) error("route.borderCrossing", "Pick the border crossing");
  const end = splitAddress(s.route.endAddress);
  if (blank(end.street) || blank(end.town)) error("route.endAddress", "Write the delivery address as \"Street, Town\"");
  else if (!end.county) error("route.endAddress", `Town not recognised: ${end.town} (only county seats for now)`);

  if (s.documents.length === 0) error("documents", "Add the invoice or the CMR");
  return checks;
}

/** Keeps the checks other code owns and refreshes ours. */
export function recheck(s: Shipment): FieldCheck[] {
  return [...s.checks.filter((c) => !OWNED_FIELD.test(c.field)), ...fieldChecks(s)];
}
