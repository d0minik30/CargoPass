/**
 * modules/shipments/textFallbacks.ts
 *
 * What: after the model read a PDF or the transport e-mail, code fills a few fields it left
 *       empty, when the text says them plainly and only once:
 *         PDF invoice  → totalGrossKg ("Peso bruto: 404,00 kg"), supplier VAT number (the one
 *                        foreign EU VAT number in the text; the buyer's is Romanian)
 *         e-mail       → truck and trailer plates ("Auto : CJ 87 PTP / CJ 89 PTP"), carrier VAT
 *                        number and name, transport date ("Data ... : 27.11.2026")
 *         CMR (PDF text or photo OCR) → its own number ("Nr. 0091544"), see cmrNumber()
 *       Only empty fields are filled; each fill is a warning-free "ok" note: "check it".
 * Why:  small local models skip a field now and then, at random. These lines are easy for code,
 *       so the result stops depending on the model's luck. Text only: a photo has none.
 */
import { vatCountry, vatLooksValid, type DocumentReading, type ReadKind } from "./extraction";
import { parseAmount, totalWeight } from "./pdfText";
import { unitCode } from "./declaration";
import { matchBorderCrossing } from "./borderCrossing";

/** A filled field, for the operator's notes. */
export interface TextFill {
  field: string;
  message: string;
}

/**
 * At each word start: a 2-letter prefix, then groups of capitals/digits ("FR 94 343 829 784").
 * A lookahead, so "TVA RO273..." does not hide the RO number that follows.
 */
const VAT_RUN = /\b(?=([A-Z]{2})[ .]?([0-9][0-9A-Z]*(?:[ .][0-9A-Z]+)*|[A-Z]\d[0-9A-Z]*))/g;

/**
 * The one foreign (non-RO) EU VAT number in the text, compact; null when none or several.
 * Groups are joined up to a word ("FR 94 343 829 784 SAS"), never inside a number: an IBAN
 * "FR76 1130 6000 ..." is not cut down to a VAT number's length.
 */
export function foreignVat(text: string): string | null {
  const found = new Set<string>();
  for (const m of text.matchAll(VAT_RUN)) {
    const groups = m[2]!.split(/[ .]/);
    for (let n = groups.length; n >= 1; n--) {
      if (n < groups.length && !/^[A-Z]/.test(groups[n]!)) continue;
      const vat = `${m[1]}${groups.slice(0, n).join("")}`;
      if (m[1] !== "RO" && vatCountry(vat) && vatLooksValid(vat)) {
        found.add(vat);
        break;
      }
    }
  }
  return found.size === 1 ? [...found][0]! : null;
}

/** Legal forms of foreign suppliers ("Blachere Illumination SAS", "Fliesen Weber GmbH"). */
const FOREIGN_FORM = "S\\.?A\\.?S|SARL|GmbH|AG|KG|SL|S\\.?L\\.?U|BV|NV|Kft\\.?|Zrt\\.?|sp\\. z o\\.o\\.|s\\.r\\.o\\.|AB|Oy|ApS|A/S|Ltd|Lda\\.?|S\\.?p\\.?A";
const RO_WORDS = /^(?:rom[aâ]nia|romania|s\.?r\.?l\.?|s\.?a\.?)$/i;

/**
 * The supplier's foreign name in the text, from the start of the name the model read:
 * "BLACHERE ILLUMINATION ROMANIA" → "Blachere Illumination SAS". Written in mixed case wins.
 */
export function foreignSupplierName(text: string, readName: string): string | null {
  const words = readName.split(/[\s,]+/).filter((w) => w !== "" && !RO_WORDS.test(w)).slice(0, 2);
  if (words.length === 0) return null;
  const esc = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
  const found = [...text.matchAll(new RegExp(`(?<!\\p{L})${esc}\\s+(?:${FOREIGN_FORM})(?![\\p{L}.])`, "giu"))].map((m) => m[0]);
  return found.find((n) => n !== n.toUpperCase() && n !== n.toLowerCase()) ?? found[0] ?? null;
}

/** The model took the Romanian buyer (or its RO branch) for the supplier. */
const looksRomanian = (r: DocumentReading): boolean =>
  /rom[aâ]nia/i.test(r.supplier.name ?? "") ||
  /^RO/i.test(r.supplier.taxId ?? "") ||
  (!!r.buyer?.name && !!r.supplier.name && r.buyer.name.trim().toLowerCase() === r.supplier.name.trim().toLowerCase());

/** A plate as e-mails write it: "CJ 87 PTP", "B 123 ABC", "HU ABC 123", "ABC-123". */
const PLATE = /\b[A-Z]{1,3}[ -]?(?:\d{2,4}[ -]?[A-Z]{0,3}|[A-Z]{3}[ -]?\d{3})\b/g;
// (?<!\p{L}) / (?!\p{L}): word edges that also know "ă", "î" (\b does not).
const TRUCK_LABEL = /(?<!\p{L})(?:auto|camion|cap tractor|tractor|truck|lkw|vehicul|nr\.? ?auto|nr\.? ?[iî]nmatriculare)(?!\p{L})/iu;
const TRAILER_LABEL = /(?<!\p{L})(?:remorc[aă]|semiremorc[aă]|trailer|anh[aä]nger|auflieger|p[oó]tkocsi)(?!\p{L})/iu;

/** Truck and trailer plates from labelled lines; null where not said plainly. */
export function emailPlates(text: string): { plate: string | null; trailer: string | null } {
  let plate: string | null = null;
  let trailer: string | null = null;
  for (const line of text.split("\n")) {
    const truck = TRUCK_LABEL.exec(line);
    const trail = TRAILER_LABEL.exec(line);
    if (!truck && !trail) continue;
    // Plates after the truck label; a trailer label splits the line in two.
    if (truck && (!trail || truck.index < trail.index)) {
      const truckPart = line.slice(truck.index + truck[0].length, trail ? trail.index : undefined);
      const plates = [...truckPart.matchAll(PLATE)].map((m) => m[0]);
      plate ??= plates[0] ?? null;
      // "Auto : CJ 87 PTP / CJ 89 PTP": the second plate is the trailer's.
      if (!trail && plates.length === 2 && /\//.test(truckPart)) trailer ??= plates[1]!;
    }
    if (trail) trailer ??= [...line.slice(trail.index + trail[0].length).matchAll(PLATE)][0]?.[0] ?? null;
  }
  return { plate, trailer };
}

/** "RO15272984", "CUI RO 12345678": the one Romanian VAT number in the e-mail, compact. */
export function emailCarrierCode(text: string): string | null {
  const found = new Set([...text.matchAll(/\bRO ?(\d{2,10})\b/g)].map((m) => `RO${m[1]}`));
  return found.size === 1 ? [...found][0]! : null;
}

const COMPANY = /([A-ZĂÂÎȘȚ0-9][\wăâîșțĂÂÎȘȚ&.\- ]*?\b(?:S\.?R\.?L|S\.?A|KFT|GMBH|SP\. Z O\.O|S\.?R\.?O|BV|SAS|SARL))\.?(?=$|[\s,;])/i;

/** The company named on the carrier code's line, or alone on the line before it. */
export function emailCarrierName(text: string, code: string): string | null {
  const lines = text.split("\n").map((l) => l.trim());
  const digits = code.slice(2);
  const at = lines.findIndex((l) => new RegExp(`\\bRO ?${digits}\\b`).test(l));
  if (at < 0) return null;
  const before = lines[at]!.slice(0, lines[at]!.search(new RegExp(`(?:CUI|CIF|VAT)?:? ?RO ?${digits}`)));
  const same = COMPANY.exec(before);
  if (same) return same[1]!.trim();
  const prev = lines.slice(0, at).reverse().find((l) => l !== "");
  const alone = prev ? COMPANY.exec(prev) : null;
  return alone && alone[0].trim().length === prev!.replace(/[.,;]$/, "").length ? alone[1]!.trim() : null;
}

const DATE_LINE = /(?<!\p{L})(?:data|date|datum|[iî]nc[aă]rcare|loading|verladung|transport)(?!\p{L})/iu;
/** The one dd.mm.yyyy date on labelled lines, as YYYY-MM-DD; null when none or several. */
export function emailDate(text: string): string | null {
  const found = new Set<string>();
  for (const line of text.split("\n")) {
    if (/^\s*Date\s*:/i.test(line) || !DATE_LINE.test(line)) continue;
    for (const m of line.matchAll(/\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/g)) {
      const [d, mo] = [Number(m[1]), Number(m[2])];
      if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) found.add(`${m[3]}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
    }
  }
  return found.size === 1 ? [...found][0]! : null;
}

const GERMAN_ITEM = /^\d+\s+[^|]+\|\s*([^|]+?)\s*\|\s*(\d{4}\s*\d{4})\s*\|\s*(.+)$/;
const ITEM_VALUES = /^([\d.,]+)\s+(\p{L}+\.?)\s+([\d.,]+)\s+([\d.,]+)\s+([\d.,]+)$/u;

/** Read the labelled German table only when every amount reconciles to the printed net total. */
function germanInvoiceGoods(text: string): { goods: DocumentReading["goods"]; total: number } | null {
  const subtotal = /^Warenwert netto\s*\|?\s*([\d.,]+)\s*(€|EUR)\s*$/im.exec(text);
  if (!subtotal || !/Zolltarif-?/i.test(text) || !/Menge\s+ME\b/i.test(text) || !/\bNetto\b/i.test(text)) return null;
  const total = parseAmount(subtotal[1]!);
  if (total === null || total <= 0) return null;
  const goods: DocumentReading["goods"] = [];
  for (const row of text.slice(0, subtotal.index).split("\n")) {
    const item = GERMAN_ITEM.exec(row);
    if (!item) continue;
    const values = ITEM_VALUES.exec(item[3]!.replace(/\s*\|\s*/g, " ").trim());
    if (!values) return null;
    const unit = unitCode(values[2]!);
    const quantity = parseAmount(values[1]!);
    const netKg = parseAmount(values[3]!);
    const unitPrice = parseAmount(values[4]!);
    const value = parseAmount(values[5]!);
    if (!unit || quantity === null || netKg === null || unitPrice === null || value === null ||
      quantity <= 0 || netKg <= 0 || Math.abs(quantity * unitPrice - value) > 0.011) return null;
    goods.push({ description: item[1]!.trim(), ncCode: item[2]!.replace(/\s/g, ""), quantity, unit, netKg, grossKg: null, unitPrice, value, currency: "EUR" });
  }
  const cents = goods.reduce((sum, line) => sum + Math.round((line.value ?? 0) * 100), 0);
  return goods.length > 0 && goods.length <= 50 && cents === Math.round(total * 100) ? { goods, total } : null;
}

/** "| 10 m | 4,89 | 48,90" at a row's end: a quantity with its unit, then the unit price and the line amount. */
const QTY_UNIT_PRICE_VALUE = /(?:^|\|)\s*(\d[\d\s.,]*?)\s*(\p{L}[\p{L}²³]{0,9}\.?)\s*\|\s*(\d[\d\s.,]*?)\s*\|\s*(\d[\d\s.,]*?)\s*$/u;

/**
 * A goods line read without its unit (or quantity) takes them from the invoice row printing its
 * amount and price: "câble ... | 10 m | 4,89 | 48,90" gives 10 MTR. Only a known unit, one row with
 * that amount, and quantity × price = amount. Changes `reading`; returns the units filled.
 */
export function fillUnits(reading: DocumentReading, text: string): string[] {
  const rows = text.split("\n").flatMap((row) => {
    const m = QTY_UNIT_PRICE_VALUE.exec(row);
    const unit = m ? unitCode(m[2]!) : null;
    const [quantity, price, value] = m ? [m[1]!, m[3]!, m[4]!].map(parseAmount) : [];
    return unit && quantity && price && value ? [{ unit, quantity, price, value }] : [];
  });
  const filled: string[] = [];
  for (const g of reading.goods) {
    if ((g.unit && g.quantity !== null) || g.value === null) continue;
    const same = rows.filter((r) => Math.abs(r.value - g.value!) < 0.005 && (g.unitPrice == null || Math.abs(r.price - g.unitPrice) < 0.005));
    if (same.length !== 1) continue;
    const row = same[0]!;
    if (Math.abs(row.quantity * row.price - row.value) > 0.011 || (g.quantity !== null && Math.abs(g.quantity - row.quantity) > 0.001)) continue;
    g.quantity ??= row.quantity;
    g.unit ||= row.unit;
    filled.push(g.unit);
  }
  return filled;
}

const DELIVERY_NOTE = /(?<!\p{L})(?:lieferschein|delivery note|bon de livraison|aviz de [îi]nso[țţt]ire)(?:\s*(?:nr|no)\.?)?\s*[|:]?\s*([A-Z0-9][A-Z0-9\-/.]{3,})/giu;
/** Letters a photo reading confuses with digits ("SS2L" for "5521") count as those digits. */
const loose = (n: string) =>
  n.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1").replace(/S/g, "5").replace(/B/g, "8").replace(/Z/g, "2");

/**
 * The delivery note number the texts print (Lieferschein LS-2026-5521, on the invoice or the CMR)
 * when `number` is that one, read loosely; else null. A CMR often prints the delivery note's
 * number in its boxes, and a model takes it for the CMR's own.
 */
export function deliveryNoteNumber(number: string, texts: string[]): string | null {
  const read = loose(number);
  if (read.length < 4) return null;
  for (const text of texts) {
    for (const m of text.matchAll(DELIVERY_NOTE)) if (loose(m[1]!) === read) return m[1]!;
  }
  return null;
}

/** The consignment note's title, in the languages CMRs are printed in. */
const CMR_TITLE =
  /\bCMR\b|frachtbrief|consignment note|lettre de voiture|scrisoare de tr[aă]sur[aă]|list przewozowy|lettera di vettura|carta de porte|fuvarlev[eé]l|vrachtbrief|n[aá]kladn[ií] list|fraktsedel|guia de transporte/iu;
/** "Nr. 0091544", "No: CMR-26-90812", "N° 12345", "CMR 0091544": a number label, its value on the same line. */
const NUMBER_LABEL =
  /(?<![\p{L}\d])(?:CMR[ \t]*(?:Nr|NR|No|NO|N°|Nº)?|Nr|NR|No|NO|N°|Nº|Num[eé]ro|Num[aă]r|Numer|Nummer)\.?[ \t]*:?[ \t]*([A-Z0-9][A-Z0-9\-/]{3,19})(?![\p{L}\d])/gu;
/** A label right after one of these words numbers something else (box 10, a plate, an invoice, a phone). */
const OTHER_NUMBER =
  /(?:stat|zeichen|marks|registration|kennzeichen|kfz|auto|plate|immatricul|rechnung|invoice|factur|fattura|faktur|lieferschein|delivery|livraison|aviz|order|auftrag|comand|bestell|tel|fax|phone|ust|vat|tva|cui|cif|steuer|reg|iban|konto|account|cont)\p{L}*\.?[ \t]*(?:u\.?[ \t]*)?$/iu;

/**
 * The CMR's own number, from the text of any CMR layout (PDF text or a photo's OCR): a number
 * label ("Nr.", "No.", "N°") with at least 3 digits in its value, not one that numbers a plate,
 * an invoice, a phone or box 10, and not the delivery note's number. A label within 3 lines of
 * the form's title wins; otherwise only one distinct number in the whole text counts. Null when unsure.
 */
export function cmrNumber(text: string): string | null {
  const lines = text.split("\n");
  const titleLines = lines.flatMap((line, i) => (CMR_TITLE.test(line) ? [i] : []));
  const near: string[] = [];
  const all: string[] = [];
  lines.forEach((line, i) => {
    for (const m of line.matchAll(NUMBER_LABEL)) {
      const value = m[1]!;
      if ((value.match(/\d/g)?.length ?? 0) < 3 || OTHER_NUMBER.test(line.slice(0, m.index))) continue;
      if (deliveryNoteNumber(value, [text])) continue;
      all.push(value);
      if (titleLines.some((t) => i >= t && i - t <= 3)) near.push(value);
    }
  });
  const pick = (found: string[]) => (new Set(found).size === 1 ? found[0]! : null);
  return near.length > 0 ? pick(near) : pick(all);
}

/**
 * Puts the CMR's own number from `text` in `reading` when the model left it empty or took the
 * delivery note's (changes `reading`). Returns the number filled, or null.
 */
export function fillCmrNumber(reading: DocumentReading, text: string): string | null {
  const number = reading.document.number;
  if (number && !deliveryNoteNumber(number, [text])) return null;
  const own = cmrNumber(text);
  if (!own || own === number) return null;
  reading.document.number = own;
  return own;
}

/**
 * The NC key the invoice prints on its priced lines ("A FR | GX262LW | YUMMY | 2 | 552,16 | 1 104,32")
 * and its footer legend ("Customs code keys : A-> 94 05 42 39 90 / X->"): fills the legend and the
 * key of the lines the model left without a code (changes `reading`), when every priced line has
 * the same key and the legend gives it a code. Returns the key used, or null.
 */
export function invoiceNcKey(reading: DocumentReading, text: string): string | null {
  const legendLine = /(?:customs code keys|code douanier|zolltarif|cod(?:ul)? vamal)[^:\n]*:\s*([^\n]+)/i.exec(text)?.[1] ?? "";
  const legend = [...legendLine.matchAll(/(?<![A-Z0-9])([A-Z0-9]{1,3})\s*(?:->|→|=>|=)\s*(\d[\d .]{3,}\d)/g)].map((m) => ({ key: m[1]!, code: m[2]!.trim() }));
  if (legend.length === 0) return null;
  if (!reading.ncLegend || reading.ncLegend.length === 0) reading.ncLegend = legend;
  const keys = new Set([...text.matchAll(/^([A-Z0-9]{1,3})\s+[A-Z]{2}\s*\|[^\n]*\|\s*[\d .,]+\|\s*[\d .,]+$/gm)].map((m) => m[1]!));
  const key = keys.size === 1 ? [...keys][0]! : null;
  if (!key || !legend.some((l) => l.key === key)) return null;
  const empty = reading.goods.filter((g) => !g.ncCode?.trim() && g.value !== null);
  for (const g of empty) g.ncCode = key;
  return empty.length > 0 ? key : null;
}

function printedDate(raw: string | undefined): string | null {
  const parts = /\b(\d{2})\.(\d{2})\.(\d{4})\b/.exec(raw ?? "");
  if (!parts) return null;
  const iso = `${parts[3]}-${parts[2]}-${parts[1]}`;
  const date = new Date(iso);
  return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== iso ? null : iso;
}

/** Fills the reading's empty fields from its text (changes `reading`); returns what it filled. */
export function fillFromText(reading: DocumentReading, kind: ReadKind, text: string, name: string): TextFill[] {
  const fills: TextFill[] = [];
  const fill = (field: string, label: string, value: string | number) =>
    fills.push({ field, message: `${label} ${value} found in ${name}'s text: check it` });

  if (kind !== "request") {
    if (kind === "invoice") {
      const table = germanInvoiceGoods(text);
      if (table) {
        reading.goods = table.goods;
        reading.totalValue = table.total;
        reading.totalGrossKg = totalWeight(text) ?? reading.totalGrossKg;
        fill("goods", "Reconciled invoice lines", table.goods.length);
      }
      const key = invoiceNcKey(reading, text);
      if (key) fill("goods", "NC key of the priced lines", key);
      const units = fillUnits(reading, text);
      if (units.length > 0) fill("goods", `Unit of ${units.length} line${units.length > 1 ? "s" : ""}:`, units.join(", "));
      const shippingDate = printedDate(/\bVersand\s*\|?\s*(\d{2}\.\d{2}\.\d{4})/i.exec(text)?.[1]);
      if (shippingDate) reading.transport.date = shippingDate;
    }
    if (kind === "cmr") {
      const vehicle = /^.*\b25\s+[^\n]*Kennzeichen[^\n]*\n([^\n]+)/im.exec(text);
      const plates = vehicle?.[1]?.split("|").at(-1)?.match(PLATE);
      if (plates?.length === 2 && vehicle?.[1]?.includes("/")) {
        reading.transport.plate = plates[0]!;
        reading.transport.trailerPlate = plates[1]!;
      }
      const takingOver = /^4\s+[^\n]*(?:Taking over|Übernahme)[^\n]*\n([^|\n]+)/im.exec(text);
      const date = printedDate(takingOver?.[1]);
      if (date) reading.transport.date = date;
      const delivery = /^3\s+[^\n]*(?:Place of delivery|Auslieferungsort)[^\n]*\n([^|\n]+)/im.exec(text)?.[1]?.trim();
      if (delivery?.includes(",")) reading.deliveryAddress = delivery;
      const carrierBlock = /^.*\b16\s+[^\n]*(?:Carrier|Frachtführer)[^\n]*\n([^\n]+)\n([^\n]+)/im.exec(text);
      const carrierId = /\|\s*R[O0]\s*(\d{2,10})\b/i.exec(carrierBlock?.[2] ?? "")?.[1];
      if (carrierId) {
        reading.transport.carrierCode = `RO${carrierId}`;
        reading.transport.carrierCountry = "RO";
        reading.transport.carrierName = carrierBlock?.[1]?.split("|")[1]?.trim() || reading.transport.carrierName;
      }
      const own = fillCmrNumber(reading, text);
      if (own) fill("documents", "CMR number", own);
      const total = /\b11 Brutto kg\s*\|\s*12 m[³3][^\n]*\n[\s\S]*?^Summe\s*\/\s*Total\s*\|\s*([\d.,]+)\s*\|/im.exec(text);
      if (total) reading.totalGrossKg = parseAmount(total[1]!) ?? reading.totalGrossKg;
    }
    const kg = reading.totalGrossKg === null ? totalWeight(text) : null;
    if (kg !== null) {
      reading.totalGrossKg = kg;
      fill("goods", "Total weight (kg)", kg);
    }
    if (kind === "invoice" && !reading.supplier.taxId) {
      const vat = foreignVat(text);
      if (vat) {
        reading.supplier.taxId = vat;
        reading.supplier.country ??= vatCountry(vat);
        fill("partner.taxId", "Supplier VAT number", vat);
      }
    }
    // An import invoice read with the Romanian buyer as supplier: the one foreign VAT number and
    // the company named like it win (wrong, not empty: the operator sees a note).
    const vat = kind === "invoice" && looksRomanian(reading) ? foreignVat(text) : null;
    const name = vat && reading.supplier.name ? foreignSupplierName(text, reading.supplier.name) : null;
    if (vat && name) {
      fills.push({ field: "partner.name", message: `Supplier set to ${name} (${vat}), the foreign company on the invoice, not "${reading.supplier.name}": check it` });
      reading.supplier = { name, country: vatCountry(vat), taxId: vat };
    }
    return fills;
  }

  const t = reading.transport;
  const crossing = /^.*(?:intrare prin|(?:PTF|vama)\s*:)\s*([^\n]+)$/im.exec(text)?.[1];
  if (crossing && matchBorderCrossing(crossing).kind === "found") reading.borderCrossing = crossing;
  const { plate, trailer } = emailPlates(text);
  if (!t.plate && plate) {
    t.plate = plate;
    fill("transport.plate", "Truck plate", plate);
  }
  if (!t.trailerPlate && trailer && trailer !== t.plate) {
    t.trailerPlate = trailer;
    fill("transport.trailerPlate", "Trailer plate", trailer);
  }
  const code = emailCarrierCode(text);
  if (!t.carrierCode && code) {
    t.carrierCode = code;
    t.carrierCountry ??= "RO";
    fill("transport.carrierCode", "Carrier VAT number", code);
  }
  const carrierName = !t.carrierName && (t.carrierCode ?? code) ? emailCarrierName(text, (t.carrierCode ?? code)!.replace(/\s/g, "")) : null;
  if (carrierName) {
    t.carrierName = carrierName;
    fill("transport.carrierName", "Carrier", carrierName);
  }
  const date = emailDate(text);
  if (date) {
    t.date = date;
    fill("transport.date", "Transport date", date);
  }
  return fills;
}
