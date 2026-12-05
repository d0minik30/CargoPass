import { test } from "node:test";
import assert from "node:assert/strict";
import { canRemovePages } from "./pages.ts";

test("pages can be removed only while the shipment is draft or in review", () => {
  assert.equal(canRemovePages("draft"), true);
  assert.equal(canRemovePages("needs_review"), true);
  assert.equal(canRemovePages("ready"), false);
  assert.equal(canRemovePages("declared"), false);
});
