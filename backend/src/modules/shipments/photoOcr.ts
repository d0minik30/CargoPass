import { execFile } from "node:child_process";
import { mkdtemp, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import type { RunnerLog } from "../ai/runner";
import type { DocumentReading, ReadKind } from "./extraction";
import { readInvoiceColumns } from "./invoiceColumns";
import { parseAmount } from "./pdfText";
import type { FieldCheck } from "./shipments.types";
import { fillCmrNumber, fillFromText } from "./textFallbacks";

const run = promisify(execFile);
// Force UTF-8 output from Windows PowerShell, which otherwise uses the console code page.
const ocrCommand = Buffer.from([
  "$ErrorActionPreference = 'Stop'",
  "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)",
  "function New-InvertedImage([string] $Source, [string] $Destination) {",
  "    Add-Type -AssemblyName System.Drawing",
  "    $image = $bitmap = $graphics = $attributes = $null",
  "    try {",
  "        $image = [System.Drawing.Image]::FromFile($Source)",
  "        # Keep orientation before writing a PNG, which drops the original JPEG metadata.",
  "        if ($image.PropertyIdList -contains 274) {",
  "            $orientation = [BitConverter]::ToUInt16($image.GetPropertyItem(274).Value, 0)",
  "            $rotation = @{2='RotateNoneFlipX';3='Rotate180FlipNone';4='Rotate180FlipX';5='Rotate90FlipX';6='Rotate90FlipNone';7='Rotate270FlipX';8='Rotate270FlipNone'}[[int]$orientation]",
  "            if ($rotation) { $image.RotateFlip([System.Drawing.RotateFlipType]$rotation) }",
  "        }",
  "        $bitmap = [System.Drawing.Bitmap]::new($image.Width, $image.Height)",
  "        $graphics = [System.Drawing.Graphics]::FromImage($bitmap)",
  "        $attributes = [System.Drawing.Imaging.ImageAttributes]::new()",
  "        $matrix = [System.Drawing.Imaging.ColorMatrix]::new()",
  "        $matrix.Matrix00 = $matrix.Matrix11 = $matrix.Matrix22 = -1",
  "        $matrix.Matrix40 = $matrix.Matrix41 = $matrix.Matrix42 = 1",
  "        $attributes.SetColorMatrix($matrix)",
  "        $graphics.DrawImage($image, [System.Drawing.Rectangle]::new(0, 0, $image.Width, $image.Height),",
  "            0, 0, $image.Width, $image.Height, [System.Drawing.GraphicsUnit]::Pixel, $attributes)",
  "        $bitmap.Save($Destination, [System.Drawing.Imaging.ImageFormat]::Png)",
  "    } finally {",
  "        foreach ($resource in @($attributes, $graphics, $bitmap, $image)) {",
  "            if ($resource) { $resource.Dispose() }",
  "        }",
  "    }",
  "}",
  "$source = $env:SHIPMENT_OCR_SCRIPT",
  "$options = @{ ImagePath = $env:SHIPMENT_OCR_INPUT; Json = $true }",
  "if ($env:SHIPMENT_OCR_LANGUAGE) { $options.Language = $env:SHIPMENT_OCR_LANGUAGE }",
  "$passes = @()",
  "if ($env:SHIPMENT_OCR_INVOICE -eq 'yes' -and (Get-Command -Name $source -CommandType ExternalScript).Parameters.ContainsKey('MinimumLongEdge')) {",
  "  $passes += (& $source @options -MinimumLongEdge 0 | ConvertFrom-Json)",
  "  $passes += (& $source @options -MinimumLongEdge 1700 | ConvertFrom-Json)",
  "  try {",
  "    $inverted = Join-Path ([System.IO.Path]::GetDirectoryName($options.ImagePath)) 'headers.png'",
  "    New-InvertedImage $options.ImagePath $inverted",
  "    $options.ImagePath = $inverted",
  "    $header = & $source @options -MinimumLongEdge 2200 | ConvertFrom-Json",
  "    $header | Add-Member -NotePropertyName headerOnly -NotePropertyValue $true",
  "    $passes += $header",
  "  } catch {",
  "    # If an image cannot be inverted, use the normal OCR passes.",
  "  }",
  "} else {",
  "  $passes += (& $source @options | ConvertFrom-Json)",
  "}",
  "ConvertTo-Json -InputObject $passes -Depth 10 -Compress",
].join("\n"), "utf16le").toString("base64");
const extensions: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" };

const wordSchema = z.object({
  text: z.string(), x: z.number().nonnegative(), y: z.number().nonnegative(),
  width: z.number().nonnegative(), height: z.number().nonnegative(),
});
const resultSchema = z.object({
  text: z.string(),
  width: z.number().positive(),
  height: z.number().positive(),
  headerOnly: z.boolean().optional(),
  lines: z.array(z.object({ words: z.array(wordSchema) })),
});
type Word = z.infer<typeof wordSchema>;
type CmrTotal = { grossKg: number | null; volumeM3: number | null };
/** What local OCR found on one photo: its text, CMR boxes 11/12, the invoice's table rows. */
export interface PhotoOcr {
  text: string;
  cmrTotal: CmrTotal | null;
  invoiceTable?: ReturnType<typeof readInvoiceColumns>;
}

const midY = (w: Word) => w.y + w.height / 2;
const midX = (w: Word) => w.x + w.width / 2;
const words = (row: Word[]) => row.map((w) => w.text).join(" ");
const amount = (row: Word[]) => {
  const value = words(row);
  return /^(?:\d+(?:[.,]\d+)?|\d{1,3}(?:[ .]\d{3})+(?:,\d+)?)$/.test(value) ? parseAmount(value) : null;
};

/** Locate the labelled boxes, then read the printed total on their horizontal bands. */
export function cmrOcrTotal(input: Word[]): CmrTotal | null {
  const rows: Word[][] = [];
  for (const word of input.filter((w) => w.height > 0).sort((a, b) => midY(a) - midY(b))) {
    const row = rows.at(-1);
    const anchor = row?.[0];
    if (row && anchor && Math.abs(midY(word) - midY(anchor)) <= Math.min(word.height, anchor.height) * 0.6) row.push(word);
    else rows.push([word]);
  }
  rows.forEach((row) => row.sort((a, b) => a.x - b.x));

  const matches: CmrTotal[] = [];
  for (const [i, row] of rows.entries()) {
    const gross = row.findIndex((w) => w.text === "11");
    const volume = row.findIndex((w, j) => j > gross && w.text === "12");
    if (gross < 0 || volume < 0 || !/brutto|gross|brut/i.test(words(row.slice(gross + 1, volume))) ||
      !/^(?:m\b|m[³3'’²:]|umfang|volum)/i.test(words(row.slice(volume + 1)))) continue;
    const grossX = row[gross]!.x;
    const volumeX = row[volume]!.x;
    const gap = volumeX - grossX;
    const headerRight = row[volume - 1]!.x + row[volume - 1]!.width;
    const boundary = (headerRight + volumeX) / 2;
    const grossLeft = grossX - gap / 3;

    // Totals belong above the next numbered CMR section.
    for (const detail of rows.slice(i + 1)) {
      if (/^(?:13|14|15|19|20|21|25)\s+\p{L}/u.test(words(detail))) break;
      if (!/^(?:summe|total)\b/i.test(words(detail.filter((w) => midX(w) < grossLeft)))) continue;
      const grossKg = amount(detail.filter((w) => midX(w) >= grossLeft && midX(w) < boundary));
      const volumeM3 = amount(detail.filter((w) => midX(w) >= boundary));
      matches.push({ grossKg: grossKg !== null && grossKg > 0 ? grossKg : null, volumeM3 });
      break;
    }
  }
  return matches.length === 1 ? matches[0]! : null;
}

/** Optional local OCR for photo uploads. */
export async function readPhotoOcr(
  script: string | undefined, language: string | undefined, data: Buffer, mediaType: string, log: RunnerLog, invoice = false,
): Promise<PhotoOcr | null> {
  const suffix = extensions[mediaType];
  if (!script || process.platform !== "win32" || !suffix) return null;

  let folder: string | undefined;
  try {
    folder = await mkdtemp(join(tmpdir(), "shipment-ocr-"));
    const photo = join(folder, "photo" + suffix);
    await writeFile(photo, data, { mode: 0o600 });
    const { stdout } = await run("powershell.exe", [
      "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", ocrCommand,
    ], {
      env: { ...process.env, SHIPMENT_OCR_SCRIPT: resolve(script), SHIPMENT_OCR_INPUT: photo, SHIPMENT_OCR_LANGUAGE: language ?? "", SHIPMENT_OCR_INVOICE: invoice ? "yes" : "" },
      timeout: 15_000, maxBuffer: 2 * 1024 * 1024, windowsHide: true,
    });
    const passes = z.array(resultSchema).min(1).max(3).parse(JSON.parse(stdout.trim()));
    const result = passes[0]!;
    const text = result.text.replace(/[\x00-\x09\x0B\x0C\x0E-\x1F]/g, " ").trim().slice(0, 8_000);
    if (!text) return null;
    return {
      text,
      cmrTotal: invoice ? null : cmrOcrTotal(result.lines.flatMap((line) => line.words)),
      invoiceTable: invoice ? readInvoiceColumns(passes) : null,
    };
  } catch {
    log.warn("Local photo OCR failed; using the photo without OCR evidence");
    return null;
  } finally {
    if (folder) {
      try {
        await rm(join(folder, "photo" + suffix), { force: true });
        await rm(join(folder, "headers.png"), { force: true });
        await rmdir(folder);
      } catch {
        log.warn("Could not remove the temporary OCR input");
      }
    }
  }
}

/** The OCR evidence sent to the model with the photo: located cells first, then the transcript. */
export function photoOcrEvidence(ocr: PhotoOcr | null, kind: ReadKind): string | undefined {
  if (!ocr) return undefined;
  const boxes = kind === "cmr" ? ocr.cmrTotal : null;
  if (boxes) {
    return ["Located CMR total cells:", "Box 11 | Gross kg | " + (boxes.grossKg ?? "unreadable"),
      "Box 12 | Volume m3 | " + (boxes.volumeM3 ?? "unreadable"), "", ocr.text].join("\n");
  }
  const table = kind === "invoice" && ocr.invoiceTable ? JSON.stringify(ocr.invoiceTable) : null;
  return table && table.length <= 7_000
    ? ("Located invoice columns and rows (null = unresolved):\n" + table + "\n\n" + ocr.text).slice(0, 9_000)
    : ocr.text;
}

const sameNumber = (a: number, b: number) => Math.abs(a - b) <= 0.01;
const digits = (code: string) => code.replace(/\D/g, "");

/**
 * After the model read a photo, code checks its reading against the OCR (changes `reading`):
 *   CMR      its own number from the OCR text when the model left it empty or took the delivery note's;
 *            box 11 by position wins over a model that took the volume for the weight; a
 *            disagreement empties the weight for review
 *   invoice  supplier VAT / total weight from the transcript when the model left them empty
 *            (as for a PDF); each table row found by OCR fills the line's empty NC code and
 *            weights, and a value the two read differently is emptied for review
 * Returns the notes for the operator. Also runs without OCR: a CMR still asks to check box 11.
 */
export function applyPhotoOcr(reading: DocumentReading, kind: ReadKind, ocr: PhotoOcr | null): FieldCheck[] {
  const notes: FieldCheck[] = [];
  const boxes = kind === "cmr" ? ocr?.cmrTotal : null;
  const modelGross = reading.totalGrossKg;
  if (boxes?.volumeM3 != null && (boxes.volumeM3 === modelGross || boxes.volumeM3 === boxes.grossKg)) {
    reading.totalGrossKg = null;
  }
  if (boxes?.grossKg != null && boxes.grossKg !== boxes.volumeM3) {
    if (modelGross === null || modelGross === boxes.volumeM3 || Math.abs(modelGross - boxes.grossKg) <= 0.01) {
      reading.totalGrossKg = boxes.grossKg;
      notes.push({ field: "goods", level: "ok", message: "CMR box 11 gross weight read by OCR: " + boxes.grossKg + " kg" });
    } else {
      reading.totalGrossKg = null;
      notes.push({ field: "goods", level: "warning", message: "OCR and AI disagree on the CMR gross weight: check box 11" });
    }
  }
  if (kind === "cmr" && reading.totalGrossKg === null) {
    notes.push({ field: "goods", level: "warning", message: "Verify gross weight in box 11 of the CMR photo" });
  }
  // The CMR's own number from the OCR text, as for a PDF, when the model left it empty or took the delivery note's.
  const own = kind === "cmr" && ocr ? fillCmrNumber(reading, ocr.text) : null;
  if (own) notes.push({ field: "documents", level: "ok", message: `CMR number ${own} found in the CMR photo's text: check it` });
  if (kind !== "invoice" || !ocr) return notes;

  for (const f of fillFromText(reading, "invoice", ocr.text, "the invoice photo")) notes.push({ ...f, level: "ok" });

  // shortcut: rows are matched in order, only when OCR found exactly as many as the model; a photo where
  // OCR splits or merges a row gets no fills (the model's reading stands, the evidence was still sent).
  const rows = ocr.invoiceTable?.items ?? [];
  if (rows.length === 0 || rows.length !== reading.goods.length) return notes;
  const filled: string[] = [];
  reading.goods.forEach((line, i) => {
    const row = rows[i]!;
    const n = i + 1;
    if (row.ncCode) {
      const read = digits(line.ncCode ?? "").slice(0, 8);
      if (read.length < 8 && row.ncCode.startsWith(read)) {
        // Empty, or only the chapter/heading ("6907"): OCR has the full code of the same heading.
        line.ncCode = row.ncCode;
        filled.push(`line ${n} NC code ${row.ncCode}`);
      } else if (!row.ncCode.startsWith(read)) {
        notes.push({ field: "goods", level: "warning", message: `Line ${n}: the AI read NC code ${line.ncCode}, OCR reads ${row.ncCode}: check it` });
        line.ncCode = null;
      }
    }
    for (const [field, label] of [["netKg", "net kg"], ["grossKg", "gross kg"]] as const) {
      const ocrValue = row[field];
      if (ocrValue === null || ocrValue <= 0) continue;
      const read = line[field];
      if (read === null) {
        line[field] = ocrValue;
        filled.push(`line ${n} ${label} ${ocrValue}`);
      } else if (!sameNumber(read, ocrValue)) {
        notes.push({ field: "goods", level: "warning", message: `Line ${n}: the AI read ${read} ${label}, OCR reads ${ocrValue}: check it` });
        line[field] = null;
      }
    }
  });
  if (filled.length > 0) {
    notes.push({ field: "goods", level: "ok", message: `Read from the invoice table by OCR: ${filled.join(", ")} (check it)` });
  }
  return notes;
}
