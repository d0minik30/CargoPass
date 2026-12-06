/**
 * tests/invoiceGoods.test.ts
 *
 * Proves the invoice → ANAF rows rules (docs/etransport/WORKFLOW.md stage 3-4), with the
 * shape of the real case (French lighting invoice, NC key "A" + footer legend, one total weight):
 * legend lookup, grouped rows, a gross total shared by net weight, net = gross, the lines-vs-total check, a free
 * line left out; and in applyReadings: pages of one invoice merge, several invoices go to the same rows (phase 2).
 */
import { describe, expect, it } from "vitest";
import { applyReadings, type DocumentReading } from "../src/modules/shipments/extraction";
import { invoiceGoods } from "../src/modules/shipments/invoiceGoods";
import type { Shipment } from "../src/modules/shipments/shipments.types";

type Line = DocumentReading["goods"][number];
const line = (description: string, ncCode: string | null, quantity: number, value: number, extra: Partial<Line> = {}): Line => ({
  description, ncCode, quantity, unit: "PCS", netKg: null, grossKg: null, value, currency: "RON", ...extra,
});
const invoice = (goods: Line[], extra: Partial<DocumentReading> = {}): DocumentReading => ({
  supplier: { name: "Lumieres Test SAS", country: "FR", taxId: "FR12345678901" },
  goods,
  transport: { plate: null, carrierName: null, carrierCountry: null, carrierCode: null, date: null },
  deliveryAddress: "Str. Exemplu 10, Craiova",
  document: { number: "26118460", date: "2026-11-25" },
  totalGrossKg: 640,
  totalValue: null,
  ncLegend: [{ key: "A", code: "94 05 42 39 90" }],
  ...extra,
});
const messages = (r: ReturnType<typeof invoiceGoods>) => r.warnings.map((w) => w.message);

describe("invoice lines → ANAF rows", () => {
  it("takes each row's gross weight from the CMR row with the same NC code; kg lines get quantity = net (TEST-CMR-26-01)", () => {
    const cmrRow = (description: string, ncCode: string, grossKg: number): Line => ({
      description, ncCode, quantity: 1, unit: "XCT", netKg: null, grossKg, value: null, currency: null,
    });
    const r = invoiceGoods(
      [invoice([
        line("rideau lumineux à LED", "9405423990", 2, 249.54, { unit: null }),
        line("support de montage en aluminium", "7616999099", 7, 243.67, { quantity: null, unit: "kg", netKg: 7 }),
      ], { totalGrossKg: 19.21, ncLegend: [] })],
      19.21,
      [cmrRow("rideau lumineux à LED", "9405423990", 11.67), cmrRow("support de montage en aluminium", "7616999099", 7.54)],
    );
    expect(r.goods.map((g) => [g.ncCode, g.quantity, g.unit, g.netKg, g.grossKg])).toEqual([
      ["94054239", 2, "H87", 11.67, 11.67],
      ["76169990", 7, "KGM", 7, 7.54],
    ]);
    expect(messages(r)).toContain("Gross weight of 2 lines taken from the CMR's rows: check it");
    expect(messages(r).some((m) => m.includes("no net weight for every row"))).toBe(false);
  });

  it("a line in metres with no quantity read gets value ÷ unit price; an unclean division stays empty (TEST-INV-26-02)", () => {
    const r = invoiceGoods(
      [invoice([
        line("câble prolongateur isolé", "8544429090", 10, 48.9, { quantity: null, unit: "m", unitPrice: 4.89 }),
        line("cadre de support en acier", "7326909890", 2, 188.38, { unit: "pièce", unitPrice: 94.19 }),
        line("ruban LED", "9405423990", 1, 50, { quantity: null, unit: "m", unitPrice: 3 }), // 16.666…: not a clean quantity
      ], { totalGrossKg: null, ncLegend: [] })],
      null,
    );
    expect(r.goods.map((g) => [g.ncCode, g.quantity, g.unit])).toEqual([
      ["85444290", 10, "MTR"], // ANAF unit code for metres
      ["73269098", 2, "H87"],
      ["94054239", null, "MTR"],
    ]);
    expect(messages(r)).toContain("Quantity of 1 line worked out from the line value ÷ unit price: check it");
  });

  it("names each row from its NC code + the sizes on the invoice (case 02)", () => {
    const r = invoiceGoods([invoice([
      line("Rillenkugellager 6205-2RS, 25x52x15", "84821010", 400, 1140),
      line("Sechskantschraube DIN 933 M12x60 8.8 verzinkt, Paket à", "73181595", 120, 768),
      line("Sechskantschraube DIN 933 M10x40 8.8 verzinkt, Paket à", "73181595", 80, 328),
      line("Blacha stalowa ocynkowana 1,0 mm", "72104900", 10, 10),
    ])]);
    expect(r.goods.map((g) => g.description)).toEqual([
      "RULMENTI CU BILE 6205-2RS 25X52X15",
      "SURUBURI SI BULOANE DIN 933", // sizes that differ between the grouped lines are left out
      "TABLA DE OTEL ZINCATA 1,0 MM",
    ]);
    expect(r.warnings).toContainEqual({ field: "goods", level: "ok", message: "Goods names in Romanian from the NC code and the sizes on the invoice: check them" });
  });

  it("keeps the invoice's text and asks for the Romanian name when the NC code is not in the table", () => {
    const r = invoiceGoods([invoice([line("Hook set", "01061900", 5, 10)])]);
    expect(r.goods[0]?.description).toBe("Hook set");
    expect(messages(r)).toContain("No Romanian name known for NC 01061900: the invoice's text is used, write the goods name in Romanian");
    expect(messages(r)).not.toContain("Goods names in Romanian from the NC code and the sizes on the invoice: check them");
  });

  it("looks NC keys up in the legend, cuts to 8 digits, groups, puts the total weight on the one row", () => {
    const r = invoiceGoods([invoice([line("LED star 60 cm", "A", 24, 10000), line("LED garland 10 m", "A", 20, 12000.5), line("LED tree", "A", 4, 6000)], { totalValue: 28000.5 })]);
    expect(r.goods).toEqual([
      { description: "CORPURI DE ILUMINAT ELECTRICE CU LED", ncCode: "94054239", quantity: 48, unit: "H87", netKg: 640, grossKg: 640, valueLei: 28000.5 },
    ]);
    expect(messages(r)).toEqual([
      "NC codes of 3 lines taken from the invoice's legend",
      "10-digit NC codes cut to 8 digits (ANAF takes 4, 6 or 8)",
      "Goods names in Romanian from the NC code and the sizes on the invoice: check them",
      "3 invoice lines grouped into 1 row by NC code",
    ]);
  });

  it("keeps a document total out of multiple goods rows even when their prices are known", () => {
    const r = invoiceGoods([invoice([
      line("Bearing", "84821010", 400, 1140),
      line("Screws M12", "73181595", 120, 768),
      line("Screws M10", "73181595", 80, 328),
    ])]);
    expect(r.goods.map(({ ncCode, quantity, netKg, grossKg }) => [ncCode, quantity, netKg, grossKg])).toEqual([
      ["84821010", 400, null, null], ["73181595", 200, null, null],
    ]);
    expect(messages(r)).toContain("The document gives only a total gross weight (640 kg) and no net weight for every row: enter each row's gross weight from the CMR");
  });

  it("shares a gross total across the rows by net weight, adding up to the total exactly (case 02)", () => {
    const r = invoiceGoods([invoice([
      line("Bearing", "84821010", 400, 1140, { netKg: 52 }),
      line("Screws M12", "73181595", 120, 768, { netKg: 384 }),
      line("Screws M10", "73181595", 80, 328, { netKg: 160 }),
    ])]);
    expect(r.goods.map(({ netKg, grossKg }) => [netKg, grossKg])).toEqual([[52, 55.84], [544, 584.16]]);
    expect(messages(r)).toContain("The document gives only a total gross weight (640 kg): shared across the rows by net weight: check it against the CMR");
    expect(r.warnings.find((w) => w.message.startsWith("The document gives only a total gross weight (640 kg): shared"))?.level).toBe("ok"); // a quiet note, not a warning
  });

  it("takes the CMR's gross total when the invoice prints none", () => {
    const r = invoiceGoods([invoice([
      line("Bearing", "84821010", 400, 1140, { netKg: 52 }),
      line("Screws", "73181595", 200, 1096, { netKg: 544 }),
    ], { totalGrossKg: null })], 640);
    expect(r.goods.map((g) => g.grossKg)).toEqual([55.84, 584.16]);
  });

  it("keeps a printed gross weight and shares only what is left of the total", () => {
    const r = invoiceGoods([invoice([
      line("Bearing", "84821010", 400, 1140, { netKg: 52, grossKg: 56 }),
      line("Screws M12", "73181595", 120, 768, { netKg: 384 }),
      line("Screws M10", "73181595", 80, 328, { netKg: 160 }),
    ])]);
    expect(r.goods.map(({ netKg, grossKg }) => [netKg, grossKg])).toEqual([[52, 56], [544, 584]]);
  });

  it("does not share a total smaller than the net weights (gross is never below net)", () => {
    const r = invoiceGoods([invoice([
      line("Bearing", "84821010", 400, 1140, { netKg: 300 }),
      line("Screws", "73181595", 200, 768, { netKg: 400 }),
    ])]);
    expect(r.goods.map((g) => g.grossKg)).toEqual([null, null]);
    expect(messages(r)).toContain("The document gives only a total gross weight (640 kg) and no net weight for every row: enter each row's gross weight from the CMR");
  });

  it("no unit printed: whole numbers count pieces (H87), a fraction or the line's weight is kg (KGM), no note", () => {
    const r = invoiceGoods([invoice([
      line("LED star", "9405.42.39", 2, 100, { unit: null }),
      line("Cable", "8544 49 93", 2.5, 50, { unit: null }),
      line("Screws", "7318 15 95", 40, 80, { unit: null, netKg: 40 }),
    ])]);
    expect(r.goods.map((g) => g.unit)).toEqual(["H87", "KGM", "KGM"]);
    expect(messages(r).filter((m) => /unit/i.test(m))).toEqual([]);
  });

  it("an unknown key is never guessed; a missed line shows against the invoice total", () => {
    const r = invoiceGoods([invoice([line("LED star", "B", 2, 100), line("LED tree", null, 1, 50)], { totalValue: 1150 })]);
    expect(r.goods.map((g) => g.ncCode)).toEqual([null, null]);
    expect(messages(r)).toContain("NC key B is not in the invoice's legend: enter the NC code");
    expect(messages(r)).toContain("Lines add up to 150, the invoice total says 1150: a line may be missing or misread");
  });

  it("rejects article numbers, placeholder codes and a line weight greater than the gross total", () => {
    const r = invoiceGoods([invoice([
      line("Bearing", "1062052RS", 400, 1140, { netKg: 8482.101 }),
      line("Screws M12", "9999", 120, 768),
      line("Screws M10", "9999", 80, 328),
    ])]);
    expect(r.goods.map(({ ncCode, netKg }) => [ncCode, netKg])).toEqual([[null, null], [null, null], [null, null]]);
    expect(messages(r)).toContain("A line net weight exceeds the document gross total (640 kg): verify the line weight");
  });

  it("per-line weights are kept and summed; a value not in lei stays empty", () => {
    const r = invoiceGoods([invoice([line("Tiles", "69072100", 10, 500, { netKg: 100, grossKg: 110 }), line("Tiles", "69072100", 5, 250, { netKg: 50, grossKg: 55, currency: "EUR" })])]);
    expect(r.goods).toHaveLength(2); // other currency → another row
    expect(r.goods[0]).toMatchObject({ netKg: 100, grossKg: 110, valueLei: 500 });
    expect(r.goods[1]).toMatchObject({ valueLei: null });
    expect(messages(r)).toContain("Some values are not in lei: enter the lei value (BNR rate)");
  });
});

describe("several invoices per shipment (phase 2)", () => {
  const blank = (): Shipment => ({
    id: "s-x", status: "draft", createdAt: "2026-11-25T10:00:00Z", operationType: 10,
    partner: { name: null, country: null, taxId: null }, goods: [],
    transport: { plate: null, carrierName: null, carrierCountry: null, date: null },
    route: { borderCrossing: null, endAddress: "" }, documents: [], checks: [], declarationNeeded: null,
    driverId: null, uit: null, uitStartDate: null, uitValidityDays: null, confirmation: null, truckChange: null, audit: [],
  });

  it("photos of the same invoice are its pages; another invoice goes to the same row with its own weight", () => {
    const s = blank();
    const page1 = invoice([line("LED star", "A", 24, 10000)]);
    const page2 = invoice([line("LED tree", "A", 4, 6000)], { document: { number: null, date: null }, ncLegend: [] });
    const other = invoice([line("LED rope", "A", 5, 999)], { document: { number: "26118448", date: "2026-11-25" }, totalGrossKg: 36 });
    const warnings = applyReadings(s, [
      { documentId: "d1", kind: "invoice", reading: page1 },
      { documentId: "d2", kind: "invoice", reading: page2 },
      { documentId: "d3", kind: "invoice", reading: other },
    ]);
    // The real Craiova notification: 2 invoices (36 kg + 640 kg) → one row of 676 kg, net = gross.
    expect(s.goods).toEqual([expect.objectContaining({ ncCode: "94054239", quantity: 33, valueLei: 16999, grossKg: 676, netKg: 676 })]);
    expect(warnings.map((w) => w.message)).toContain("2 invoices read into 1 row");
    expect(warnings.map((w) => w.message).join(" | ")).not.toMatch(/not used|shared across/);
  });

  it("checks each invoice against its own total and leaves out a free line", () => {
    const service = line("Préparation des boules passives", "A", 2, 0, { value: null, unitPrice: null });
    const r = invoiceGoods([
      invoice([line("YUMMY fir tree", "A", 2, 1104.32), service], { totalValue: 1104.32, totalGrossKg: 36 }),
      invoice([line("CELESTE", "A", 6, 765.3), line("LILI", "A", 8, 408)], { document: { number: "26118459", date: "2026-11-25" }, totalValue: 1200, totalGrossKg: 640 }),
    ]);
    expect(r.goods).toEqual([expect.objectContaining({ quantity: 16, grossKg: 676 })]);
    expect(messages(r)).toContain("Invoice 26118460: 1 line without a price left out (a free service or item): check it");
    expect(messages(r)).toContain("Invoice 26118459: Lines add up to 1173.3, the invoice total says 1200: a line may be missing or misread");
  });

  it("an invoice without a weight leaves its row for the operator", () => {
    const r = invoiceGoods([
      invoice([line("YUMMY", "A", 2, 1104.32)], { totalGrossKg: 36 }),
      invoice([line("CLEM", "A", 1, 448.63)], { document: { number: "26118448", date: "2026-11-25" }, totalGrossKg: null }),
    ]);
    expect(r.goods).toEqual([expect.objectContaining({ quantity: 3, grossKg: null, netKg: null })]);
  });
});
