/**
 * modules/shipments/pdfText.ts
 *
 * What: PDF invoices (e-mailed by the supplier or the buyer). An upload is checked to really be a
 *       PDF; Read documents takes its text layer and sends that text to the model instead of a photo.
 *       The text keeps the page's layout: one line per printed line, " | " between table columns
 *       ("A | 40 | 27,608 | 1 104,32"), so the model can tell the quantity from the price.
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
  const data = Buffer.from(pdfBase64.replace(/^data:application\/pdf;base64,/, "").replace(/\s+/g, ""), "base64");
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
// shortcut: a fixed gap width; a very tight table can lose a separator, a wide letter-spaced title can gain one.
const COLUMN_GAP = 1.2;

/** One page's text items → printed lines, top to bottom, with " | " between columns. */
export function layoutLines(items: TextItem[]): string[] {
  const pieces = items
    .filter((i) => i.str.trim() !== "")
    .map((i) => ({ text: i.str, x: i.transform[4] ?? 0, y: i.transform[5] ?? 0, width: i.width, size: i.height || Math.hypot(i.transform[2] ?? 0, i.transform[3] ?? 0) || 10 }));
  // Same printed line: baselines closer than half the font size.
  const rows: Array<typeof pieces> = [];
  for (const p of [...pieces].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.find((r) => Math.abs(r[0]!.y - p.y) < Math.max(r[0]!.size, p.size) / 2);
    if (row) row.push(p);
    else rows.push([p]);
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    let line = row[0]!.text;
    for (let i = 1; i < row.length; i++) {
      const prev = row[i - 1]!;
      const gap = row[i]!.x - (prev.x + prev.width);
      line += gap > COLUMN_GAP * Math.max(prev.size, row[i]!.size) ? " | " : gap > prev.size * 0.1 ? " " : "";
      line += row[i]!.text;
    }
    return line.replace(/\s+/g, " ").trim();
  });
}

/** The text of the first pages, "" when there is none (a scan) or the file cannot be read. */
export async function pdfText(data: Buffer): Promise<{ text: string; pages: number; cut: boolean }> {
  try {
    // ESM-only package: loaded on first use.
    const { getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(data));
    const pages: string[] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) {
      const content = await (await pdf.getPage(n)).getTextContent();
      pages.push(layoutLines(content.items.flatMap((i) => ("str" in i ? [i] : []))).join("\n"));
    }
    const all = pages.map((t, i) => `--- page ${i + 1} ---\n${t}`).join("\n\n");
    return {
      text: pages.every((t) => t === "") ? "" : all.slice(0, MAX_PDF_TEXT),
      pages: pdf.numPages,
      cut: pdf.numPages > MAX_PAGES || all.length > MAX_PDF_TEXT,
    };
  } catch {
    return { text: "", pages: 0, cut: false };
  }
}
