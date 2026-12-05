/**
 * modules/shipments/pdfText.ts
 *
 * What: PDF invoices (e-mailed by the supplier or the buyer). An upload is checked to really be a
 *       PDF; Read documents takes its text layer and sends that text to the model instead of a photo.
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

/** The text of the first pages, "" when there is none (a scan) or the file cannot be read. */
export async function pdfText(data: Buffer): Promise<{ text: string; pages: number; cut: boolean }> {
  try {
    // ESM-only package: loaded on first use.
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(data));
    const { text } = await extractText(pdf, { mergePages: false });
    const pages = text.slice(0, MAX_PAGES).map((t, i) => `--- page ${i + 1} ---\n${t.trim()}`);
    const all = pages.join("\n\n");
    const empty = text.every((t) => t.trim() === "");
    return {
      text: empty ? "" : all.slice(0, MAX_PDF_TEXT),
      pages: text.length,
      cut: text.length > MAX_PAGES || all.length > MAX_PDF_TEXT,
    };
  } catch {
    return { text: "", pages: 0, cut: false };
  }
}
