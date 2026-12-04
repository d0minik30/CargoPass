/**
 * tests/anaf.test.ts: the local ANAF e-Transport simulator (validator, UIT, client, routes).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { generateUit, isValidUit } from "../src/modules/anaf/uit";
import { validateDeclaration } from "../src/modules/anaf/validator";

const ETR = join(__dirname, "../../docs/etransport");
const EXAMPLES = join(ETR, "anaf-reference/examples");
export const DEMO_XML = readFileSync(join(ETR, "demo-shipment/expected-declaration.xml"), "utf8");
/** Removes codTarifar from the second goods line only. */
export const NO_NC_LINE_2 = DEMO_XML.replace(' codTarifar="38245090"', "");
export const US_PARTNER = DEMO_XML.replace(/(<partenerComercial[^>]*codTara=")[A-Z]{2}"/, '$1US"');
export const SPACED_PLATE = DEMO_XML.replace('nrVehicul="CJ12ABC"', 'nrVehicul="CJ 12 ABC"');

describe("UIT", () => {
  it("accepts ANAF's example UIT and rejects a wrong check digit", () => {
    expect(isValidUit("6T1Q7E3U0R8T4R32")).toBe(true);
    expect(isValidUit("6T1Q7E3U0R8T4R33")).toBe(false);
    expect(isValidUit("6T1Q7E3U0R8T4R3")).toBe(false);
    expect(isValidUit("BT1Q7E3U0R8T4R32")).toBe(false); // B is not in ANAF's alphabet
  });

  it("generates valid UITs from ANAF's alphabet only", () => {
    for (let i = 0; i < 200; i++) {
      const uit = generateUit();
      expect(isValidUit(uit)).toBe(true);
      expect(uit).not.toMatch(/[BGIOSZ]/);
    }
  });
});

describe("validateDeclaration", () => {
  const officialFiles = readdirSync(EXAMPLES).filter((f) => f.endsWith(".xml"));

  it("has all 7 official ANAF examples", () => expect(officialFiles).toHaveLength(7));

  it.each(officialFiles)("passes XSD and Schematron: %s", async (file) => {
    const result = await validateDeclaration(readFileSync(join(EXAMPLES, file), "utf8"));
    expect(result.schemaErrors).toEqual([]);
    expect(result.ruleErrors).toEqual([]);
    expect(result.kind).not.toBeNull();
  });

  it("passes the demo shipment's expected declaration", async () => {
    expect(await validateDeclaration(DEMO_XML)).toEqual({ schemaErrors: [], ruleErrors: [], kind: "notificare" });
  });

  it("reports a plate with spaces as a schema error", async () => {
    const result = await validateDeclaration(SPACED_PLATE);
    expect(result.schemaErrors.join("\n")).toContain("CJ 12 ABC");
  });

  it("reports a missing NC code on line 2 as rule BR-206", async () => {
    const result = await validateDeclaration(NO_NC_LINE_2);
    expect(result.schemaErrors).toEqual([]);
    expect(result.ruleErrors.some((e) => e.startsWith("[BR-206]"))).toBe(true);
  });

  it("reports a non-EU partner on an intra-EU acquisition as rule BR-004", async () => {
    const result = await validateDeclaration(US_PARTNER);
    expect(result.ruleErrors.some((e) => e.startsWith("[BR-004]"))).toBe(true);
  });

  it("reports text that is not XML as a schema error", async () => {
    expect((await validateDeclaration("hello")).schemaErrors.length).toBeGreaterThan(0);
  });
});
