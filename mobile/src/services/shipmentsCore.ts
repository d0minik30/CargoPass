/**
 * services/shipmentsCore.ts
 *
 * What: the pure rules behind the shipments service: local field checks and the driver's view of a shipment.
 * Why:  no storage or network here, so node --test can run it.
 */
import type { DriverTrip, FieldCheck, Shipment } from "../types";

// shortcut: only the four Hungarian crossings the demo uses; codPtf list is in the ANAF schema.
export const BORDER_CROSSINGS: Record<number, string> = { 1: "Petea", 2: "Borș", 3: "Vărșand", 4: "Nădlac" };

/** Same plate rule as the real checks: digits and capitals, no spaces. */
const PLATE = /^[0-9A-Z]{2,20}$/;
const NC_CODE = /^(\d{4}|\d{6}|\d{8})$/;

export const normaliseNc = (code: string): string => code.replace(/\s+/g, "");

/** Re-runs the small checks that need no backend. */
export function applyLocalChecks(s: Shipment): FieldCheck[] {
  const checks: FieldCheck[] = [];
  const plate = s.transport.plate;
  if (plate) {
    if (/\s/.test(plate)) checks.push({ field: "transport.plate", level: "error", message: "No spaces allowed" });
    else if (!PLATE.test(plate)) checks.push({ field: "transport.plate", level: "error", message: "Use capitals and digits only" });
    else checks.push({ field: "transport.plate", level: "ok", message: "Plate format is valid" });
  }
  s.goods.forEach((g, i) => {
    if (g.ncCode === null || g.ncCode === "") checks.push({ field: `goods.${i}.ncCode`, level: "error", message: "NC code is missing" });
    else if (!NC_CODE.test(normaliseNc(g.ncCode))) checks.push({ field: `goods.${i}.ncCode`, level: "error", message: "NC code must have 4, 6 or 8 digits" });
    if (g.netKg !== null && g.grossKg !== null && g.grossKg < g.netKg) {
      checks.push({ field: `goods.${i}.grossKg`, level: "error", message: "Gross weight is below net weight" });
    }
  });
  return checks;
}

/** What the driver may see: no prices, no supplier. */
export function toDriverTrip(s: Shipment): DriverTrip {
  return {
    id: s.id,
    status: s.status,
    routeFrom: (s.route.borderCrossing !== null && BORDER_CROSSINGS[s.route.borderCrossing]) || "Border crossing",
    // shortcut: end town = last part of "Street, Town"; the delivery company is not modelled yet.
    routeTo: s.route.endAddress.split(",").pop()!.trim(),
    clientName: "BuildCo SRL",
    plate: s.transport.plate ?? "",
    uit: s.uit,
    uitStartDate: s.uitStartDate,
    uitValidityDays: s.uitValidityDays,
  };
}

/** Throws `message` unless the shipment is in one of the allowed statuses. */
export function mustBeIn(s: Shipment, allowed: Shipment["status"][], message: string): void {
  if (!allowed.includes(s.status)) throw new Error(message);
}
