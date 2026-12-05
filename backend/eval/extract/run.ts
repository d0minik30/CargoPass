/**
 * eval/extract/run.ts — npm run ai:accuracy
 *
 * What: runs the real "shipment-extract" task (the provider in backend/.env: LM Studio, Claude or
 *       mock) on every sample in cases.json and prints, per field, right / empty / wrong, then a
 *       total per sample and overall. PDFs go through the same text reader as the app.
 * Why:  before a demo, or after changing the model or the prompt, see what it reads well and
 *       where it fails. "empty" is safe (the operator fills it); "wrong" is what to fix.
 * Run:  cd backend && npm run ai:accuracy            (all samples)
 *       npm run ai:accuracy -- --case PDF            (samples whose name contains "PDF")
 *       npm run ai:accuracy -- --all                 (also print the right fields)
 * Exit code 1 when any field is wrong or a call fails. Never prints keys.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadConfig } from "../../src/config/env";
import { createAiProvider } from "../../src/modules/ai/providers";
import { runTask } from "../../src/modules/ai/runner";
import { shipmentExtractTask } from "../../src/modules/ai/tasks/shipmentExtract";
import { matchBorderCrossing } from "../../src/modules/shipments/borderCrossing";
import { documentReadingSchema, vatCountry } from "../../src/modules/shipments/extraction";
import { invoiceGoods } from "../../src/modules/shipments/invoiceGoods";
import { pdfText } from "../../src/modules/shipments/pdfText";
import { scoreReading, tally, type FieldScore } from "./score";

interface Case {
  name: string;
  kind: "invoice" | "cmr" | "aviz" | "request";
  image?: string;
  pdf?: string;
  text?: string;
  expected: Record<string, unknown>;
}

const here = __dirname;
const args = process.argv.slice(2);
const only = args.includes("--case") ? args[args.indexOf("--case") + 1] ?? "" : "";
const showAll = args.includes("--all");
const silent = { info: () => {}, warn: () => {} };

async function input(c: Case): Promise<{ imageBase64: string } | { text: string }> {
  if (c.image) return { imageBase64: readFileSync(join(here, c.image)).toString("base64") };
  if (c.pdf) {
    const { text } = await pdfText(readFileSync(join(here, c.pdf)));
    if (text === "") throw new Error("the PDF has no text");
    return { text };
  }
  return { text: readFileSync(join(here, c.text!), "utf8") };
}

const show = (v: unknown): string => (v === undefined ? "-" : JSON.stringify(v));

async function main(): Promise<void> {
  const config = loadConfig();
  const provider = createAiProvider(config.ai);
  const { cases } = JSON.parse(readFileSync(join(here, "cases.json"), "utf8")) as { cases: Case[] };
  const picked = cases.filter((c) => c.name.toLowerCase().includes(only.toLowerCase()));
  console.log(`Reading ${picked.length} sample(s) with ${provider.name} (${provider.model})\n`);

  const all: FieldScore[] = [];
  let failed = 0;
  for (const c of picked) {
    let scores: FieldScore[];
    const started = Date.now();
    try {
      const { output } = await runTask(provider, shipmentExtractTask, { kind: c.kind, ...(await input(c)) }, silent);
      const reading = documentReadingSchema.parse(output);
      const border = matchBorderCrossing(reading.borderCrossing);
      const derived = {
        rows: reading.goods.length > 0 ? invoiceGoods([reading]).goods : [],
        border: border.kind === "found" ? border.code : border.kind === "ambiguous" ? `one of ${border.codes.join(", ")}` : null,
        // The supplier's country as the merge sets it: read, else from the VAT number.
        supplierCountry: reading.supplier.country ?? vatCountry(reading.supplier.taxId),
      };
      scores = scoreReading(c.expected, reading, derived);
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
  process.exitCode = t.wrong > 0 || failed > 0 ? 1 : 0;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
