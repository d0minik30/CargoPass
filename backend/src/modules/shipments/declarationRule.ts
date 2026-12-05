/**
 * modules/shipments/declarationRule.ts
 *
 * What: "Is a declaration needed?" (PROJECT.md §2.1 MUST 4), with the reason the operator sees.
 *         international transport (op 10): needed when the load is over 500 kg gross OR over
 *         10,000 lei excl. VAT (OPANAF 1337/2024 art. 1(4)); all goods are in scope.
 *       Goods on the high-fiscal-risk list (OPANAF 802/2022) are named in the reason: for domestic
 *       transport they alone bring the load into scope (not built: op 10 only).
 * Why:  deterministic code, so the answer is the same every time and can be explained.
 */
import type { Shipment } from "./shipments.types";

export const GROSS_LIMIT_KG = 500;
export const VALUE_LIMIT_LEI = 10_000;

/** 4-digit CN headings, inclusive (docs/etransport/reference-data/high-risk-nc.json). */
const HIGH_RISK: ReadonlyArray<[from: string, to: string, name: string]> = [
  ["0701", "0714", "vegetables"], ["0801", "0814", "fruit and nuts"], ["2201", "2208", "beverages"],
  ["2505", "2505", "natural sands"], ["2517", "2517", "gravel, crushed stone"], ["6101", "6117", "knitted clothing"],
  ["6201", "6212", "clothing"], ["6214", "6217", "clothing accessories"], ["6401", "6405", "footwear"],
  ["7213", "7214", "steel bars and rods"],
];

/** The high-risk group of an NC code, or null. */
export function highRiskGroup(ncCode: string | null): string | null {
  if (!ncCode || ncCode.length < 4) return null;
  const heading = ncCode.slice(0, 4);
  return HIGH_RISK.find(([from, to]) => heading >= from && heading <= to)?.[2] ?? null;
}

const n = (value: number): string => Math.round(value).toLocaleString("en-US");

/**
 * null while the goods are not known well enough to tell (no lines, or a weight / value
 * missing and the known part is still under both limits).
 */
export function declarationNeeded(s: Shipment): { required: boolean; reason: string } | null {
  if (s.goods.length === 0) return null;
  const gross = s.goods.reduce((sum, g) => sum + (g.grossKg ?? 0), 0);
  const value = s.goods.reduce((sum, g) => sum + (g.valueLei ?? 0), 0);
  const over: string[] = [];
  if (gross > GROSS_LIMIT_KG) over.push(`${n(gross)} kg > ${n(GROSS_LIMIT_KG)} kg`);
  if (value > VALUE_LIMIT_LEI) over.push(`${n(value)} lei > ${n(VALUE_LIMIT_LEI)} lei`);
  const risky = [...new Set(s.goods.map((g) => highRiskGroup(g.ncCode)).filter((g) => g !== null))];
  const riskNote = risky.length > 0 ? ` · high-risk goods (${risky.join(", ")})` : "";

  if (over.length > 0) {
    return { required: true, reason: `${over.join(" and ")} · intra-EU acquisition · 15-day UIT${riskNote}` };
  }
  const allKnown = s.goods.every((g) => g.grossKg !== null && g.valueLei !== null);
  if (!allKnown) return null;
  // shortcut: the vehicle is assumed to be ≥ 2.5 t (below that no declaration is needed).
  return { required: false, reason: `${n(gross)} kg, ${n(value)} lei: below both thresholds${riskNote}` };
}

/**
 * "No UIT needed": the trip runs without a declaration. Approve puts it on the driver's phone
 * (status `ready`), the driver taps Delivered, the operator closes it; nothing goes to ANAF.
 * Unknown (null) is NOT "no UIT": it still needs the goods worked out.
 */
export const noUitNeeded = (s: Pick<Shipment, "declarationNeeded">): boolean => s.declarationNeeded?.required === false;
