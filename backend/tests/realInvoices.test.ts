/**
 * tests/realInvoices.test.ts
 *
 * Proves the fixes from the real Craiova / Târgoviște trip (WORKFLOW.md): a PDF holding two invoices
 * is cut into them, the NC key "A" is taken from the priced lines and the footer legend, a postcode
 * before the town is no part of it, and a product-name suffix read as a unit counts as pieces.
 */
import { describe, expect, it } from "vitest";
import { splitAddress } from "../src/modules/shipments/declaration";
import type { DocumentReading } from "../src/modules/shipments/extraction";
import { splitInvoices } from "../src/modules/shipments/extract";
import { invoiceGoods } from "../src/modules/shipments/invoiceGoods";
import { invoiceNcKey } from "../src/modules/shipments/textFallbacks";

const reading = (goods: DocumentReading["goods"]): DocumentReading => ({
  supplier: { name: null, country: null, taxId: null }, goods,
  transport: { plate: null, carrierName: null, carrierCountry: null, carrierCode: null, date: null },
  deliveryAddress: null, document: { number: "26118448", date: null }, totalGrossKg: 126,
});
const line = (description: string, quantity: number, value: number | null, unit: string | null = null) =>
  ({ description, ncCode: null, quantity, unit, netKg: null, grossKg: null, value, currency: "RON" });

describe("a PDF holding several invoices", () => {
  it("is cut into its invoices; a page without a number joins the one before", () => {
    const text = "--- page 1 ---\nINVOICE N° 26118460\nA FR | GX262LW\n--- page 3 ---\nINVOICE N° 26118459\nlines\n--- page 4 ---\nmore lines\n";
    expect(splitInvoices(text).map((p) => [p.number, p.text.includes("more lines")])).toEqual([["26118460", false], ["26118459", true]]);
  });
  it("stays whole with one invoice, or with no number found", () => {
    expect(splitInvoices("--- page 1 ---\nINVOICE N° 26118448\n--- page 2 ---\nPage N° 2\nINVOICE N° 26118448\n")).toHaveLength(1);
    expect(splitInvoices("--- page 1 ---\nRechnung\n--- page 2 ---\nmore\n")).toHaveLength(1);
  });
});

describe("NC key from the invoice's text", () => {
  const text = "A FR | GX257LW | CLEM | 1 | 448,63 | 448,63\nA FR | KBGX262L | Préparation des boules passives | 2\n" +
    "X | PORT | TRANSPORT BY ROAD\n* Légende Code Douanier / Customs code keys : A-> 94 05 42 39 90 / X->";
  it("fills the legend and the key of priced lines the model left without a code", () => {
    const r = reading([line("CLEM", 1, 448.63), line("Préparation", 2, null)]);
    expect(invoiceNcKey(r, text)).toBe("A");
    expect(r.goods.map((g) => g.ncCode)).toEqual(["A", null]);
    expect(invoiceGoods([r]).goods[0]).toMatchObject({ ncCode: "94054239", quantity: 1 });
  });
  it("does nothing without a legend", () => {
    expect(invoiceNcKey(reading([line("CLEM", 1, 448.63)]), "A FR | GX257LW | CLEM | 1 | 448,63 | 448,63")).toBeNull();
  });
});

it("a postcode before the town and the county or country parts are left out", () => {
  expect(splitAddress("str. Mesteacanului, nr. 67, judetul Dolj, 1100 Craiova")).toEqual({ street: "str. Mesteacanului, nr. 67", town: "Craiova", county: "16" });
  expect(splitAddress("Calea Ialomitei nr.5, jud. Dambovita, ROUMANIE (130142), Targoviste")).toMatchObject({ street: "Calea Ialomitei nr.5", town: "Targoviste" });
});

it("a product-name suffix read as the unit (CELESTE/FL) counts as pieces, so the lines group", () => {
  const r = reading([{ ...line("CELESTE/FL", 6, 765.3, "FL"), ncCode: "94054239" }, { ...line("PENELOPE/FC", 5, 305, "FC"), ncCode: "94054239" }]);
  expect(invoiceGoods([r]).goods).toEqual([expect.objectContaining({ unit: "H87", quantity: 11, grossKg: 126, netKg: 126 })]);
});
