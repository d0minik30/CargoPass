/**
 * modules/shipments/invoiceGoods.ts
 *
 * What: the invoice's lines as the model read them → the goods rows ANAF wants, the way the
 *       accountant does it (docs/etransport/WORKFLOW.md, stage 3-4):
 *         1. NC code: a key printed on the line ("A") is looked up in the invoice's footer
 *            legend ("A -> 94 05 42 39 90"); dots and spaces go; 10 digits are cut to 8.
 *         2. Lines with the same NC code, unit and currency become one row (sums).
 *         3. Weight: only a total on the invoice ("Poids total : 640,00 Kg") → one row takes it;
 *            no net weight → net = gross, flagged.
 *         4. Completeness: the lines must add up to the invoice total.
 *         5. Name: the generic Romanian name the model wrote (capitals, no diacritics), as the
 *            accountant writes it (stage 4.6); without one, the invoice's own text.
 *       Phase 1: one invoice per shipment (several photos = pages of it); extraction.ts picks it.
 * Why:  the model only reads; every change to a number is plain code with tests, and every
 *       assumption is a warning the operator sees on Review.
 */
import type { DocumentReading } from "./extraction";
import type { FieldCheck, GoodsLine } from "./shipments.types";

type ReadLine = DocumentReading["goods"][number];

/** Value lines in lei after BNR conversion (extract.ts); the row keeps lei only. */
const inLei = (currency: string | null): boolean => currency === null || ["RON", "LEI"].includes(currency.toUpperCase());
const digits = (code: string): string => code.replace(/[\s.\-/]/g, "");
/** "Plăci ceramice" → "PLACI CERAMICE" (ANAF's denumireMarfa as accountants write it). */
const romanianName = (name: string | null | undefined): string | null => {
  const plain = (name ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
  return plain === "" ? null : plain;
};
const sum = (values: Array<number | null>): number | null =>
  values.some((v) => v === null) ? null : Math.round(values.reduce<number>((a, v) => a + (v as number), 0) * 1000) / 1000;
/** More than 1 unit and 0.5% apart: a missed or misread line, not rounding. */
const valuesDiffer = (a: number, b: number): boolean => Math.abs(a - b) > Math.max(1, b * 0.005);

export interface InvoiceGoods {
  goods: GoodsLine[];
  warnings: FieldCheck[];
}

/** `pages`: the readings of ONE invoice (its photos / pages), in order. */
export function invoiceGoods(pages: DocumentReading[]): InvoiceGoods {
  const warnings: FieldCheck[] = [];
  const note = (message: string, level: FieldCheck["level"] = "warning") => warnings.push({ field: "goods", level, message });

  const legend = new Map<string, string>();
  for (const p of pages) for (const l of p.ncLegend ?? []) if (l.key && l.code) legend.set(l.key.trim().toUpperCase(), digits(l.code));

  // 1. NC codes.
  const unknownKeys = new Set<string>();
  let fromLegend = 0;
  let cut = 0;
  const lines = pages.flatMap((p) => p.goods).map((line): ReadLine => {
    const raw = line.ncCode?.trim() ?? "";
    let code: string | null = raw === "" ? null : digits(raw);
    const key = legend.get(raw.toUpperCase());
    if (key) {
      code = key;
      fromLegend++;
    } else if (code !== null && !/^\d+$/.test(code)) {
      unknownKeys.add(raw); // a key with no legend entry: never guess the code from the description
      code = null;
    }
    if (code !== null && code.length === 10) {
      code = code.slice(0, 8);
      cut++;
    }
    return { ...line, ncCode: code };
  });
  if (fromLegend > 0) note(`NC codes of ${fromLegend} line${fromLegend > 1 ? "s" : ""} taken from the invoice's legend`, "ok");
  if (unknownKeys.size > 0) note(`NC key ${[...unknownKeys].join(", ")} is not in the invoice's legend: enter the NC code`);
  if (cut > 0) note("10-digit NC codes cut to 8 digits (ANAF takes 4, 6 or 8)", "ok");

  // 4. Completeness, on the lines as printed (before grouping).
  const total = pages.map((p) => p.totalValue ?? null).find((v) => v !== null) ?? null;
  const linesValue = sum(lines.map((l) => l.value));
  if (total !== null && linesValue !== null && valuesDiffer(linesValue, total)) {
    note(`Lines add up to ${linesValue}, the invoice total says ${total}: a line may be missing or misread`);
  }

  // 2. Group by NC code + unit + currency; a line without a code stays on its own.
  const groups = new Map<string, ReadLine[]>();
  lines.forEach((l, i) => {
    const key = l.ncCode ? `${l.ncCode}|${(l.unit ?? "").trim().toUpperCase()}|${(l.currency ?? "").toUpperCase()}` : `line-${i}`;
    groups.set(key, [...(groups.get(key) ?? []), l]);
  });
  const goods: GoodsLine[] = [...groups.values()].map((group) => {
    const [head] = group as [ReadLine, ...ReadLine[]];
    return {
      description: romanianName(head.nameRo) ?? head.description ?? "",
      ncCode: head.ncCode,
      quantity: sum(group.map((l) => l.quantity)),
      unit: head.unit,
      netKg: sum(group.map((l) => l.netKg)),
      grossKg: sum(group.map((l) => l.grossKg)),
      valueLei: inLei(head.currency) ? sum(group.map((l) => l.value)) : null,
    };
  });
  if (lines.some((l) => romanianName(l.nameRo))) note("Goods names in Romanian written by the AI from the invoice's text: check them", "ok");
  if (goods.length < lines.length) note(`${lines.length} invoice lines grouped into ${goods.length} row${goods.length > 1 ? "s" : ""} by NC code`, "ok");
  if (lines.some((l) => !inLei(l.currency) && l.value !== null)) note("Some values are not in lei: enter the lei value (BNR rate)");

  // 3. Weights.
  const totalKg = pages.map((p) => p.totalGrossKg).find((v) => v !== null) ?? null;
  if (goods.every((g) => g.grossKg === null) && totalKg !== null) {
    if (goods.length === 1) goods[0]!.grossKg = totalKg;
    else note(`The invoice gives only a total weight (${totalKg} kg): enter each row's weight`);
  }
  const assumed = goods.filter((g) => g.netKg === null && g.grossKg !== null);
  for (const g of assumed) g.netKg = g.grossKg;
  if (assumed.length > 0) note("No net weight on the invoice: net weight set equal to gross (check it)");

  return { goods, warnings };
}
