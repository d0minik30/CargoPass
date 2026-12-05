/**
 * tests/cui.test.ts
 *
 * Proves: the CUI check digit accepts real and ANAF test CUIs, refuses typos, and a Romanian
 * carrier with a wrong CUI gets an error on its field.
 */
import { describe, expect, it } from "vitest";
import { isValidCui } from "../src/modules/companies/cui";
import { buildXml } from "../src/modules/shipments/declaration";
import { fieldChecks } from "../src/modules/shipments/shipments.checks";
import { demoShipments } from "../src/db/demoShipments";

describe("CUI check digit", () => {
  it("accepts valid CUIs, with or without RO and spaces", () => {
    for (const cui of ["14399840", "RO14399840", "RO 18547290", "90000669", "90000650"]) expect(isValidCui(cui)).toBe(true);
  });

  it("refuses a wrong check digit and non-CUIs", () => {
    for (const cui of ["14399841", "90000660", "1", "ABC", "12345678901", ""]) expect(isValidCui(cui)).toBe(false);
  });

  it("a Romanian carrier with a wrong CUI is an error on transport.carrierCode", () => {
    const s = demoShipments().find((x) => x.id === "s-clean-1")!;
    s.transport.carrierCode = "90000660";
    expect(fieldChecks(s)).toContainEqual({ field: "transport.carrierCode", level: "error", message: "Carrier CUI is not valid (check digit)" });
  });
});

describe("carrier CUI in the XML", () => {
  it("is sent as digits only", () => {
    const s = demoShipments().find((x) => x.id === "s-clean-1")!;
    s.transport.carrierCode = "RO 90000669";
    expect(buildXml(s)).toContain('codOrgTransport="90000669"');
  });
});
