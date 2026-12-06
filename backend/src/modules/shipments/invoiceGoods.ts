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
 *         3. Weight: a document gross total fills a single goods row; with several rows,
 *            what is missing is shared out by net weight (a warning to check). No net weight
 *            on a row: the operator enters the gross weights.
 *         4. Completeness: the lines must add up to the invoice total.
 *         5. Name: the NC code's Romanian name + the sizes printed on the lines (ncNames.ts),
 *            as the accountant writes it (stage 4.6); an unknown code keeps the invoice's text.
 *            Not the model: the small local model wrote wrong Romanian ("Rulote de roluri" for bearings).
 *       Phase 1: one invoice per shipment (several photos = pages of it); extraction.ts picks it.
 * Why:  the model only reads; every change to a number is plain code with tests, and every
 *       assumption is a warning the operator sees on Review.
 */
import type { DocumentReading } from "./extraction";
import { goodsName } from "./ncNames";
import type { FieldCheck, GoodsLine } from "./shipments.types";

type ReadLine = DocumentReading["goods"][number];

/** Value lines in lei after BNR conversion (extract.ts); the row keeps lei only. No currency read: not lei. */
const inLei = (currency: string | null): boolean => currency !== null && ["RON", "LEI"].includes(currency.toUpperCase());
/** "A -> 9405 11 40 90", "A: 94051140", "A = 9405.11.40" → key and code. */
const LEGEND_ENTRY = /^([A-Z0-9]{1,3})\s*(?:->|→|=>|=|:)\s*([\d\s.]{4,})$/i;
const digits = (code: string): string => code.replace(/[\s.\-/]/g, "");
const sum = (values: Array<number | null>): number | null =>
  values.some((v) => v === null) ? null : Math.round(values.reduce<number>((a, v) => a + (v as number), 0) * 1000) / 1000;
/** More than 1 unit and 0.5% apart: a missed or misread line, not rounding. */
const valuesDiffer = (a: number, b: number): boolean => Math.abs(a - b) > Math.max(1, b * 0.005);

export interface InvoiceGoods {
  goods: GoodsLine[];
  warnings: FieldCheck[];
}

/** `pages`: the readings of ONE invoice (its photos / pages), in order. `cmrGrossKg`: the CMR's
 *  gross total (box 11), used when the invoice prints none. */
export function invoiceGoods(pages: DocumentReading[], cmrGrossKg: number | null = null): InvoiceGoods {
  const warnings: FieldCheck[] = [];
  const note = (message: string, level: FieldCheck["level"] = "warning") => warnings.push({ field: "goods", level, message });

  const legend = new Map<string, string>();
  for (const p of pages) for (const l of p.ncLegend ?? []) if (l.key && l.code) legend.set(l.key.trim().toUpperCase(), digits(l.code));

  // 1. NC codes.
  const unknownKeys = new Set<string>();
  const copied = new Set<string>();
  let fromLegend = 0;
  let cut = 0;
  const totalKg = pages.map((p) => p.totalGrossKg).find((v) => v !== null && v > 0) ?? (cmrGrossKg !== null && cmrGrossKg > 0 ? cmrGrossKg : null);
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
    if (code === "9999") {
      note("A goods line has the placeholder NC code 9999: enter the code from the document");
      code = null;
    }
    if (totalKg !== null && line.netKg !== null && line.netKg > totalKg + 0.01) {
      note("A line net weight exceeds the document gross total (" + totalKg + " kg): verify the line weight");
      return { ...line, ncCode: code, netKg: null };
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
  const unnamed = new Set<string>();
  let named = 0;
  const goods: GoodsLine[] = [...groups.values()].map((group) => {
    const [head] = group as [ReadLine, ...ReadLine[]];
    const name = goodsName(head.ncCode, group.map((l) => l.description ?? ""));
    if (name) named++;
    else if (head.ncCode) unnamed.add(head.ncCode);
    return {
      description: name ?? head.description ?? "",
      ncCode: head.ncCode,
      quantity: sum(group.map((l) => l.quantity)),
      unit: head.unit,
      netKg: sum(group.map((l) => l.netKg)),
      grossKg: sum(group.map((l) => l.grossKg)),
      valueLei: inLei(head.currency) ? sum(group.map((l) => l.value)) : null,
    };
  });
  if (named > 0) note("Goods names in Romanian from the NC code and the sizes on the invoice: check them", "ok");
  if (unnamed.size > 0) note(`No Romanian name known for NC ${[...unnamed].join(", ")}: the invoice's text is used, write the goods name in Romanian`);
  if (goods.length < lines.length) note(`${lines.length} invoice lines grouped into ${goods.length} row${goods.length > 1 ? "s" : ""} by NC code`, "ok");
  if (lines.some((l) => l.currency === null && l.value !== null)) note("No currency read for some lines: check the invoice's currency and enter the lei value");
  else if (lines.some((l) => !inLei(l.currency) && l.value !== null)) note("Some values are not in lei: enter the lei value (BNR rate)");

  // 3. Weights. Several rows and only a gross total: what is left of the total after the rows
  // that have a gross weight is shared out by net weight (team rule, WORKFLOW.md 3.4), to the cent,
  // the last row taking the rounding so the rows add up to the total exactly.
  // shortcut: an estimate (packaging may differ per row); the warning sends the operator to the CMR.
  if (totalKg !== null) {
    if (goods.length === 1 && goods[0]!.grossKg === null) goods[0]!.grossKg = totalKg;
    const missing = goods.filter((g) => g.grossKg === null);
    if (goods.length > 1 && missing.length > 0) {
      const left = Math.round((totalKg - goods.reduce((a, g) => a + (g.grossKg ?? 0), 0)) * 100) / 100;
      const net = missing.reduce((a, g) => a + (g.netKg ?? 0), 0);
      // Every row needs its net weight, and gross can never be less than net.
      if (missing.every((g) => g.netKg !== null && g.netKg > 0) && left >= net - 0.01) {
        let given = 0;
        missing.forEach((g, i) => {
          g.grossKg = i === missing.length - 1 ? Math.round((left - given) * 100) / 100 : Math.round((left * g.netKg!) / net * 100) / 100;
          given += g.grossKg;
        });
        note(`The document gives only a total gross weight (${totalKg} kg): shared across the rows by net weight: check it against the CMR`);
      } else {
        note(`The document gives only a total gross weight (${totalKg} kg) and no net weight for every row: enter each row's gross weight from the CMR`);
      }
    }
  }

  return { goods, warnings };
}
