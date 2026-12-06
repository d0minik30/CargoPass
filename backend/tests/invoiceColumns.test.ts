import { describe, expect, it } from "vitest";
import { readInvoiceColumns, type InvoiceOcrPass } from "../src/modules/shipments/invoiceColumns";

const word = (text: string, x: number, y: number) => ({ text, x, y, height: 10 });
const pass = (words: InvoiceOcrPass["lines"][number]["words"], headerOnly = false): InvoiceOcrPass => ({
  width: 1000, height: 1000, lines: [{ words }], headerOnly,
});

describe("invoice OCR columns", () => {
  it("uses the inverted pass for headers only, preserves NC digits, and reconciles the price", () => {
    const headers = [
      word("Pos", 50, 100), word("Art.-Nr.", 110, 100), word("Bezeichnung", 200, 100),
      word("Zolltarif", 450, 98), word("Menge", 560, 100), word("Einheit", 625, 100),
      word("Nettogewicht", 680, 98), word("Preis", 780, 98), word("Betrag", 870, 100),
    ];
    const data = [
      word("10", 50, 145), word("6205-2RS", 110, 145), word("Lager", 200, 145),
      word("0482", 451, 145), word("1010", 488, 145), word("400", 575, 145), word("Stk", 625, 145),
      word("52,00", 698, 145), word("285", 790, 145), word("1.140,00", 876, 145),
      word("25x52x15", 200, 160), word("Warenwert", 670, 215), word("1.140,00", 876, 215),
    ];
    const second = data.map(w => w.text === "285" ? { ...w, text: "2,85" } : w);
    const result = readInvoiceColumns([pass(data), pass(second), pass([...headers, word("999,00", 698, 145)], true)]);
    expect(result?.items).toMatchObject([{
      position: "10", article: "6205-2RS", description: "Lager 25x52x15", ncCode: "04821010",
      quantity: 400, unit: "Stk", netKg: 52, unitPrice: 2.85, lineTotal: 1140, warnings: [],
    }]);
  });

  it("returns no rows without a recognized table header", () => {
    expect(readInvoiceColumns([pass([word("Total", 80, 105), word("640", 700, 105)])])).toBeNull();
  });

  it("reads a Value column, and leaves a 9,800-style amount unresolved instead of guessing", () => {
    const rows = [
      word("Pos.", 50, 100), word("Description", 120, 100), word("NC", 400, 100), word("code", 425, 100),
      word("Net", 520, 100), word("kg", 550, 100), word("Gross", 620, 100), word("kg", 665, 100),
      word("Value", 760, 100), word("lei", 800, 100),
      word("1", 50, 140), word("Tiles", 120, 140), word("69072100", 400, 140), word("720", 520, 140), word("740", 620, 140), word("9,800", 760, 140),
    ];
    expect(readInvoiceColumns([pass(rows)])?.items).toMatchObject([{
      ncCode: "69072100", netKg: 720, grossKg: 740, lineTotal: null, warnings: ["Check lineTotal."],
    }]);
  });
});

