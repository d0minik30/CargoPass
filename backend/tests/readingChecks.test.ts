/**
 * tests/readingChecks.test.ts
 *
 * Proves the code-side fixes from Roby's accuracy run (2026-12-05): the PDF text keeps its table
 * columns; a legend entry copied onto a line is kept only when the legend agrees; quantity ×
 * unit price must give the line value; a line without a currency is never taken as lei; the
 * supplier's country comes from the VAT number when none was read. And from the real case:
 * terms pages are not sent, code finds a total weight the model missed, a VAT number in the wrong
 * format is not used, a supplier that is the buyer is flagged.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { scoreField } from "../eval/extract/score";
import { applyReadings, vatCountry, vatLooksValid, type DocumentReading } from "../src/modules/shipments/extraction";
import { invoiceGoods } from "../src/modules/shipments/invoiceGoods";
import { isTermsPage, layoutLines, parseAmount, pdfText, totalWeight } from "../src/modules/shipments/pdfText";
import type { Shipment } from "../src/modules/shipments/shipments.types";

type Line = DocumentReading["goods"][number];
const line = (description: string, ncCode: string | null, extra: Partial<Line> = {}): Line => ({
  description, ncCode, quantity: 40, unit: "PCS", netKg: null, grossKg: null, value: 1104.32, currency: "RON", ...extra,
});
const invoice = (goods: Line[], extra: Partial<DocumentReading> = {}): DocumentReading => ({
  supplier: { name: "Atelier Test SARL", country: "FR", taxId: "FR00999999999" },
  goods,
  transport: { plate: null, carrierName: null, carrierCountry: null, carrierCode: null, date: null },
  deliveryAddress: null,
  document: { number: "FA-1", date: "2026-12-01" },
  totalGrossKg: null,
  totalValue: null,
  ncLegend: [{ key: "A", code: "9405 11 40 90" }, { key: "B", code: "8504 40 83 00" }],
  ...extra,
});
const messages = (goods: Line[], extra: Partial<DocumentReading> = {}) => invoiceGoods([invoice(goods, extra)]).warnings.map((w) => w.message);

describe("PDF text keeps the table's columns", () => {
  const item = (str: string, x: number, y: number, width: number) => ({ str, transform: [9, 0, 0, 9, x, y], width, height: 9 });

  it("puts \" | \" between columns and a space between words, one line per printed line", () => {
    expect(layoutLines([
      item("LUN-40", 40, 684, 30), item("A", 280, 684, 6), item("40", 320, 684, 10),
      item("27,608", 370, 684, 28), item("1 104,32", 440, 684, 36),
      item("Poids", 40, 530, 24), item("total : 640,00 Kg", 66.5, 530.4, 70),
    ])).toEqual(["LUN-40 | A | 40 | 27,608 | 1 104,32", "Poids total : 640,00 Kg"]);
  });

  it("the French fixture: quantity, unit price and line total stay apart; the total weight keeps its label", async () => {
    const { text } = await pdfText(readFileSync(join(__dirname, "../eval/extract/invoice-lumiere.pdf")));
    expect(text).toContain("LUN-40 | Suspension LUNA laiton | A | 40 | 27,608 | 1 104,32");
    expect(text).toContain("Poids total : 640,00 Kg");
    expect(text).toContain("A -> 9405 11 40 90 ; B -> 8504 40 83 00");
  });
});

describe("a legend entry copied onto a line", () => {
  it("is kept when the legend says the same: two codes, two rows", () => {
    const r = invoiceGoods([invoice([
      line("Suspension", "A -> 9405114090"),
      line("Applique", "A -> 9405 11 40 90", { value: 812.5, quantity: 25 }),
      line("Driver", "B", { value: 540, quantity: 60 }),
    ])]);
    expect(r.goods.map((g) => [g.ncCode, g.quantity])).toEqual([["94051140", 65], ["85044083", 60]]);
    expect(r.warnings.map((w) => w.message)).toContain("NC codes of 3 lines taken from the invoice's legend");
  });

  it("is not used when it conflicts with the legend or the key is not in it", () => {
    const r = invoiceGoods([invoice([line("Suspension", "A -> 8504408300"), line("Lamp", "C -> 9405114090")])]);
    expect(r.goods.map((g) => g.ncCode)).toEqual([null, null]);
    expect(r.warnings.map((w) => w.message)).toContain('NC code "A -> 8504408300", "C -> 9405114090" does not match the invoice\'s legend: enter the NC code');
  });
});

describe("quantity × unit price = line value", () => {
  it("a misread quantity is a warning", () => {
    expect(messages([line("Suspension LUNA", "A", { quantity: 1, unitPrice: 27.608 })])).toContain(
      'Quantity × unit price is not the line value on "Suspension LUNA": check the quantity, the price or a discount',
    );
  });

  it("rounding, a missing unit price (older readings) and a right line are fine", () => {
    const ok = [line("Right", "A", { unitPrice: 27.608 }), line("Rounded", "A", { quantity: 3, unitPrice: 0.333, value: 1 }), line("Old", "A")];
    expect(messages(ok).some((m) => m.startsWith("Quantity ×"))).toBe(false);
  });
});

describe("currency", () => {
  it("a line without a currency is not taken as lei: no value, a warning", () => {
    const r = invoiceGoods([invoice([line("Suspension", "A", { currency: null })])]);
    expect(r.goods[0]!.valueLei).toBeNull();
    expect(r.warnings.map((w) => w.message)).toContain("No currency read for some lines: check the invoice's currency and enter the lei value");
  });

  it("RON and LEI are lei", () => {
    const r = invoiceGoods([invoice([line("A", "A", { currency: "LEI" }), line("B", "B", { currency: "ron", value: 1, quantity: 1 })])]);
    expect(r.goods.map((g) => g.valueLei)).toEqual([1104.32, 1]);
  });
});

describe("supplier country from the VAT number", () => {
  it("reads EU prefixes only (Greece = EL)", () => {
    expect(["DE287451903", "FR 00999999999", "ATU12345678", "EL123456789", "US12345", "12345678", null].map(vatCountry))
      .toEqual(["DE", "FR", "AT", "EL", null, null, null]);
  });

  const shipment = (): Shipment => ({
    goods: [], transport: { plate: null, carrierName: null, carrierCountry: null, date: null },
    partner: { name: null, country: null, taxId: null }, route: {}, documents: [], checks: [], audit: [],
  }) as unknown as Shipment;
  const read = (supplier: DocumentReading["supplier"]) => {
    const s = shipment();
    const warnings = applyReadings(s, [{ documentId: "d1", kind: "invoice", reading: invoice([], { supplier }) }]);
    return { country: s.partner.country, warnings: warnings.filter((w) => w.field === "partner.country") };
  };

  it("fills an empty country, as an ok note", () => {
    expect(read({ name: "Fliesen Weber GmbH", country: null, taxId: "DE287451903" })).toEqual({
      country: "DE", warnings: [{ field: "partner.country", level: "ok", message: "Supplier country DE taken from the VAT number" }],
    });
  });

  it("keeps a country that was read; a different prefix is a warning", () => {
    expect(read({ name: "X", country: "AT", taxId: "DE287451903" })).toEqual({
      country: "AT", warnings: [{ field: "partner.country", level: "warning", message: "Supplier country AT, but the VAT number starts with DE: check it" }],
    });
    expect(read({ name: "X", country: "DE", taxId: "DE287451903" }).warnings).toEqual([]);
  });
});

describe("from the real case (Qwen run, 2026-12-05)", () => {
  it("a general-terms page is not sent; a page with amounts always is", () => {
    expect(isTermsPage("GENERAL TERMS AND CONDITIONS\nARTICLE 9 ... articles 1,226 and 1,152 ... 20% penalty")).toBe(true);
    expect(isTermsPage("Conditions générales de vente\nTotal HT : 2 456,82 EUR")).toBe(false);
    expect(isTermsPage("INVOICE N° 1\nYUMMY | 2 | 552,16 | 1 104,32")).toBe(false);
  });

  it("numbers in every European style", () => {
    expect(["640,00", "1 240,50", "1.240,50", "1,240.50", "552.16", "1.240", "640"].map(parseAmount))
      .toEqual([640, 1240.5, 1240.5, 1240.5, 552.16, 1240, 640]);
  });

  it("finds the total weight in a packing note; two different weights are not guessed", () => {
    expect(totalWeight("Colisage BL N°1 :\n7 elements\nPoids total : 126,00 Kg\nTOTAL | 5 033,39")).toBe(126);
    expect(totalWeight("Gesamtgewicht: 1.240,5 kg")).toBe(1240.5);
    // Other EU languages (Roby's multilingual mock invoices).
    for (const [line, kg] of [
      ["Bruttó tömeg: 1559,00 kg", 1559], ["Peso lordo: 2009,00 kg", 2009], ["Masa brutto: 1121,00 kg", 1121],
      ["Peso bruto: 404,00 kg", 404], ["Brutogewicht: 1.460,00 kg", 1460], ["Bruttovikt: 6 102,00 kg", 6102],
      ["Hrubá hmotnost: 194,20 kg", 194.2],
    ] as const) expect(totalWeight(`${line} | Total | 1 000,00 EUR`)).toBe(kg);
    expect(totalWeight("Poids total : 36,00 Kg ... Poids total : 640,00 Kg")).toBeNull();
    expect(totalWeight("col.n1 et n2 carton de 42x38x21=1kg chacun")).toBeNull();
  });

  it("the real invoices: terms pages left out, weights found", async () => {
    for (const [file, kg] of [["invoice-26118448.pdf", 126], ["invoice-26118460.pdf", 36]] as const) {
      const { text } = await pdfText(readFileSync(join(__dirname, "../eval/extract/real", file)));
      expect(text).not.toMatch(/GENERAL TERMS/);
      expect(totalWeight(text)).toBe(kg);
    }
  });

  it("checks the VAT number's format for its country", () => {
    expect(["FR94343829784", "FR 94 343 829 784", "DE287451903", "ATU12345678", "RO15272984", "NL123456789B01", "343829784"].map(vatLooksValid))
      .toEqual([true, true, true, true, true, true, true]);
    expect(["FR34382978400010", "RO27304389XX", "DE12345"].map(vatLooksValid)).toEqual([false, false, false]);
  });

  const shipment = (): Shipment => ({
    goods: [], transport: { plate: null, carrierName: null, carrierCountry: null, date: null },
    partner: { name: null, country: null, taxId: null }, route: {}, documents: [], checks: [], audit: [],
  }) as unknown as Shipment;
  const read = (extra: Partial<DocumentReading>) => {
    const s = shipment();
    const warnings = applyReadings(s, [{ documentId: "d1", kind: "invoice", reading: invoice([], extra) }]);
    return { partner: s.partner, messages: warnings.filter((w) => w.field.startsWith("partner")).map((w) => w.message) };
  };

  it("a VAT number in the wrong format (a SIRET) is not used, with a warning", () => {
    const r = read({ supplier: { name: "Blachere Illumination SAS", country: "FR", taxId: "FR34382978400010" } });
    expect(r.partner.taxId).toBeNull();
    expect(r.messages).toContain('"FR34382978400010" is not a VAT number of that country: enter the supplier\'s VAT number');
  });

  it("a supplier that is the invoice's buyer is flagged", () => {
    const r = read({
      supplier: { name: "Blachere Illumination Romania SRL", country: "RO", taxId: "RO27304389XX" },
      buyer: { name: "BLACHERE ILLUMINATION ROMANIA SRL", taxId: "RO27304389XX" },
    });
    expect(r.messages).toContain("The supplier read is the invoice's buyer: enter the company that issued the invoice");
    expect(read({ buyer: { name: "Demo Import SRL", taxId: "RO123" } }).messages).toEqual([]);
  });

  it("the accuracy test accepts any of several right answers", () => {
    expect(scoreField(["A", "9405423990"], "94 05 42 39 90")).toBe("right");
    expect(scoreField(["A", "9405423990"], "A")).toBe("right");
    expect(scoreField(["A", "9405423990"], "8504408300")).toBe("wrong");
    expect(scoreField(["A", "9405423990"], null)).toBe("empty");
  });
});
