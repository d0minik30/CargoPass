import { test } from "node:test";
import assert from "node:assert/strict";
import { parseNumber } from "./parseNumber.ts";

test("plain numbers with a dot or comma decimal are read", () => {
  assert.equal(parseNumber("1240"), 1240);
  assert.equal(parseNumber("1240.5"), 1240.5);
  assert.equal(parseNumber("1240,5"), 1240.5);
  assert.equal(parseNumber(" 0.125 "), 0.125);
});

test("thousands separators and other notations are rejected", () => {
  for (const text of ["1,240", "1.240", "1.240,50", "1e3", "0x10", "-5", "12 400", "abc"]) {
    assert.equal(parseNumber(text), undefined, text);
  }
});

test("empty text clears the value", () => {
  assert.equal(parseNumber(""), null);
  assert.equal(parseNumber("   "), null);
});
