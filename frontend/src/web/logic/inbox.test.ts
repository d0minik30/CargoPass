import { test } from "node:test";
import assert from "node:assert/strict";
import { deriveInbox, isClean, needsUit } from "./inbox.ts";
import { seedData } from "../services/mockSeed.ts";
import type { Shipment } from "../../types";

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
  assert.deepEqual(inbox.running.notNeeded, []); // the seed one is closed, so it sits in Closed
  assert.ok(inbox.running.closed.some((s) => s.id === "s-not-needed"));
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

const photo = (id: string, kind: "cmr" | "aviz" | "invoice", byDriver?: boolean) => ({ id, kind, uri: `/${id}`, ...(byDriver ? { byDriver } : {}) });
const driverDraft = (documents: Shipment["documents"]): Shipment => {
  const s = byId("s-demo");
  return { ...s, status: "draft", driverId: "d-1", checks: [], transport: { ...s.transport, plate: "AR21MKT" }, documents };
};

test("driver photos on a draft make a papers card first", () => {
  const s = driverDraft([photo("a", "cmr", true), photo("b", "aviz", true)]);
  const cards = deriveInbox([...seed(), s], NOW, () => "Kovács István").needsYou;
  assert.equal(cards[0].kind, "papers");
  assert.equal(cards[0].title, "New papers from Kovács István · AR21MKT");
  assert.equal(cards[0].reason, "2 photos from the driver");
});

test("one driver photo reads singular", () => {
  const s = driverDraft([photo("a", "cmr", true), photo("b", "invoice")]);
  assert.equal(deriveInbox([s], NOW).needsYou[0].reason, "1 photo from the driver");
});

test("unknown driver name falls back to the plate", () => {
  const s = driverDraft([photo("a", "cmr", true)]);
  assert.equal(deriveInbox([s], NOW).needsYou[0].title, "New papers · AR21MKT");
});

test("a draft without driver photos has no card", () => {
  const s = driverDraft([photo("a", "cmr"), photo("b", "invoice")]);
  assert.equal(deriveInbox([s], NOW).needsYou.length, 0);
});

test("once read, the papers card gives way to the usual card", () => {
  const s = { ...driverDraft([photo("a", "cmr", true)]), status: "needs_review" as const, checks: byId("s-demo").checks };
  assert.deepEqual(deriveInbox([s], NOW).needsYou.map((c) => c.kind), ["fix"]);
});

const noUit = (s: Shipment): Shipment => ({ ...s, declarationNeeded: { required: false } as Shipment["declarationNeeded"] });

test("needsUit: true for required and for null, false only for required false", () => {
  const s = byId("s-clean-1");
  assert.equal(needsUit({ ...s, declarationNeeded: { required: true } as Shipment["declarationNeeded"] }), true);
  assert.equal(needsUit({ ...s, declarationNeeded: null }), true);
  assert.equal(needsUit(noUit(s)), false);
});

test("closed no-UIT shipment is in running.closed, not notNeeded; ready one is notNeeded", () => {
  const closed = { ...noUit(byId("s-clean-1")), id: "c", status: "closed" as const };
  const ready = { ...noUit(byId("s-clean-2")), id: "r", status: "ready" as const };
  const closedUit = { ...byId("s-clean-3"), id: "cu", status: "closed" as const };
  const { running } = deriveInbox([closed, ready, closedUit], NOW);
  assert.deepEqual(running.notNeeded.map((s) => s.id), ["r"]);
  assert.deepEqual(running.closed.map((s) => s.id).sort(), ["c", "cu"]);
});

test("a document with source driver_loading (no byDriver) makes a papers card, counted once", () => {
  const loading = { ...photo("a", "cmr"), source: "driver_loading" as const };
  const both = { ...photo("b", "aviz", true), source: "driver_loading" as const };
  const s = driverDraft([loading, both, photo("c", "invoice")]);
  const card = deriveInbox([s], NOW).needsYou[0];
  assert.equal(card.kind, "papers");
  assert.equal(card.reason, "2 photos from the driver");
});

test("approved (ready) no-UIT shipment has no card and is in running.notNeeded", () => {
  const s = { ...noUit(byId("s-clean-1")), status: "ready" as const };
  assert.equal(isClean(s), false);
  const inbox = deriveInbox([s], NOW);
  assert.equal(inbox.needsYou.length, 0);
  assert.deepEqual(inbox.running.notNeeded.map((x) => x.id), ["s-clean-1"]);
});

test("needs_review no-UIT shipment with all checks ok is in the clean card", () => {
  const s = noUit(byId("s-clean-1"));
  assert.deepEqual(deriveInbox([s], NOW).needsYou.filter((c) => c.kind === "clean").map((c) => c.shipmentIds), [["s-clean-1"]]);
});

test("a needs_review no-UIT shipment is not listed in running.notNeeded", () => {
  const s = noUit(byId("s-clean-1"));
  assert.equal(s.status, "needs_review");
  assert.deepEqual(deriveInbox([s], NOW).running.notNeeded, []);
});

test("papers count uses one rule: a driver_road source counts", () => {
  const road = { ...photo("a", "cmr"), source: "driver_road" as const };
  const card = deriveInbox([driverDraft([road])], NOW).needsYou[0];
  assert.equal(card.reason, "1 photo from the driver");
});

test("a driver's papers draft with no photo yet shows a waiting papers card", () => {
  const s = { ...driverDraft([]), fromDriver: true };
  const cards = deriveInbox([s], NOW, () => "Kovács István").needsYou;
  assert.equal(cards[0].kind, "papers");
  assert.equal(cards[0].title, "Papers coming from Kovács István · AR21MKT");
  assert.equal(cards[0].reason, "Waiting for the photos");
});

test("an office draft left in Capture is listed under running.drafts", () => {
  const s = { ...driverDraft([photo("a", "invoice")]), driverId: null };
  const inbox = deriveInbox([s], NOW);
  assert.equal(inbox.needsYou.length, 0);
  assert.deepEqual(inbox.running.drafts.map((d) => d.id), [s.id]);
});

test("a driver's papers draft is not listed under running.drafts", () => {
  const s = driverDraft([photo("a", "cmr", true)]);
  assert.equal(deriveInbox([s], NOW).running.drafts.length, 0);
});
