/**
 * modules/shipments/invoiceGoods.ts
 *
 * What: the invoice's lines as the model read them → the goods rows ANAF wants, the way the
 *       accountant does it (docs/etransport/WORKFLOW.md, stage 3-4):
 *         1. NC code: a key printed on the line ("A") is looked up in the invoice's footer
 *            legend ("A -> 94 05 42 39 90"); dots and spaces go; 10 digits are cut to 8.
 *            A legend entry copied onto the line ("A -> 9405114090") is kept only when the
 *            legend says the same; otherwise the operator enters the code.
 *         1b. Quantity × unit price must give the line value (a misread number, e.g. 1 for 40).
 *            A line without a currency is not taken as lei: its value stays empty.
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

/** Value lines in lei after BNR conversion (extract.ts); the row keeps lei only. No currency read: not lei. */
const inLei = (currency: string | null): boolean => currency !== null && ["RON", "LEI"].includes(currency.toUpperCase());
/** "A -> 9405 11 40 90", "A: 94051140", "A = 9405.11.40" → key and code. */
const LEGEND_ENTRY = /^([A-Z0-9]{1,3})\s*(?:->|→|=>|=|:)\s*([\d\s.]{4,})$/i;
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
  const copied = new Set<string>();
  let fromLegend = 0;
  let cut = 0;
  const lines = pages.flatMap((p) => p.goods).map((line): ReadLine => {
    const raw = line.ncCode?.trim() ?? "";
    let code: string | null = raw === "" ? null : digits(raw);
    const entry = LEGEND_ENTRY.exec(raw);
    const key = legend.get(raw.toUpperCase());
    if (entry) {
      // The model copied the legend line: trust it only when the legend agrees.
      const listed = legend.get(entry[1]!.toUpperCase());
      if (listed && listed === digits(entry[2]!)) {
        code = listed;
        fromLegend++;
      } else {
        copied.add(raw);
        code = null;
      }
    } else if (key) {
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
  if (copied.size > 0) note(`NC code "${[...copied].join('", "')}" does not match the invoice's legend: enter the NC code`);

  // 1b. Quantity × unit price = line value (1% or 1 unit of rounding).
  // shortcut: a discount column is not read, so a discounted line is flagged too (the operator checks it).
  const offPrice = lines.filter((l) => {
    const price = l.unitPrice ?? null;
    if (l.quantity === null || price === null || l.value === null) return false;
    return Math.abs(l.quantity * price - l.value) > Math.max(1, l.value * 0.01);
  });
  if (offPrice.length > 0) {
    note(`Quantity × unit price is not the line value on ${offPrice.map((l) => `"${l.description ?? l.ncCode ?? "?"}"`).join(", ")}: check the quantity, the price or a discount`);
  }
  if (cut > 0) note("10-digit NC codes cut to 8 digits (ANAF takes 4, 6 or 8)", "ok");

  // 4. Completeness, on the lines as printed (before grouping).
  const total = pages.map((p) => p.totalValue ?? null).find((v) => v !== null) ?? null;
  const linesValue = sum(lines.map((l) => l.value));
  if (total !== null && linesValue !== null && valuesDiffer(linesValue, total)) {
    note(`Lines add up to ${linesValue}, the invoice total says ${total}: a line may be missing or misread`);
  }

  // 1c. No unit printed but whole-number quantities: count pieces (H87), so the line is not blocked.
  // shortcut: a guess the operator confirms (the note); a line counted in kg or m with no unit is wrong here.
  const pieces = lines.filter((l) => (l.unit ?? "").trim() === "" && l.quantity !== null && Number.isInteger(l.quantity));
  for (const l of pieces) l.unit = "H87";
  if (pieces.length > 0) note(`No unit on the invoice: ${pieces.length} line${pieces.length > 1 ? "s" : ""} set to pieces (H87): check it`);

  // 2. Group by NC code + unit + currency; a line without a code stays on its own.
  const groups = new Map<string, ReadLine[]>();
  lines.forEach((l, i) => {
    const key = l.ncCode ? `${l.ncCode}|${(l.unit ?? "").trim().toUpperCase()}|${(l.currency ?? "").toUpperCase()}` : `line-${i}`;
    groups.set(key, [...(groups.get(key) ?? []), l]);
  });
  const groupList = [...groups.values()];
  const goods: GoodsLine[] = groupList.map((group) => {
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
  if (lines.some((l) => romanianName(l.nameRo))) note("Goods names in Romanian made from the invoice's text: check them", "ok");
  if (goods.length < lines.length) note(`${lines.length} invoice lines grouped into ${goods.length} row${goods.length > 1 ? "s" : ""} by NC code`, "ok");
  if (lines.some((l) => l.currency === null && l.value !== null)) note("No currency read for some lines: check the invoice's currency and enter the lei value");
  else if (lines.some((l) => !inLei(l.currency) && l.value !== null)) note("Some values are not in lei: enter the lei value (BNR rate)");

  // 3. Weights.
  const totalKg = pages.map((p) => p.totalGrossKg).find((v) => v !== null) ?? null;
  if (goods.every((g) => g.grossKg === null) && totalKg !== null) {
    const net = sum(goods.map((g) => g.netKg));
    if (goods.length === 1) goods[0]!.grossKg = totalKg;
    else if (net !== null && net > 0 && totalKg >= net && goods.every((g) => (g.netKg ?? 0) > 0)) {
      const packingGrams = Math.round((totalKg - net) * 1000);
      let netSoFar = 0;
      let assignedGrams = 0;
      for (const g of goods) {
        netSoFar += g.netKg!;
        const nextGrams = Math.round(packingGrams * netSoFar / net);
        g.grossKg = Math.round(g.netKg! * 1000 + nextGrams - assignedGrams) / 1000;
        assignedGrams = nextGrams;
      }
      note("Gross weight allocated in proportion to each row's net weight: check it");
    }
    else {
      // Only a total: split it by each row's value (same currency), so no row is blocked; the operator checks it.
      const values = groupList.map((group) => sum(group.map((l) => l.value)));
      const currencies = new Set(groupList.flatMap((group) => group.map((l) => (l.currency ?? "").toUpperCase())));
      const allValue = sum(values);
      if (currencies.size === 1 && allValue !== null && allValue > 0 && values.every((v) => v !== null && v > 0)) {
        const totalGrams = Math.round(totalKg * 1000);
        let valueSoFar = 0;
        let assignedGrams = 0;
        goods.forEach((g, i) => {
          valueSoFar += values[i]!;
          const nextGrams = Math.round(totalGrams * valueSoFar / allValue);
          g.grossKg = (nextGrams - assignedGrams) / 1000;
          assignedGrams = nextGrams;
        });
        note(`The invoice gives only a total weight (${totalKg} kg): split across the rows by value: check each row's weight`);
      } else note(`The invoice gives only a total weight (${totalKg} kg): enter each row's weight`);
    }
  }
  const assumed = goods.filter((g) => g.netKg === null && g.grossKg !== null);
  for (const g of assumed) g.netKg = g.grossKg;
  if (assumed.length > 0) note("No net weight on the invoice: net weight set equal to gross (check it)");

  return { goods, warnings };
}
