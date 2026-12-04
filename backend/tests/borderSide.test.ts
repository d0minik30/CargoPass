/**
 * tests/borderSide.test.ts
 *
 * Proves: the border crossing is checked against the supplier's country: the usual side passes,
 * the other EU side and non-EU borders warn, the Constanța port and unknown codes are handled.
 */
import { describe, expect, it } from "vitest";
import { demoShipments } from "../src/db/demoShipments";
import { fieldChecks } from "../src/modules/shipments/shipments.checks";

const borderCheck = (crossing: number, country: string) => {
  const s = demoShipments().find((x) => x.id === "s-clean-1")!;
  s.route.borderCrossing = crossing;
  s.partner.country = country;
  return fieldChecks(s).filter((c) => c.field === "route.borderCrossing");
};

describe("border crossing side", () => {
  it("the usual side passes: Germany via Nădlac, Greece via Giurgiu, any via Constanța port", () => {
    expect(borderCheck(4, "DE")).toEqual([]);
    expect(borderCheck(9, "EL")).toEqual([]);
    expect(borderCheck(35, "IT")).toEqual([]);
  });

  it("the other EU side warns", () => {
    expect(borderCheck(5, "DE")).toEqual([
      { field: "route.borderCrossing", level: "warning", message: "Calafat is on the border with Bulgaria: goods from DE usually enter from Hungary" },
    ]);
  });

  it("a non-EU border warns; an unknown code is an error", () => {
    expect(borderCheck(28, "AT")[0]).toMatchObject({ level: "warning", message: "Jimbolia is on the border with Serbia, outside the EU: check the crossing" });
    expect(borderCheck(99, "AT")[0]).toMatchObject({ level: "error", message: "Unknown border crossing" });
  });
});
