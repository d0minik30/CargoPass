import { test } from "node:test";
import assert from "node:assert/strict";
import { isDriverMode, paneFromSearch, storageKey } from "./pane.ts";

test("?pane=driver selects the driver pane", () => {
  assert.equal(paneFromSearch("?pane=driver"), "driver");
});

test("empty or unknown pane falls back to operator", () => {
  assert.equal(paneFromSearch(""), "operator");
  assert.equal(paneFromSearch("?pane=evil"), "operator");
});

test("panes never share a storage key", () => {
  assert.notEqual(storageKey("operator", "accessToken"), storageKey("driver", "accessToken"));
  assert.equal(storageKey("operator", "accessToken"), "hackapp.operator.accessToken");
});

test("the phone app and the ?pane=driver page are the driver side", () => {
  assert.equal(isDriverMode("android", ""), true);
  assert.equal(isDriverMode("web", "?pane=driver"), true);
  assert.equal(isDriverMode("web", ""), false);
  assert.equal(isDriverMode("web", "?pane=operator"), false);
});
