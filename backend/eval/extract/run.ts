/**
 * eval/extract/run.ts — npm run ai:accuracy
 *
 * What: runs the real "shipment-extract" task (the provider in backend/.env: LM Studio, Claude or
 *       mock) on every sample in cases.json and prints, per field, right / empty / wrong, then a
 *       total per sample and overall. PDFs go through the same text reader as the app; photos
 *       through the same local OCR (PHOTO_OCR_SCRIPT in backend/.env, Windows) and its checks.
 * Why:  before a demo, or after changing the model or the prompt, see what it reads well and
 *       where it fails. "empty" is safe (the operator fills it); "wrong" is what to fix.
 * Run:  cd backend && npm run ai:accuracy            (all samples)
 *       npm run ai:accuracy -- --case PDF            (samples whose name contains "PDF")
 *       npm run ai:accuracy -- --all                 (also print the right fields)
 *       npm run ai:accuracy -- --raw                 (validated model output, no code corrections or derived fields)
 *       npm run ai:accuracy -- --local               (only your own samples in eval/extract/local/)
 *       npm run ai:accuracy -- --real                (only Robi's real papers in eval/extract/real/)
 *       Your own samples (real papers): eval/extract/local/cases.json, same format, file paths
 *       relative to local/. That folder is gitignored: real papers never go into the repo.
 * Exit code 1 when any field is wrong or a call fails. Never prints keys.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loadConfig } from "../../src/config/env";
import { createAiProvider } from "../../src/modules/ai/providers";
import { runTask } from "../../src/modules/ai/runner";
import { shipmentExtractTask } from "../../src/modules/ai/tasks/shipmentExtract";
import { matchBorderCrossing } from "../../src/modules/shipments/borderCrossing";
import { documentReadingSchema, vatCountry } from "../../src/modules/shipments/extraction";
import { invoiceGoods } from "../../src/modules/shipments/invoiceGoods";
import { pdfText } from "../../src/modules/shipments/pdfText";
import { applyPhotoOcr, photoOcrEvidence, readPhotoOcr } from "../../src/modules/shipments/photoOcr";
import { fillFromText } from "../../src/modules/shipments/textFallbacks";
import { scoreReading, tally, type FieldScore } from "./score";

interface Case {
  name: string;
  kind: "invoice" | "cmr" | "aviz" | "request";
  image?: string;
  pdf?: string;
  text?: string;
  expected: Record<string, unknown>;
  /** The folder its files are in (set when loaded). */
  dir?: string;
}

const here = __dirname;
const args = process.argv.slice(2);
const only = args.includes("--case") ? args[args.indexOf("--case") + 1] ?? "" : "";
const showAll = args.includes("--all");
const rawOnly = args.includes("--raw");
const localOnly = args.includes("--local");
const realOnly = args.includes("--real");
const LOCAL = join(here, "local");
/** Robi's real case papers, committed with the team's agreement until the demo (WORKFLOW.md §0). */
const REAL = join(here, "real");

const loadCases = (dir: string, file = "cases.json"): Case[] =>
  (JSON.parse(readFileSync(join(dir, file), "utf8")) as { cases: Case[] }).cases.map((c) => ({ ...c, dir }));
const silent = { info: () => {}, warn: () => {} };

const IMAGE_TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

async function input(c: Case): Promise<{ imageBase64: string } | { text: string }> {
  const dir = c.dir ?? here;
  if (c.image) return { imageBase64: readFileSync(join(dir, c.image)).toString("base64") };
  if (c.pdf) {
    const { text } = await pdfText(readFileSync(join(dir, c.pdf)));
    if (text === "") throw new Error("the PDF has no text");
    return { text };
  }
  return { text: readFileSync(join(dir, c.text!), "utf8") };
}

const show = (v: unknown): string => (v === undefined ? "-" : JSON.stringify(v));

async function main(): Promise<void> {
  const config = loadConfig();
  const provider = createAiProvider(config.ai);
  const local = existsSync(join(LOCAL, "cases.json")) ? loadCases(LOCAL) : [];
  const real = existsSync(join(REAL, "cases.json")) ? loadCases(REAL) : [];
  if (localOnly && local.length === 0) throw new Error("no eval/extract/local/cases.json: see the example in eval/extract/README.md");
  const cases = localOnly ? local : realOnly ? real : [...loadCases(here), ...loadCases(here, "case-02.json"), ...real, ...local];
  const picked = cases.filter((c) => c.name.toLowerCase().includes(only.toLowerCase()));
  if (picked.length === 0) throw new Error("No samples match --case");
  // Keep the same request and retry policy, but bypass the task's output transform in raw mode.
  const task = rawOnly ? { ...shipmentExtractTask, outputSchema: () => documentReadingSchema } : shipmentExtractTask;
  console.log(rawOnly ? "Mode: raw model reading (no transforms, fills or derived fields)" : "Mode: app reading (with code corrections and derived fields)");
  const ocrOn = Boolean(config.photoOcrScript) && process.platform === "win32";
  console.log(`Reading ${picked.length} sample(s) with ${provider.name} (${provider.model}), photo OCR ${ocrOn ? "on" : "off"}\n`);

  const all: FieldScore[] = [];
  let failed = 0;
  for (const c of picked) {
    let scores: FieldScore[];
    const started = Date.now();
    try {
      const sent = await input(c);
      // A photo gets the app's local OCR evidence, when this machine has it set up.
      const ocr = "imageBase64" in sent && c.image
        ? await readPhotoOcr(config.photoOcrScript, config.photoOcrLanguage, Buffer.from(sent.imageBase64, "base64"),
          IMAGE_TYPES[c.image.slice(c.image.lastIndexOf(".")).toLowerCase()] ?? "", silent, c.kind === "invoice")
        : null;
      const ocrEvidence = photoOcrEvidence(ocr, c.kind);
      const { output } = await runTask(provider, task, { kind: c.kind, ...sent, ...(ocrEvidence ? { ocrEvidence } : {}) }, silent);
      const reading = documentReadingSchema.parse(output);
      if (rawOnly) {
        const expected = Object.fromEntries(Object.entries(c.expected).filter(([path]) => !path.startsWith("@")));
        scores = scoreReading(expected, reading);
      } else {
        // As the app does: code fills what the model left empty and the text says plainly
        // (weight, VAT numbers, e-mail plates...). Scored as the app delivers it.
        if ("text" in sent) fillFromText(reading, c.kind, sent.text, c.name);
        else applyPhotoOcr(reading, c.kind, ocr);
        const forRows = reading;
        const border = matchBorderCrossing(reading.borderCrossing);
        const derived = {
          rows: forRows.goods.length > 0 ? invoiceGoods([forRows]).goods : [],
          border: border.kind === "found" ? border.code : border.kind === "ambiguous" ? `one of ${border.codes.join(", ")}` : null,
          // The supplier's country as the merge sets it: read, else from the VAT number.
          supplierCountry: reading.supplier.country ?? vatCountry(reading.supplier.taxId),
        };
        scores = scoreReading(c.expected, reading, derived);
      }
    } catch (error) {
      failed++;
      console.log(`✗ ${c.name}: ${error instanceof Error ? error.message : String(error)}\n`);
      continue;
    }
    const t = tally(scores);
    console.log(`${c.name}  (${((Date.now() - started) / 1000).toFixed(1)} s): ${t.right} right, ${t.empty} empty, ${t.wrong} wrong`);
    for (const s of scores) {
      if (s.verdict === "right" && !showAll) continue;
      console.log(`  ${s.verdict.padEnd(5)}  ${s.path.padEnd(24)} expected ${show(s.expected)}, read ${show(s.actual)}`);
    }
    console.log("");
    all.push(...scores);
  }

  const t = tally(all);
  const total = all.length || 1;
  console.log(`All: ${t.right}/${all.length} right (${Math.round((t.right / total) * 100)}%), ${t.empty} empty, ${t.wrong} wrong${failed ? `, ${failed} sample(s) failed` : ""}`);
  process.exitCode = t.wrong > 0 || failed > 0 || (rawOnly && t.empty > 0) ? 1 : 0;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
