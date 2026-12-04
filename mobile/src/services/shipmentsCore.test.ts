import { test } from "node:test";
import assert from "node:assert/strict";
import { applyLocalChecks, mustBeIn, toDriverTrip } from "./shipmentsCore.ts";
import { seedData } from "./mockSeed.ts";
import { isClean } from "../operator/inbox.ts";

const base = () => structuredClone(seedData().shipments.find((s) => s.id === "s-clean-1")!);

test("plate with spaces is an error", () => {
  const s = base();
  s.transport.plate = "HU ABC 123";
  const c = applyLocalChecks(s).find((x) => x.field === "transport.plate");
  assert.deepEqual([c?.level, c?.message], ["error", "No spaces allowed"]);
});

test("ncCode with spaces is normalised and ok", () => {
  const s = base();
  s.goods[0].ncCode = "3214 10 10";
  assert.equal(applyLocalChecks(s).some((c) => c.field === "goods.0.ncCode" && c.level === "error"), false);
});

test("bad ncCode length is an error", () => {
  const s = base();
  s.goods[0].ncCode = "12345";
  assert.equal(applyLocalChecks(s).find((c) => c.field === "goods.0.ncCode")?.level, "error");
});

test("gross below net is an error", () => {
  const s = base();
  s.goods[0].netKg = 100;
  s.goods[0].grossKg = 90;
  assert.equal(applyLocalChecks(s).find((c) => c.field === "goods.0.grossKg")?.level, "error");
});

test("a clean shipment has no errors", () => {
  const s = base();
  assert.equal(applyLocalChecks(s).some((c) => c.level !== "ok"), false);
});

test("toDriverTrip carries no prices or partner", () => {
  const s = seedData().shipments.find((x) => x.id === "s-road-1")!;
  const trip = toDriverTrip(s);
  assert.equal(Object.keys(trip).some((k) => /value|partner/i.test(k)), false);
  assert.equal(trip.uit, s.uit);
  assert.equal(trip.routeFrom, "Petea");
  assert.equal(trip.routeTo, "Oradea");
});

test("every clean seed shipment passes the local checks", () => {
  const clean = seedData().shipments.filter(isClean);
  assert.ok(clean.length > 0);
  for (const s of clean) assert.equal(applyLocalChecks(s).some((c) => c.level === "error"), false, s.id);
});

test("mustBeIn allows listed statuses and throws its message otherwise", () => {
  const s = base();
  s.status = "ready";
  assert.doesNotThrow(() => mustBeIn(s, ["ready"], "x"));
  s.status = "declared";
  assert.throws(() => mustBeIn(s, ["ready"], "Approve the shipment first"), /Approve the shipment first/);
});
