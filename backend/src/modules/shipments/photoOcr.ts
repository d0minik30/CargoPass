import { execFile } from "node:child_process";
import { mkdtemp, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import type { RunnerLog } from "../ai/runner";
import { parseAmount } from "./pdfText";

const run = promisify(execFile);
// Force UTF-8 output from Windows PowerShell, which otherwise uses the console code page.
const ocrCommand = Buffer.from([
  "$ErrorActionPreference = 'Stop'",
  "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)",
  "$options = @{ ImagePath = $env:SHIPMENT_OCR_INPUT; Json = $true }",
  "if ($env:SHIPMENT_OCR_LANGUAGE) { $options.Language = $env:SHIPMENT_OCR_LANGUAGE }",
  "& $env:SHIPMENT_OCR_SCRIPT @options",
].join("\n"), "utf16le").toString("base64");
const extensions: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" };

const wordSchema = z.object({
  text: z.string(), x: z.number().nonnegative(), y: z.number().nonnegative(),
  width: z.number().nonnegative(), height: z.number().nonnegative(),
});
const resultSchema = z.object({
  text: z.string(),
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
  script: string | undefined, language: string | undefined, data: Buffer, mediaType: string, log: RunnerLog,
): Promise<{ text: string; cmrTotal: CmrTotal | null } | null> {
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
      env: { ...process.env, SHIPMENT_OCR_SCRIPT: resolve(script), SHIPMENT_OCR_INPUT: photo, SHIPMENT_OCR_LANGUAGE: language ?? "" },
      timeout: 15_000, maxBuffer: 2 * 1024 * 1024, windowsHide: true,
    });
    const result = resultSchema.parse(JSON.parse(stdout.trim()));
    const text = result.text.replace(/[\x00-\x09\x0B\x0C\x0E-\x1F]/g, " ").trim().slice(0, 8_000);
    return text ? { text, cmrTotal: cmrOcrTotal(result.lines.flatMap((line) => line.words)) } : null;
  } catch {
    log.warn("Local photo OCR failed; using the photo without OCR evidence");
    return null;
  } finally {
    if (folder) {
      try {
        await rm(join(folder, "photo" + suffix), { force: true });
        await rmdir(folder);
      } catch {
        log.warn("Could not remove the temporary OCR input");
      }
    }
  }
}
