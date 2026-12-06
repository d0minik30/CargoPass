import { execFile } from "node:child_process";
import { mkdtemp, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import type { RunnerLog } from "../ai/runner";
import { readInvoiceColumns } from "./invoiceColumns";
import { parseAmount } from "./pdfText";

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
): Promise<{ text: string; cmrTotal: CmrTotal | null; invoiceEvidence?: string } | null> {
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
    const table = invoice ? readInvoiceColumns(passes) : null;
    const serialized = table ? JSON.stringify(table) : null;
    return {
      text,
      cmrTotal: invoice ? null : cmrOcrTotal(result.lines.flatMap((line) => line.words)),
      ...(serialized && serialized.length <= 7_000 ? { invoiceEvidence: serialized } : {}),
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
