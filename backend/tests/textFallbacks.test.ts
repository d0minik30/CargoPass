import { describe, expect, it } from "vitest";
import type { DocumentReading } from "../src/modules/shipments/extraction";
import { cmrNumber, fillUnits, deliveryNoteNumber, emailCarrierCode, emailCarrierName, emailDate, emailPlates, fillFromText, foreignSupplierName, foreignVat } from "../src/modules/shipments/textFallbacks";

const REAL_EMAIL = "PATRISTRANS VT LOGISTIC SRL\nRO15272984\nAuto : CJ 87 PTP / CJ 89 PTP\nVama intrare RO : BORS 2\nData emitere UIT : 27.11.2026";
const DEMO_EMAIL =
  "Trans Demo Logistic SRL, CUI RO 12345678.\nCamion: CJ 12 DEM, remorcă: CJ 34 DEM.\nÎncărcare la Lyon pe 03.12.2026, intrare prin vama Nădlac 2.";

const empty = (): DocumentReading => ({
  supplier: { name: null, country: null, taxId: null },
  goods: [],
  transport: { plate: null, carrierName: null, carrierCountry: null, carrierCode: null, date: null, trailerPlate: null },
  deliveryAddress: null,
  document: { number: null, date: null },
  totalGrossKg: null,
});

describe("code fills what the model left empty", () => {
  it("finds the one foreign VAT number, also printed in groups; not an IBAN, not the RO buyer", () => {
    expect(foreignVat("TVA RO27304389XX | Siret 343 829 784 00010 - Intracom FR 94 343 829 784")).toBe("FR94343829784");
    expect(foreignVat("NIF-IVA: ESB00006660 | VAT: RO00000099")).toBe("ESB00006660");
    expect(foreignVat("Btw-nummer: NL000000777B01")).toBe("NL000000777B01");
    expect(foreignVat("IBAN : FR76 1130 6000 8492 7093 3805 050")).toBeNull();
    expect(foreignVat("VAT: RO00000099")).toBeNull();
    expect(foreignVat("DE287451903 and FR00999999999")).toBeNull();
  });

  it("reads plates, carrier and date from the transport e-mail", () => {
    expect(emailPlates(REAL_EMAIL)).toEqual({ plate: "CJ 87 PTP", trailer: "CJ 89 PTP" });
    expect(emailPlates(DEMO_EMAIL)).toEqual({ plate: "CJ 12 DEM", trailer: "CJ 34 DEM" });
    expect(emailCarrierCode(REAL_EMAIL)).toBe("RO15272984");
    expect(emailCarrierCode("RO15272984 and RO12345678")).toBeNull();
    expect(emailCarrierName(REAL_EMAIL, "RO15272984")).toBe("PATRISTRANS VT LOGISTIC SRL");
    expect(emailCarrierName(DEMO_EMAIL, "RO12345678")).toBe("Trans Demo Logistic SRL");
    expect(emailDate(REAL_EMAIL)).toBe("2026-11-27");
    expect(emailDate(DEMO_EMAIL)).toBe("2026-12-03");
    expect(emailDate("Data: 01.12.2026, data: 02.12.2026")).toBeNull();
  });

  it("fills only empty fields and says what it filled", () => {
    const r = empty();
    r.transport.plate = "CJ 99 XYZ";
    const fills = fillFromText(r, "request", REAL_EMAIL, "the transport e-mail");
    expect(r.transport).toEqual({
      plate: "CJ 99 XYZ", trailerPlate: "CJ 89 PTP", carrierCode: "RO15272984", carrierCountry: "RO",
      carrierName: "PATRISTRANS VT LOGISTIC SRL", date: "2026-11-27",
    });
    expect(fills.map((f) => f.field)).toEqual(["transport.trailerPlate", "transport.carrierCode", "transport.carrierName", "transport.date"]);

    const inv = empty();
    fillFromText(inv, "invoice", "Peso bruto: 404,00 kg\nNIF-IVA: PT000000888 | VAT: RO00000099", "the invoice PDF");
    expect(inv.totalGrossKg).toBe(404);
    expect(inv.supplier).toEqual({ name: null, country: "PT", taxId: "PT000000888" });
  });

  it("an import invoice read with the Romanian buyer as supplier: the foreign company wins", () => {
    const text =
      "Blachere Illumination România SRL\n- TVA RO27304389XX | Suatu\nblachere illumination s.a.s | Blachere Illumination SAS de 2 010 000€\n" +
      "IBAN : FR76 1130 6000 8492 7093 3805 050\nSiret 343 829 784 00010 - Intracom FR 94 343 829 784\nPoids total : 54,00 Kg";
    expect(foreignSupplierName(text, "BLACHERE ILLUMINATION ROMANIA")).toBe("Blachere Illumination SAS");
    const r = empty();
    r.supplier = { name: "BLACHERE ILLUMINATION ROMANIA", country: "RO", taxId: "RO27304389" };
    const fills = fillFromText(r, "invoice", text, "the invoice PDF");
    expect(r.supplier).toEqual({ name: "Blachere Illumination SAS", country: "FR", taxId: "FR94343829784" });
    expect(fills.map((f) => f.field)).toContain("partner.name");

    // A Romanian supplier (no foreign VAT number in the text) is left alone.
    const ro = empty();
    ro.supplier = { name: "Atelier de Mostre SRL", country: "RO", taxId: "RO00000022" };
    fillFromText(ro, "invoice", "Atelier de Mostre SRL | Receptie Test SRL\nCIF: RO00000022 | VAT: RO00000099", "the invoice PDF");
    expect(ro.supplier.name).toBe("Atelier de Mostre SRL");
    // No foreign company named like it: nothing changes.
    expect(foreignSupplierName("Receptie Test SRL | Intracom FR 94 343 829 784", "Receptie Test SRL")).toBeNull();
  });
});

describe("CMR number taken from the delivery note", () => {
  const invoiceText = "RUMÄNIEN | Lieferschein | LS-2026-5521\nUSt-IdNr. RO90000650";
  it("finds the delivery note number, also misread on a photo", () => {
    expect(deliveryNoteNumber("LS-2026-SS2L", [invoiceText])).toBe("LS-2026-5521");
    expect(deliveryNoteNumber("LS 2026 5521", ["Rechnung 2026-10877 vom 04.12.2026, Lieferschein LS-2026-5521"])).toBe("LS-2026-5521");
  });
  it("fills the CMR's own number from its title when empty or the delivery note's", () => {
    const cmr =
      "1 Absender / Sender | CMR INTERNATIONALER FRACHTBRIEF\nBeispiel GmbH | LETTRE DE VOITURE INTERNATIONALE\n" +
      "Industriestraße 40 | Nr. 0091544\n2 Empfänger / Consignee\nStr. Exemplului nr. 3\n" +
      "5 Beigefügte Dokumente\nRechnung 2026-10877 vom 04.12.2026, Lieferschein LS-2026-5521";
    for (const read of [null, "LS-2026-5521"]) {
      const reading = empty();
      reading.document.number = read;
      expect(fillFromText(reading, "cmr", cmr, "the CMR PDF").map((f) => f.field)).toContain("documents");
      expect(reading.document.number).toBe("0091544");
    }
    const kept = empty();
    kept.document.number = "A-77";
    fillFromText(kept, "cmr", cmr, "the CMR PDF");
    expect(kept.document.number).toBe("A-77");
    // No number by the title (only an address's "nr. 3"): nothing filled.
    const none = empty();
    fillFromText(none, "cmr", "CMR\nStr. Exemplului nr. 3456", "the CMR PDF");
    expect(none.document.number).toBeNull();
  });
  it("leaves the CMR's own number alone", () => {
    expect(deliveryNoteNumber("0091544", [invoiceText])).toBeNull();
    expect(deliveryNoteNumber("LS-2026-5521", ["no delivery note here"])).toBeNull();
  });
});

describe("CMR number from any CMR layout", () => {
  it("reads the number by the title in each language and layout", () => {
    expect(cmrNumber("LETTRE DE VOITURE INTERNATIONALE\nN° 458123\n1 Expéditeur")).toBe("458123");
    expect(cmrNumber("SCRISOARE DE TRĂSURĂ INTERNAȚIONALĂ | Nr. 7712345\n1 Expeditor\nStr. Fabricii Nr. 12")).toBe("7712345");
    expect(cmrNumber("MIĘDZYNARODOWY LIST PRZEWOZOWY CMR\nNr: PL/2026/0042")).toBe("PL/2026/0042");
    expect(cmrNumber("CMR 0091544\n1 Sender")).toBe("0091544");
    expect(cmrNumber("Internationaler Frachtbrief | Nummer: A-445566")).toBe("A-445566");
  });
  it("reads a number far from the title when it is the only one (a photo's OCR)", () => {
    const ocr = "CMR\n1 Sender\nFliesen Weber GmbH\n2 Consignee\nBuildCo SRL\nStr. Fabricii 12\n16 Carrier\nTranscarpat SRL\n" +
      "Vehicle plate\nHU ABC 123\n4 Date of loading\n05.12 2026\nNo. CMR-26-90812\nGross kg\n1180 kg";
    expect(cmrNumber(ocr)).toBe("CMR-26-90812");
  });
  it("skips numbers of other things and stays empty when unsure", () => {
    const other = "CMR\n6 Zeichen u. Nr. 445\n10 Stat. Nr 8482\nTel. No 0264 123 456\nRechnung Nr. 2026-10877\n" +
      "VAT No RO90000669\nLieferschein Nr. LS-2026-5521\nKennzeichen Nr. BH00TST";
    expect(cmrNumber(other)).toBeNull();
    // The one by the title wins; two different numbers away from it: no guess.
    expect(cmrNumber("1 Sender\nNr. 123456\n\n\n\n\nCMR\n\nNo. 654321")).toBe("654321");
    expect(cmrNumber("1 Sender\nNr. 123456\n2 Consignee\nNo. 654321")).toBeNull();
  });
});

describe("units from the invoice row (TEST-INV-26-02)", () => {
  const TEXT = [
    "Référence | Désignation | Quantité | Prix unitaire | Montant net",
    "A | LX0201 | étoile décorative à LED pour extérieur | 5 pièce | 227,04 | 1 135,20",
    "Pays d’origine FR | H87",
    "B | LX0202 | câble prolongateur isolé | 10 m | 4,89 | 48,90",
    "Pays d’origine FR | MTR",
    "C | LX0203 | cadre de support en acier | 2 pièce | 94,19 | 188,38",
  ].join("\n");
  const goods = (quantity: number | null, unit: string | null, value: number, unitPrice?: number) =>
    ({ description: "x", ncCode: null, quantity, unit, netKg: null, grossKg: null, value, currency: "EUR", unitPrice });

  it("fills a missing unit (and quantity) from the row with the same amount and price", () => {
    const reading = { goods: [goods(5, "pièce", 1135.2), goods(10, null, 48.9, 4.89), goods(null, null, 188.38)] } as unknown as DocumentReading;
    expect(fillUnits(reading, TEXT)).toEqual(["MTR", "H87"]);
    expect(reading.goods.map((g) => [g.quantity, g.unit])).toEqual([[5, "pièce"], [10, "MTR"], [2, "H87"]]);
  });
  it("leaves a line whose quantity disagrees with the row, or whose amount is not printed", () => {
    const reading = { goods: [goods(12, null, 48.9), goods(1, null, 99.99)] } as unknown as DocumentReading;
    expect(fillUnits(reading, TEXT)).toEqual([]);
    expect(reading.goods.map((g) => g.unit)).toEqual([null, null]);
  });
});
