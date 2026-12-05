import { describe, expect, it } from "vitest";
import type { DocumentReading } from "../src/modules/shipments/extraction";
import { emailCarrierCode, emailCarrierName, emailDate, emailPlates, fillFromText, foreignVat } from "../src/modules/shipments/textFallbacks";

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
});
