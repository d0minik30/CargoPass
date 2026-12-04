import { test } from "node:test";
import assert from "node:assert/strict";
import { deriveInbox, isClean } from "./inbox.ts";
import { seedData } from "../services/mockSeed.ts";
import type { Shipment } from "../types";

const NOW = new Date(2026, 11, 5, 10, 0, 0);
const seed = () => seedData(NOW).shipments;
const byId = (id: string): Shipment => seed().find((s) => s.id === id)!;
const cardFor = (cards: ReturnType<typeof deriveInbox>["needsYou"], id: string) => cards.find((c) => c.shipmentIds.includes(id));

test("demo shipment is a fix card with both errors in the reason", () => {
  const card = cardFor(deriveInbox(seed(), NOW).needsYou, "s-demo")!;
  assert.equal(card.kind, "fix");
  assert.match(card.reason, /No spaces allowed/);
  assert.match(card.reason, /NC code is missing/);
});

test("three clean seed shipments make one clean card with three ids", () => {
  const clean = deriveInbox(seed(), NOW).needsYou.filter((c) => c.kind === "clean");
  assert.equal(clean.length, 1);
  assert.deepEqual(clean[0].shipmentIds.sort(), ["s-clean-1", "s-clean-2", "s-clean-3"]);
});

test("clean shipment without a driver is not clean and becomes fix", () => {
  const s = { ...byId("s-clean-1"), driverId: null };
  assert.equal(isClean(s), false);
  assert.equal(deriveInbox([s], NOW).needsYou[0].kind, "fix");
});

test("UIT 14 days into 15 is expiring with \"Expires tomorrow\"", () => {
  const card = cardFor(deriveInbox(seed(), NOW).needsYou, "s-expiring")!;
  assert.equal(card.kind, "expiring");
  assert.equal(card.reason, "Expires tomorrow");
});

test("expired UIT shows \"Expired, re-declare\" and is not on the road", () => {
  const s = { ...byId("s-expiring"), uitStartDate: "2026-11-01" };
  const inbox = deriveInbox([s], NOW);
  assert.equal(inbox.needsYou[0].reason, "Expired, re-declare");
  assert.equal(inbox.running.onTheRoad.length, 0);
});

test("delivered with no confirmation is a delivered card; confirmed delivery is not", () => {
  const s = { ...byId("s-road-1"), status: "delivered" as const };
  assert.equal(deriveInbox([s], NOW).needsYou[0].kind, "delivered");
  assert.equal(deriveInbox([{ ...s, confirmation: "full" }], NOW).needsYou.length, 0);
});

test("not-needed shipment is in running.notNeeded, not in needsYou", () => {
  const inbox = deriveInbox(seed(), NOW);
  assert.deepEqual(inbox.running.notNeeded.map((s) => s.id), ["s-not-needed"]);
  assert.equal(cardFor(inbox.needsYou, "s-not-needed"), undefined);
  assert.deepEqual(inbox.running.onTheRoad.map((s) => s.id).sort(), ["s-road-1", "s-road-2"]);
});

test("truck change card, check card and ordering", () => {
  const warn = { ...byId("s-clean-1"), id: "w", checks: [{ field: "goods", level: "warning" as const, message: "Weight differs" }] };
  const truck = { ...byId("s-road-1"), truckChange: { plate: "CJ 99 NEW" } };
  const kinds = deriveInbox(seed().concat(warn, truck), NOW).needsYou.map((c) => c.kind);
  assert.deepEqual(kinds, ["fix", "expiring", "truck", "check", "clean"]);
});

test("approved (ready) shipment with plate and driver is in the clean card", () => {
  const s = { ...byId("s-clean-1"), status: "ready" as const };
  const clean = deriveInbox([s], NOW).needsYou.filter((c) => c.kind === "clean");
  assert.deepEqual(clean.map((c) => c.shipmentIds), [["s-clean-1"]]);
  assert.equal(clean[0].title, "1 shipment ready");
});

test("approved (ready) shipment without a driver is a fix card, not clean", () => {
  const s = { ...byId("s-clean-1"), status: "ready" as const, driverId: null };
  assert.equal(isClean(s), false);
  const cards = deriveInbox([s], NOW).needsYou;
  assert.deepEqual(cards.map((c) => c.kind), ["fix"]);
  assert.match(cards[0].reason, /Driver is not assigned/);
});
