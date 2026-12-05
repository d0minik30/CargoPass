/**
 * modules/shipments/pdfText.ts
 *
 * What: PDF invoices (e-mailed by the supplier or the buyer). An upload is checked to really be a
 *       PDF; Read documents takes its text layer and sends that text to the model instead of a photo.
 *       The text keeps the page's layout: one line per printed line, " | " between table columns
 *       ("A | 40 | 27,608 | 1 104,32"), so the model can tell the quantity from the price.
 *       Pages of general terms (a terms heading and no amount) are left out: shorter input, less
 *       to get lost in. totalWeight() finds "Poids total : 640,00 Kg" when the model missed it.
 * Why:  most e-mailed invoices are made by a program, so their text is exact: no photo, no
 *       misread digits. A scanned PDF has no text layer: the operator uploads a photo instead.
 */
import { AppError } from "../../middleware/errors";

export const PDF_MEDIA_TYPE = "application/pdf";

/** Invoices are a few pages; general terms come after. */
const MAX_PAGES = 10;

/** About 10 dense pages; the model's input stays small. */
export const MAX_PDF_TEXT = 20_000;

/** Strips a data: prefix and whitespace; the first bytes must be "%PDF-". */
export function toPdf(pdfBase64: string): Buffer {
  const data = Buffer.from(
    pdfBase64.replace(/^data:application\/pdf;base64,/, "").replace(/\s+/g, ""),
    "base64"
  );

  if (data.subarray(0, 5).toString("latin1") !== "%PDF-") {
    throw new AppError(400, "UNSUPPORTED_FILE", "The file must be a PDF.");
  }

  return data;
}

/** A piece of text on the page (pdf.js text item). */
interface TextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
}

/** A gap wider than this many font sizes is a column, not a space between words. */
// shortcut: a fixed gap width; a very tight table can lose a separator,
// a wide letter-spaced title can gain one.
const COLUMN_GAP = 1.5;

/** One page's text items → printed lines, top to bottom, with " | " between columns. */
export function layoutLines(items: TextItem[]): string[] {
  const pieces = items
    .filter((i) => i.str.trim() !== "")
    .map((i) => ({
      text: i.str,
      x: i.transform[4] ?? 0,
      y: i.transform[5] ?? 0,
      width: i.width,
      size:
        i.height ||
        Math.hypot(i.transform[2] ?? 0, i.transform[3] ?? 0) ||
        10,
    }));

  // Same printed line: baselines closer than half the font size.
  const rows: Array<typeof pieces> = [];

  for (const p of [...pieces].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.find(
      (r) =>
        Math.abs(r[0]!.y - p.y) <
        Math.max(r[0]!.size, p.size) / 2
    );

    if (row) row.push(p);
    else rows.push([p]);
  }

  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);

    let line = row[0]!.text;

    for (let i = 1; i < row.length; i++) {
      const prev = row[i - 1]!;
      const gap = row[i]!.x - (prev.x + prev.width);

      line +=
        gap > COLUMN_GAP * Math.max(prev.size, row[i]!.size)
          ? " | "
          : gap > prev.size * 0.1
            ? " "
            : "";

      line += row[i]!.text;
    }

    return line.replace(/\s+/g, " ").trim();
  });
}

/** "General terms", "Conditions générales", "AGB", "Termeni și condiții"... */
const TERMS = /general terms|terms and conditions|conditions g[ée]n[ée]rales|allgemeine gesch[äa]ftsbedingungen|\bAGB\b|termeni (si|și) conditii|condizioni generali|algemene voorwaarden/i;

/** An amount with two decimals: "1 104,32", "7.388,45", "552.16". */
const AMOUNT = /\b\d{1,3}(?:[ .\u00a0]\d{3})*,\d{2}\b|\b\d+\.\d{2}\b/;

/** A page of general terms: a terms heading and no amount at all. */
export const isTermsPage = (text: string): boolean =>
  TERMS.test(text) && !AMOUNT.test(text);

/** "1 240,50" / "1.240,50" / "1,240.50" / "640" → a number; null when it is not one. */
export function parseAmount(raw: string): number | null {
  let t = raw.replace(/[\s\u00a0]/g, "");

  const comma = t.lastIndexOf(",");
  const dot = t.lastIndexOf(".");

  if (comma > dot) {
    t = t.replace(/\./g, "").replace(",", ".");
  } else if (dot > comma && comma >= 0) {
    t = t.replace(/,/g, "");
  } else if (dot >= 0 && /^\d{1,3}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, "");
  }

  const n = Number(t);

  return t !== "" && Number.isFinite(n) ? n : null;
}

const WEIGHT = /(?:poids (?:brut )?total|poids brut|gesamtgewicht|bruttogewicht|total gross weight|gross weight|greutate (?:bruta|brută|totala|totală)|brutt[oó] t[oö]meg|peso (?:lordo|bruto)|masa brutto|brutogewicht|bruttovikt|hrub[aá] hmotnost)\s*[:=]?\s*(\d[\d .,\u00a0]*?)\s*kg\b/gi;

/** The total gross weight printed in the text; null when there is none or two different ones. */
export function totalWeight(text: string): number | null {
  const found = new Set(
    [...text.matchAll(WEIGHT)]
      .map((m) => parseAmount(m[1]!))
      .filter((n): n is number => n !== null && n > 0)
  );

  return found.size === 1 ? [...found][0]! : null;
}

/** The text of the first pages, "" when there is none (a scan) or the file cannot be read. */
export async function pdfText(data: Buffer): Promise<{
  text: string;
  pages: number;
  cut: boolean;
}> {
  try {
    // ESM-only package: loaded on first use.
    const { getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(data));

    const pages: string[] = [];

    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) {
      const content = await (await pdf.getPage(n)).getTextContent();

      pages.push(
        layoutLines(
          content.items.flatMap((i) => ("str" in i ? [i] : []))
        ).join("\n")
      );
    }

    // Terms pages are left out, unless that leaves nothing.
    const kept = pages
      .map((t, i) => ({ t, n: i + 1 }))
      .filter((p) => !isTermsPage(p.t));

    const sent =
      kept.length > 0
        ? kept
        : pages.map((t, i) => ({ t, n: i + 1 }));

    const all = sent
      .map((p) => `--- page ${p.n} ---\n${p.t}`)
      .join("\n\n");

    return {
      text: pages.every((t) => t === "") ? "" : all.slice(0, MAX_PDF_TEXT),
      pages: pdf.numPages,
      cut: pdf.numPages > MAX_PAGES || all.length > MAX_PDF_TEXT,
    };
  } catch {
    return { text: "", pages: 0, cut: false };
  }
}