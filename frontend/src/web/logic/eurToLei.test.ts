import assert from "node:assert/strict";
import { test } from "node:test";
import { eurToLei } from "./eurToLei.ts";

test("eurToLei rounds lei to 2 decimals", () => {
  assert.equal(eurToLei(1240.5, 4.9762), 6172.98);
  assert.equal(eurToLei(2500, 4.9762), 12440.5);
  assert.equal(eurToLei(0, 4.9762), 0);
});
