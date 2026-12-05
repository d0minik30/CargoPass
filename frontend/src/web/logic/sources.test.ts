import { test } from "node:test";
import assert from "node:assert/strict";
import { paperSource, paperLabel, fieldSourceLine, formatUit } from "./sources.ts";
import type { ShipmentDocument } from "../../types";

const doc = (o: Partial<ShipmentDocument>): ShipmentDocument => ({ id: "d", kind: "invoice", uri: "", ...o });
const at = new Date(2026, 11, 5, 14, 32).toISOString();

test("paperSource falls back from byDriver/fromRoad, explicit source wins", () => {
  assert.equal(paperSource(doc({ byDriver: true, fromRoad: false })), "driver_loading");
  assert.equal(paperSource(doc({ byDriver: true })), "driver_road");
  assert.equal(paperSource(doc({})), "office");
  assert.equal(paperSource(doc({ source: "supplier", byDriver: true })), "supplier");
});

test("paperLabel joins source, who and local time", () => {
  assert.equal(paperLabel(doc({ source: "supplier", addedBy: "ana@x.ro", addedAt: at })), "From the supplier · ana@x.ro · 14:32");
  assert.equal(paperLabel(doc({ source: "driver_loading", addedBy: "Driver Kovács István", addedAt: at })), "From the driver at loading · Kovács István · 14:32");
  assert.equal(paperLabel(doc({ byDriver: true })), "From the road");
  assert.equal(paperLabel(doc({})), "From the office");
});

test("fieldSourceLine words each origin", () => {
  assert.equal(fieldSourceLine({ from: "cmr" }), "from the CMR");
  assert.equal(fieldSourceLine({ from: "invoice" }), "from the invoice");
  assert.equal(fieldSourceLine({ from: "aviz" }), "from the delivery note");
  assert.equal(fieldSourceLine({ from: "operator", by: "ana@x.ro" }), "typed by ana@x.ro");
  assert.equal(fieldSourceLine({ from: "driver" }), "from the driver");
  assert.equal(fieldSourceLine(undefined), null);
});

test("formatUit groups 16 characters in fours, leaves others alone", () => {
  assert.equal(formatUit("6A1C2J4C97076297"), "6A1C-2J4C-9707-6297");
  assert.equal(formatUit("SHORT"), "SHORT");
});

test("a field read from the transport e-mail says so", () => {
  assert.equal(fieldSourceLine({ from: "request", documentId: "request" }), "from the transport e-mail");
});
