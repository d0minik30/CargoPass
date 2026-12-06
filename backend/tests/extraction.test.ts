/**
 * tests/extraction.test.ts
 *
 * Proves: the demo readings follow the contract; invoice + CMR merge into the right fields;
 * the CMR weight mismatch and non-lei values become warnings; empty readings change nothing.
 */
import { describe, expect, it } from "vitest";
import { applyReadings, documentReadingSchema, splitPlates, type DocumentReading } from "../src/modules/shipments/extraction";
import { testReading } from "./mockAi";
import type { Shipment } from "../src/modules/shipments/shipments.types";

const draft = (): Shipment => ({
  id: "s-x", status: "draft", createdAt: "", operationType: 10,
  partner: { name: null, country: null, taxId: null }, goods: [],
  transport: { plate: null, carrierName: null, carrierCountry: null, date: null },
  route: { borderCrossing: null, endAddress: "" },
  documents: [{ id: "inv", kind: "invoice", uri: "" }, { id: "cmr", kind: "cmr", uri: "" }],
  checks: [], declarationNeeded: null, driverId: null, uit: null, uitStartDate: null, uitValidityDays: null,
  confirmation: null, truckChange: null, audit: [],
});

describe("document readings", () => {
  it("the demo readings follow the contract", () => {
    expect(documentReadingSchema.safeParse(testReading("invoice", "2026-12-05")).success).toBe(true);
    expect(documentReadingSchema.safeParse(testReading("cmr", "2026-12-05")).success).toBe(true);
  });

  it("merges invoice and CMR: supplier and goods from the invoice, transport and address from the CMR", () => {
    const s = draft();
    const warnings = applyReadings(s, [
      { documentId: "inv", kind: "invoice", reading: testReading("invoice", "2026-12-05") },
      { documentId: "cmr", kind: "cmr", reading: testReading("cmr", "2026-12-05") },
    ]);
    expect(s.partner).toEqual({ name: "Fliesen Weber GmbH", country: "DE", taxId: "DE287451903" });
    expect(s.goods).toHaveLength(2);
    expect(s.goods[1]).toMatchObject({ ncCode: null, netKg: 480, grossKg: 500, valueLei: 3100 });
    expect(s.transport).toEqual({ plate: "HUABC123", carrierName: "Transcarpat SRL", carrierCountry: "RO", carrierCode: "90000669", date: "2026-12-05", trailerPlate: null });
    expect(s.goods.map((g) => g.description)).toEqual(["PLACI CERAMICE 60X60", "Tile adhesive, 25 kg bags"]); // name from the NC code; no code: the invoice's text
    expect(s.route.endAddress).toBe("Str. Fabricii 12, Cluj-Napoca");
    expect(s.documents.map((d) => d.number)).toEqual(["RE-2026-04817", "0047731"]);
    expect(warnings.filter((w) => w.level !== "ok")).toEqual([{ field: "goods", level: "warning", message: "Gross weight 1240 kg differs from CMR 1180 kg" }]);
  });

  it("lines that do not add up to the document's total give a warning", () => {
    const s = draft();
    const invoice = testReading("invoice", "2026-12-05");
    invoice.totalGrossKg = 1300;
    const warnings = applyReadings(s, [{ documentId: "inv", kind: "invoice", reading: invoice }]);
    expect(warnings.filter((w) => w.level !== "ok")).toEqual([{ field: "goods", level: "warning", message: "Lines add up to 1240 kg, the document's total says 1300 kg" }]);
  });

  it("a different truck on the invoice and the CMR gives a warning", () => {
    const invoice = testReading("invoice", "2026-12-05");
    invoice.transport = { ...invoice.transport, plate: "CJ 12 XYZ" };
    const warnings = applyReadings(draft(), [
      { documentId: "inv", kind: "invoice", reading: invoice },
      { documentId: "cmr", kind: "cmr", reading: testReading("cmr", "2026-12-05") },
    ]);
    expect(warnings).toContainEqual({ field: "transport.plate", level: "warning", message: "The invoice names truck CJ12XYZ, the CMR HUABC123" });
  });

  it("a value in EUR stays empty with a warning (no BNR rate yet)", () => {
    const s = draft();
    const invoice = testReading("invoice", "2026-12-05");
    invoice.goods = invoice.goods.map((g) => ({ ...g, currency: "EUR" }));
    const warnings = applyReadings(s, [{ documentId: "inv", kind: "invoice", reading: invoice }]);
    expect(s.goods.every((g) => g.valueLei === null)).toBe(true);
    expect(warnings.map((w) => w.message)).toContain("Some values are not in lei: enter the lei value (BNR rate)");
  });

  it("an empty reading leaves the operator's address, goods and plate alone", () => {
    const s = draft();
    s.route.endAddress = "Str. Mare 1, Arad";
    s.goods = [{ description: "kept", ncCode: null, quantity: 1, unit: "KGM", netKg: 1, grossKg: 1, valueLei: 1 }];
    s.transport.plate = "CJ12ABC";
    applyReadings(s, [{ documentId: "cmr", kind: "cmr", reading: { ...testReading("cmr", ""), deliveryAddress: null, transport: { plate: null, carrierName: null, carrierCountry: null, carrierCode: null, date: "05.12.2026" } } }]);
    expect(s.route.endAddress).toBe("Str. Mare 1, Arad");
    expect(s.goods[0]?.description).toBe("kept");
    expect(s.transport.plate).toBe("CJ12ABC");
    expect(s.transport.date).toBeNull(); // "05.12.2026" is not YYYY-MM-DD: left for the operator
  });

  it("a broken CMR trailer plate (both plates, garbled) gives way to the e-mail's", () => {
    const s = draft();
    const cmr = testReading("cmr", "2026-12-07");
    cmr.transport = { ...cmr.transport, plate: "BH 00 TST", trailerPlate: "TSTBH00/TSTBE01" };
    const request = testReading("request", "2026-12-07");
    request.transport = { ...request.transport, plate: "BH 00 TST", trailerPlate: "BH 01 TST" };
    applyReadings(s, [{ documentId: "cmr", kind: "cmr", reading: cmr }, { documentId: "request", kind: "request", reading: request }]);
    expect(s.transport).toMatchObject({ plate: "BH00TST", trailerPlate: "BH01TST" });
    expect(s.fieldSources?.["transport.trailerPlate"]?.from).toBe("request");
  });

  it("a broken plate stays when no paper has a valid one, and two different valid trailers give a warning", () => {
    const s = draft();
    const cmr = testReading("cmr", "2026-12-07");
    cmr.transport = { ...cmr.transport, trailerPlate: "TSTBH00/TSTBE01" };
    applyReadings(s, [{ documentId: "cmr", kind: "cmr", reading: cmr }]);
    expect(s.transport.trailerPlate).toBe("TSTBH00/TSTBE01");

    const garbled = testReading("cmr", "2026-12-07");
    garbled.transport = { ...garbled.transport, trailerPlate: "TSTBE01" };
    const request = testReading("request", "2026-12-07");
    request.transport = { ...request.transport, trailerPlate: "BH 01 TST" };
    const warnings = applyReadings(draft(), [{ documentId: "cmr", kind: "cmr", reading: garbled }, { documentId: "request", kind: "request", reading: request }]);
    expect(warnings).toContainEqual({ field: "transport.trailerPlate", level: "warning", message: "The transport e-mail names trailer BH01TST, the CMR TSTBE01" });
  });
});

describe("both plates read into the truck field", () => {
  const read = (plate: string | null, trailerPlate: string | null = null) =>
    ({ transport: { plate, trailerPlate, carrierName: null, carrierCountry: null, carrierCode: null, date: null } }) as DocumentReading;
  it("splits 'truck / trailer' into the two fields (case 01 e-mail)", () => {
    const r = read("CJ 00 TST / CJ 01 TST");
    splitPlates(r);
    expect([r.transport.plate, r.transport.trailerPlate]).toEqual(["CJ 00 TST", "CJ 01 TST"]);
    const own = read("CJ00TST/CJ01TST", "CJ01TST");
    splitPlates(own);
    expect([own.transport.plate, own.transport.trailerPlate]).toEqual(["CJ00TST", "CJ01TST"]);
  });
  it("leaves one plate, or text that is not two plates, as it is", () => {
    for (const plate of ["CJ 00 TST", "CJ00TST / ?", null]) {
      const r = read(plate);
      splitPlates(r);
      expect(r.transport.plate).toBe(plate);
    }
  });
});
