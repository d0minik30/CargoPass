/**
 * modules/shipments/shipments.checks.ts
 *
 * What: the field checks re-run after every edit (plate, NC code, gross vs net weight).
 *       Same rules and messages as mobile/src/services/shipmentsCore.ts.
 * Why:  the operator fixes a red field, the check turns green, approve unlocks.
 *       The full declaration checks come with the XML step.
 */
import type { FieldCheck, Shipment } from "./shipments.types";

/** nrVehicul in the ANAF XSD: digits and capitals, no spaces. */
const PLATE = /^[0-9A-Z]{2,20}$/;
const NC_CODE = /^(\d{4}|\d{6}|\d{8})$/;

/** Fields these checks own; their old results are replaced on every run. */
const OWNED_FIELD = /^(transport\.plate|goods\.\d+\.(ncCode|grossKg))$/;

export const normaliseNc = (code: string): string => code.replace(/\s+/g, "");

export function fieldChecks(s: Shipment): FieldCheck[] {
  const checks: FieldCheck[] = [];
  const plate = s.transport.plate;
  if (plate) {
    if (/\s/.test(plate)) checks.push({ field: "transport.plate", level: "error", message: "No spaces allowed" });
    else if (!PLATE.test(plate)) checks.push({ field: "transport.plate", level: "error", message: "Use capitals and digits only" });
    else checks.push({ field: "transport.plate", level: "ok", message: "Plate format is valid" });
  }
  s.goods.forEach((g, i) => {
    if (g.ncCode === null || g.ncCode === "") checks.push({ field: `goods.${i}.ncCode`, level: "error", message: "NC code is missing" });
    else if (!NC_CODE.test(g.ncCode)) checks.push({ field: `goods.${i}.ncCode`, level: "error", message: "NC code must have 4, 6 or 8 digits" });
    if (g.netKg !== null && g.grossKg !== null && g.grossKg < g.netKg) {
      checks.push({ field: `goods.${i}.grossKg`, level: "error", message: "Gross weight is below net weight" });
    }
  });
  return checks;
}

/** Keeps the checks other code owns (e.g. the CMR weight warning) and refreshes ours. */
export function recheck(s: Shipment): FieldCheck[] {
  return [...s.checks.filter((c) => !OWNED_FIELD.test(c.field)), ...fieldChecks(s)];
}
