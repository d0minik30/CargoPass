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
 *         3. Weight, per invoice: its gross total goes to its row when all its lines are one
 *            row; across several rows, what is missing is shared out by net weight (a warning
 *            to check). No net weight on a row: the operator enters the gross weights. A row
 *            still without a net weight gets net = gross (WORKFLOW.md 3.4, a warning).
 *         4. Completeness, per invoice: the lines must add up to its total. A line with no price
 *            and no value (a free service: "Préparation des boules") is left out when the priced
 *            lines alone make the total.
 *         5. Name: the NC code's Romanian name + the sizes printed on the lines (ncNames.ts),
 *            as the accountant writes it (stage 4.6); an unknown code keeps the invoice's text.
 *            Not the model: the small local model wrote wrong Romanian ("Rulote de roluri" for bearings).
 *       Several invoices per shipment (WORKFLOW.md §7, phase 2): pages are grouped by invoice
 *       number (a page without one belongs to the invoice before it); their lines go to the same
 *       rows, grouped by NC code, each invoice's weight and checks kept to its own lines.
 * Why:  the model only reads; every change to a number is plain code with tests, and every
 *       assumption is a warning the operator sees on Review.
 */
import type { DocumentReading } from "./extraction";
import { isCommonUnit, unitCode } from "./declaration";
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

/** "RE 2026/04817" and "RE-2026-04817" are the same invoice. */
export const sameNumber = (a: string, b: string): boolean =>
  a.replace(/[\s\-/.]/g, "").toUpperCase() === b.replace(/[\s\-/.]/g, "").toUpperCase();

/** The pages grouped by invoice number, in order; a page without a number joins the invoice before it. */
export function byInvoice(pages: DocumentReading[]): DocumentReading[][] {
  const groups: { number: string | null; pages: DocumentReading[] }[] = [];
  for (const p of pages) {
    const n = p.document.number?.trim() || null;
    const last = groups.at(-1);
    const same = n ? groups.find((g) => g.number && sameNumber(g.number, n)) : last;
    if (same) same.pages.push(p);
    else if (n && last && last.number === null) Object.assign(last, { number: n, pages: [...last.pages, p] });
    else groups.push({ number: n, pages: [p] });
  }
  return groups.map((g) => g.pages);
}

export interface InvoiceGoods {
  goods: GoodsLine[];
  warnings: FieldCheck[];
}

/** `pages`: the invoice readings (photos / pages / PDFs), in order; several invoices are grouped by
 *  number. `cmrGrossKg`: the CMR's gross total (box 11), used when no invoice prints one.
 *  `cmrLines`: the CMR's goods rows; a row's box 11 weight fills the invoice line it matches. */
export function invoiceGoods(pages: DocumentReading[], cmrGrossKg: number | null = null, cmrLines: ReadLine[] = []): InvoiceGoods {
  const warnings: FieldCheck[] = [];
  const note = (message: string, level: FieldCheck["level"] = "warning") => warnings.push({ field: "goods", level, message });
  const invoices = byInvoice(pages);
  const several = invoices.length > 1;
  const label = (i: number) => (several ? `Invoice ${invoices[i]![0]!.document.number ?? i + 1}: ` : "");

  // Each invoice's legend for its own lines; a key missing there is looked up in the others'.
  const legendOf = (group: DocumentReading[]) => {
    const legend = new Map<string, string>();
    for (const p of group) for (const l of p.ncLegend ?? []) if (l.key && l.code) legend.set(l.key.trim().toUpperCase(), digits(l.code));
    return legend;
  };
  const anyLegend = legendOf(pages);

  // 1. NC codes.
  const unknownKeys = new Set<string>();
  const copied = new Set<string>();
  let fromLegend = 0;
  let cut = 0;
  const invoiceKg = invoices.map((group) => group.map((p) => p.totalGrossKg).find((v) => v !== null && v > 0) ?? null);
  const readLines = invoices.flatMap((group, inv) => {
    const own = legendOf(group);
    const totalKg = invoiceKg[inv] ?? (cmrGrossKg !== null && cmrGrossKg > 0 ? cmrGrossKg : null);
    return group.flatMap((p) => p.goods).map((line): ReadLine & { inv: number } => {
      const raw = line.ncCode?.trim() ?? "";
      let code: string | null = raw === "" ? null : digits(raw);
      const entry = LEGEND_ENTRY.exec(raw);
      const key = own.get(raw.toUpperCase()) ?? anyLegend.get(raw.toUpperCase());
      if (entry) {
        // The model copied the legend line: trust it only when the legend agrees.
        const listed = own.get(entry[1]!.toUpperCase()) ?? anyLegend.get(entry[1]!.toUpperCase());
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
        return { ...line, ncCode: code, netKg: null, inv };
      }
      return { ...line, ncCode: code, inv };
    });
  });
  // 1d. Gross weight per line from the CMR (box 11 of each row): matched by NC code, else by the
  // same description, only when one CMR row and one invoice line share it.
  const nc8 = (code: string | null) => { const d = digits(code ?? ""); return /^\d{4,}$/.test(d) ? d.slice(0, 8) : null; };
  const text = (d: string | null) => (d ?? "").toLowerCase().replace(/\s+/g, " ").trim();
  const matchKey = (l: ReadLine): string | null => { const c = nc8(l.ncCode); return c ? `nc:${c}` : text(l.description) ? `d:${text(l.description)}` : null; };
  const cmrRows = cmrLines.filter((l) => l.grossKg !== null && l.grossKg > 0);
  let fromCmr = 0;
  for (const l of readLines) {
    const key = l.grossKg === null ? matchKey(l) : null;
    if (!key) continue;
    const found = cmrRows.filter((c) => matchKey(c) === key || (key.startsWith("d:") && `d:${text(c.description)}` === key));
    if (found.length === 1 && readLines.filter((o) => matchKey(o) === key).length === 1) {
      l.grossKg = found[0]!.grossKg;
      fromCmr++;
    }
  }
  if (fromCmr > 0) note(`Gross weight of ${fromCmr} line${fromCmr > 1 ? "s" : ""} taken from the CMR's rows: check it`, "ok");
  // A line counted in kg: its quantity is its net weight ("7 kg" read as net 7, no quantity).
  const kgLines = readLines.filter((l) => /^(kg|kgm|kgs)$/i.test((l.unit ?? "").trim()) && l.quantity === null && l.netKg !== null && l.netKg > 0);
  for (const l of kgLines) l.quantity = l.netKg;
  if (kgLines.length > 0) note(`Quantity of ${kgLines.length} line${kgLines.length > 1 ? "s" : ""} in kg set to the net weight: check it`, "ok");
  // A line with a price and a value but no quantity (a small model skips "10 m", "25 l"): the
  // quantity is value ÷ unit price, kept only when it comes out clean (2 decimals at most, exact to the cent).
  let fromPrice = 0;
  for (const l of readLines) {
    const price = l.unitPrice ?? null;
    if (l.quantity !== null || price === null || price <= 0 || l.value === null || l.value <= 0) continue;
    const quantity = Math.round((l.value / price) * 100) / 100;
    if (quantity > 0 && Math.abs(quantity * price - l.value) < 0.005) {
      l.quantity = quantity;
      fromPrice++;
    }
  }
  if (fromPrice > 0) note(`Quantity of ${fromPrice} line${fromPrice > 1 ? "s" : ""} worked out from the line value ÷ unit price: check it`, "ok");
  if (fromLegend > 0) note(`NC codes of ${fromLegend} line${fromLegend > 1 ? "s" : ""} taken from the invoice's legend`, "ok");
  if (unknownKeys.size > 0) note(`NC key ${[...unknownKeys].join(", ")} is not in the invoice's legend: enter the NC code`);
  if (copied.size > 0) note(`NC code "${[...copied].join('", "')}" does not match the invoice's legend: enter the NC code`);

  // 4. Completeness, per invoice, on the lines as printed (before grouping). A line with no price
  // and no value is a free service when the priced lines alone make the invoice's total: left out.
  const free = new Set<ReadLine>();
  invoices.forEach((group, inv) => {
    const own = readLines.filter((l) => l.inv === inv);
    const total = group.map((p) => p.totalValue ?? null).find((v) => v !== null) ?? null;
    const unpriced = own.filter((l) => l.value === null && (l.unitPrice ?? null) === null);
    const priced = sum(own.filter((l) => !unpriced.includes(l)).map((l) => l.value));
    if (total !== null && unpriced.length > 0 && unpriced.length < own.length && priced !== null && !valuesDiffer(priced, total)) {
      for (const l of unpriced) free.add(l);
      note(`${label(inv)}${unpriced.length} line${unpriced.length > 1 ? "s" : ""} without a price left out (a free service or item): check it`, "ok");
      return;
    }
    const linesValue = sum(own.map((l) => l.value));
    if (total !== null && linesValue !== null && valuesDiffer(linesValue, total)) {
      note(`${label(inv)}Lines add up to ${linesValue}, the invoice total says ${total}: a line may be missing or misread`);
    }
  });
  const lines = readLines.filter((l) => !free.has(l));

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

  // 1c. No unit printed: a quantity equal to the line's weight, or a fraction, is kilograms (KGM);
  // a whole number counts pieces (H87). So the line is not blocked.
  // shortcut: a silent guess (demo papers print no unit); a line counted in m or litres with no unit is wrong here.
  // A rare unit code on a whole quantity is most often the end of the product name ("CELESTE/FL"
  // read as unit FL): counted in pieces below, with the note to check it.
  // shortcut: a real but rare unit (FL, FC... are UN/ECE codes too) becomes pieces; the note asks to check.
  for (const l of lines) {
    const u = (l.unit ?? "").trim();
    if (u && !isCommonUnit(u) && l.quantity !== null && Number.isInteger(l.quantity)) l.unit = null;
  }
  for (const l of lines) {
    if ((l.unit ?? "").trim() !== "" || l.quantity === null) continue;
    const isWeight = [l.netKg, l.grossKg].some((kg) => kg !== null && Math.abs(kg - l.quantity!) < 0.01);
    l.unit = isWeight || !Number.isInteger(l.quantity) ? "KGM" : "H87";
  }
  // The printed unit as ANAF's code ("m" → MTR, "pièce" → H87), so Review shows what is declared.
  for (const l of lines) l.unit = unitCode(l.unit) ?? l.unit;

  // 2. Group by NC code + unit + currency, across invoices; a line without a code stays on its own.
  const groups = new Map<string, typeof lines>();
  lines.forEach((l, i) => {
    const key = l.ncCode ? `${l.ncCode}|${(l.unit ?? "").trim().toUpperCase()}|${(l.currency ?? "").toUpperCase()}` : `line-${i}`;
    groups.set(key, [...(groups.get(key) ?? []), l]);
  });
  const grouped = [...groups.values()];
  const unnamed = new Set<string>();
  let named = 0;
  const goods: GoodsLine[] = grouped.map((group) => {
    const head = group[0]!;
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
  if (several) note(`${invoices.length} invoices read into ${goods.length} row${goods.length > 1 ? "s" : ""}`, "ok");
  if (lines.some((l) => l.currency === null && l.value !== null)) note("No currency read for some lines: check the invoice's currency and enter the lei value");
  else if (lines.some((l) => !inLei(l.currency) && l.value !== null)) note("Some values are not in lei: enter the lei value (BNR rate)");

  // 3. Weights, per invoice: its gross total, less what its lines print, goes to the rows holding
  // its lines without a gross weight: all of it when that is one row; else shared out by net
  // weight (team rule, WORKFLOW.md 3.4), to the cent, the last row taking the rounding.
  // No invoice prints a total: the CMR's gross total is used, as one invoice over all lines.
  // shortcut: a shared weight is an estimate (packaging may differ per row); the warning sends the operator to the CMR.
  const rowOf = new Map<ReadLine, number>();
  grouped.forEach((group, row) => group.forEach((l) => rowOf.set(l, row)));
  const noInvoiceKg = invoiceKg.every((v) => v === null);
  const weighed = noInvoiceKg && cmrGrossKg !== null && cmrGrossKg > 0
    ? [{ totalKg: cmrGrossKg, own: lines }]
    : invoices.map((_, inv) => ({ totalKg: invoiceKg[inv] ?? null, own: lines.filter((l) => l.inv === inv) }));
  const added = new Map<number, number>();
  const missingRows = new Set<number>(lines.filter((l) => l.grossKg === null).map((l) => rowOf.get(l)!));
  const filledRows = new Set<number>();
  for (const { totalKg, own } of weighed) {
    const missing = own.filter((l) => l.grossKg === null);
    if (totalKg === null || missing.length === 0) continue;
    const left = Math.round((totalKg - own.reduce((a, l) => a + (l.grossKg ?? 0), 0)) * 100) / 100;
    const rows = [...new Set(missing.map((l) => rowOf.get(l)!))];
    const ownRows = new Set(own.map((l) => rowOf.get(l)!));
    if (left <= 0) continue;
    if (rows.length === 1) {
      added.set(rows[0]!, (added.get(rows[0]!) ?? 0) + left);
      filledRows.add(rows[0]!);
      if (ownRows.size > 1) note(`The document gives only a total gross weight (${totalKg} kg): shared across the rows by net weight: check it against the CMR`, "ok");
      continue;
    }
    const netOf = (row: number) => missing.filter((l) => rowOf.get(l) === row).reduce((a, l) => a + (l.netKg ?? 0), 0);
    const net = rows.reduce((a, row) => a + netOf(row), 0);
    // Every line needs its net weight, and gross can never be less than net.
    if (missing.every((l) => l.netKg !== null && l.netKg > 0) && left >= net - 0.01) {
      let given = 0;
      rows.forEach((row, i) => {
        const share = i === rows.length - 1 ? Math.round((left - given) * 100) / 100 : Math.round((left * netOf(row)) / net * 100) / 100;
        given += share;
        added.set(row, (added.get(row) ?? 0) + share);
        filledRows.add(row);
      });
      note(`The document gives only a total gross weight (${totalKg} kg): shared across the rows by net weight: check it against the CMR`, "ok");
    } else {
      note(`The document gives only a total gross weight (${totalKg} kg) and no net weight for every row: enter each row's gross weight from the CMR`);
    }
  }
  // A row gets a gross weight only when every invoice with lines in it gave its part.
  for (const row of missingRows) {
    const g = goods[row]!;
    const contributors = new Set(grouped[row]!.filter((l) => l.grossKg === null).map((l) => (noInvoiceKg ? -1 : l.inv)));
    const allGave = [...contributors].every((inv) => inv === -1 ? cmrGrossKg !== null : invoiceKg[inv] !== null);
    if (!filledRows.has(row) || !allGave) continue;
    const known = grouped[row]!.reduce((a, l) => a + (l.grossKg ?? 0), 0);
    g.grossKg = Math.round((known + (added.get(row) ?? 0)) * 100) / 100;
  }

  // No net weight printed (only "Poids total"): net = gross, as the accountant declares it (WORKFLOW.md 3.4).
  // Both weights are then set, so no note.
  for (const g of goods) if (g.netKg === null && g.grossKg !== null) g.netKg = g.grossKg;

  return { goods, warnings };
}
