/**
 * modules/shipments/textFallbacks.ts
 *
 * What: after the model read a PDF or the transport e-mail, code fills a few fields it left
 *       empty, when the text says them plainly and only once:
 *         PDF invoice  → totalGrossKg ("Peso bruto: 404,00 kg"), supplier VAT number (the one
 *                        foreign EU VAT number in the text; the buyer's is Romanian)
 *         e-mail       → truck and trailer plates ("Auto : CJ 87 PTP / CJ 89 PTP"), carrier VAT
 *                        number and name, transport date ("Data ... : 27.11.2026")
 *       Only empty fields are filled; each fill is a warning-free "ok" note: "check it".
 * Why:  small local models skip a field now and then, at random. These lines are easy for code,
 *       so the result stops depending on the model's luck. Text only: a photo has none.
 */
import { vatCountry, vatLooksValid, type DocumentReading, type ReadKind } from "./extraction";
import { totalWeight } from "./pdfText";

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
    if (!DATE_LINE.test(line)) continue;
    for (const m of line.matchAll(/\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/g)) {
      const [d, mo] = [Number(m[1]), Number(m[2])];
      if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) found.add(`${m[3]}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
    }
  }
  return found.size === 1 ? [...found][0]! : null;
}

/** Fills the reading's empty fields from its text (changes `reading`); returns what it filled. */
export function fillFromText(reading: DocumentReading, kind: ReadKind, text: string, name: string): TextFill[] {
  const fills: TextFill[] = [];
  const fill = (field: string, label: string, value: string | number) =>
    fills.push({ field, message: `${label} ${value} found in ${name}'s text: check it` });

  if (kind !== "request") {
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
    return fills;
  }

  const t = reading.transport;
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
  const date = t.date ? null : emailDate(text);
  if (date) {
    t.date = date;
    fill("transport.date", "Transport date", date);
  }
  return fills;
}
