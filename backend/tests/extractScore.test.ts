/**
 * tests/extractScore.test.ts
 *
 * Proves the accuracy harness's comparison (eval/extract/score.ts): an empty answer is "empty",
 * not "wrong"; a value where the paper shows none is "wrong"; plates, NC codes and names match
 * whatever the spacing, case or diacritics; numbers match to the cent; "*" takes any value;
 * "@" paths read what code derived.
 */
import { describe, expect, it } from "vitest";
import { scoreField, scoreReading, tally, valueAt } from "../eval/extract/score";

describe("accuracy harness scoring", () => {
  it("scores one field", () => {
    expect(scoreField("HU ABC 123", "HUABC123")).toBe("right");
    expect(scoreField("9405114090", "9405 11 40 90")).toBe("right");
    expect(scoreField("Atelier Lumière Demo SARL", "ATELIER LUMIERE DEMO SARL")).toBe("right");
    expect(scoreField("HU ABC 123", "HU ABC 128")).toBe("wrong");
    expect(scoreField(1104.32, 1104.32)).toBe("right");
    expect(scoreField(1104.32, 1104.3)).toBe("wrong");
    expect(scoreField(640, "640")).toBe("wrong");
    expect(scoreField("FR", null)).toBe("empty");
    expect(scoreField("FR", "  ")).toBe("empty");
    expect(scoreField(null, null)).toBe("right");
    expect(scoreField(null, "90000669")).toBe("wrong");
    expect(scoreField("*", "PLACI CERAMICE")).toBe("right");
    expect(scoreField("*", null)).toBe("empty");
  });

  it("reads paths, derived values, and counts", () => {
    const reading = { goods: [{ ncCode: "A" }], transport: { plate: null } };
    expect(valueAt(reading, "goods.length")).toBe(1);
    expect(valueAt(reading, "goods.3.ncCode")).toBeUndefined();
    const scores = scoreReading(
      { "goods.0.ncCode": "A", "transport.plate": "CJ12DEM", "goods.1.ncCode": "B", "@border": 37 },
      reading,
      { border: 38 },
    );
    expect(scores.map((s) => s.verdict)).toEqual(["right", "empty", "empty", "wrong"]);
    expect(tally(scores)).toEqual({ right: 1, empty: 2, wrong: 1 });
  });

  it("takes the carrier CUI with or without RO, but not other fields", () => {
    const verdicts = (expected: Record<string, unknown>, carrierCode: string) =>
      scoreReading(expected, { transport: { carrierCode, plate: carrierCode } }).map((s) => s.verdict);
    expect(verdicts({ "transport.carrierCode": "90000669" }, "RO90000669")).toEqual(["right"]);
    expect(verdicts({ "transport.carrierCode": "RO 90000669" }, "90000669")).toEqual(["right"]);
    expect(verdicts({ "transport.carrierCode": "90000668" }, "RO90000669")).toEqual(["wrong"]);
    expect(verdicts({ "transport.carrierCode": null }, "RO90000669")).toEqual(["wrong"]);
    expect(verdicts({ "transport.plate": "90000669" }, "RO90000669")).toEqual(["wrong"]);
  });
});
