/**
 * tests/testCases.test.ts: the test documents in docs/etransport/test-cases are consistent:
 * every expected XML passes ANAF's XSD + Schematron, every expected.json adds up, and the XML
 * carries the same numbers as expected.json. Fix the data, not this test, when it fails.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { validateDeclaration } from "../src/modules/anaf/validator";

const ROOT = join(__dirname, "../../docs/etransport/test-cases");

interface Line { cn_code: string | null; quantity: number | null; amount: number; goods: boolean }
interface Invoice { number: string; deliver_to: string; printed_total: number; printed_total_kg: number; lines: Line[] }
interface NotifLine { cn_code: string; quantity: number; unit: string; net_kg: number; gross_kg: number; value_lei: number }
interface Notification { file: string; deliver_to: string; lines: NotifLine[] }
interface Expected {
  rate: { ron: number };
  on_paper: { invoices: Invoice[] };
  declarationNeeded: boolean;
  expected_error?: string;
  notifications: Notification[];
}

const cases = readdirSync(ROOT, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);
const load = (c: string): Expected => JSON.parse(readFileSync(join(ROOT, c, "expected.json"), "utf8"));
const round2 = (n: number) => Math.round(n * 100) / 100;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** The attributes of every <bunuriTransportate> in an XML, in order. */
function goodsLines(xml: string): Record<string, string>[] {
  return [...xml.matchAll(/<bunuriTransportate\s([^>]*?)\/>/g)].map((m) =>
    Object.fromEntries([...(m[1] ?? "").matchAll(/(\w+)="([^"]*)"/g)].map((a) => [a[1], a[2]])),
  );
}

describe("test cases", () => {
  it("has the six cases", () => {
    expect(cases).toHaveLength(6);
  });

  describe.each(cases)("%s", (c) => {
    const exp = load(c);
    const xmlFiles = readdirSync(join(ROOT, c)).filter((f) => f.endsWith(".xml"));

    it("has one XML per notification and none when no declaration is due", () => {
      expect(xmlFiles.sort()).toEqual(exp.notifications.map((n) => n.file).sort());
      if (!exp.declarationNeeded || exp.expected_error) expect(xmlFiles).toHaveLength(0);
    });

    it("prints invoice totals that match their goods lines, unless that is the planted error", () => {
      for (const inv of exp.on_paper.invoices) {
        const linesTotal = round2(sum(inv.lines.map((l) => l.amount)));
        if (exp.expected_error) continue;
        expect(linesTotal, inv.number).toBe(inv.printed_total);
      }
      if (exp.expected_error) {
        const off = exp.on_paper.invoices.some((i) => round2(sum(i.lines.map((l) => l.amount))) !== i.printed_total);
        expect(off).toBe(true);
      }
    });

    it.each(exp.notifications.map((n) => [n.file, n] as const))("%s adds up and passes ANAF's rules", async (_f, n) => {
      const invoices = exp.on_paper.invoices.filter((i) => i.deliver_to === n.deliver_to);
      const goods = invoices.flatMap((i) => i.lines.filter((l) => l.goods));
      const byCn = (cn: string) => goods.filter((l) => l.cn_code?.slice(0, cn.length) === cn);

      expect(sum(n.lines.map((l) => byCn(l.cn_code).length))).toBe(goods.length); // every goods line lands once
      for (const l of n.lines) {
        expect(l.quantity, l.cn_code).toBe(sum(byCn(l.cn_code).map((g) => g.quantity ?? 0)));
        expect(l.value_lei, l.cn_code).toBe(round2(sum(byCn(l.cn_code).map((g) => g.amount)) * exp.rate.ron));
        expect(l.gross_kg).toBeGreaterThanOrEqual(l.net_kg);
      }
      expect(round2(sum(n.lines.map((l) => l.gross_kg)))).toBe(round2(sum(invoices.map((i) => i.printed_total_kg))));

      const xml = readFileSync(join(ROOT, c, n.file), "utf8");
      const result = await validateDeclaration(xml);
      expect(result.schemaErrors).toEqual([]);
      expect(result.ruleErrors).toEqual([]);
      expect(
        goodsLines(xml).map((g) => [
          g.codTarifar,
          Number(g.cantitate),
          g.codUnitateMasura,
          Number(g.greutateNeta),
          Number(g.greutateBruta),
          Number(g.valoareLeiFaraTva),
        ]),
      ).toEqual(n.lines.map((l) => [l.cn_code, l.quantity, l.unit, l.net_kg, l.gross_kg, l.value_lei]));
    });

    it("lists only documents that exist", () => {
      const docs: string[] = (load(c) as unknown as { documents: string[] }).documents;
      for (const d of docs) expect(existsSync(join(ROOT, c, d)), d).toBe(true);
    });
  });
});
