import { test } from "node:test";
import assert from "node:assert/strict";
import type { DriverTrip } from "../../types";
import { roadNotices, tripUpdates } from "./tripUpdates.ts";
import { ro } from "../i18n/strings.ts";

// A UIT started today, so it is running whenever the tests run.
const today = new Date().toISOString().slice(0, 10);
const trip = (over: Partial<DriverTrip>): DriverTrip => ({
  id: "t1", status: "ready", routeFrom: "Petea", routeTo: "Cluj-Napoca", clientName: "BuildCo SRL", plate: "CJ12ABC",
  uit: null, uitStartDate: null, uitValidityDays: null, documentCount: 0, truckChange: null,
  declarationNeeded: { required: true, reason: "1,120 kg > 500 kg", grossKg: 1120 }, ...over,
});
const declared = (over: Partial<DriverTrip> = {}) => trip({ status: "declared", uit: "4P7RCN1V8H2L5E25", uitStartDate: today, uitValidityDays: 15, ...over });

test("the first check after start notifies nothing", () => {
  assert.deepEqual(tripUpdates(null, [declared()]), []);
});

test("a UIT arriving notifies once, for that trip", () => {
  const updates = tripUpdates([trip({})], [declared()]);
  assert.deepEqual(updates.map((u) => [u.id, u.tripId, u.title]), [["upd-t1-uit", "t1", "UIT received"]]);
  assert.equal(updates[0].body, "Petea → Cluj-Napoca, truck CJ12ABC. You can leave.");
  assert.deepEqual(tripUpdates([declared()], [declared()]), []);
});

test("a new trip that already has its UIT notifies; papers the driver just sent do not", () => {
  assert.equal(tripUpdates([], [declared({ id: "t2" })])[0].id, "upd-t2-uit");
  assert.deepEqual(tripUpdates([], [trip({ id: "t3", status: "draft", declarationNeeded: null })]), []);
});

const noUit = { status: "ready" as const, declarationNeeded: { required: false, reason: "420 kg", grossKg: 420 } };

test("no UIT needed is a notice that stays until Delivered, not a one-off update", () => {
  assert.deepEqual(tripUpdates([trip({ status: "needs_review", declarationNeeded: null })], [trip(noUit)]), []);
  const notices = roadNotices([trip(noUit), declared({ id: "t2" }), trip({ ...noUit, id: "t3", status: "delivered" })]);
  assert.deepEqual(notices.map((n) => [n.id, n.tripId, n.title]), [["road-t1", "t1", "No UIT needed"]]);
  assert.equal(notices[0].body, "Petea → Cluj-Napoca: you can leave without a UIT. Tap here, then Delivered at unloading.");
  assert.deepEqual(roadNotices([trip({ ...noUit, truckChange: { plate: "B99XYZ" } })]).length, 1);
  assert.deepEqual(roadNotices([trip({ declarationNeeded: null })]), []);
});

test("truck change approved or refused, and closed each notify", () => {
  const asked = declared({ truckChange: { plate: "B99XYZ" } });
  const approved = tripUpdates([asked], [declared({ plate: "B99XYZ" })]);
  assert.deepEqual(approved.map((u) => [u.title, u.body]), [["Truck change approved", "The UIT now names truck B99XYZ."]]);
  const refused = tripUpdates([asked], [declared()]);
  assert.deepEqual(refused.map((u) => [u.title, u.body]), [["Truck change refused", "Keep driving truck CJ12ABC, or call the office."]]);

  assert.equal(tripUpdates([declared({ status: "delivered" })], [declared({ status: "closed" })])[0].title, "Trip closed");
});

test("the driver's own taps notify nothing: delivered, or a truck change just sent", () => {
  assert.deepEqual(tripUpdates([declared()], [declared({ status: "delivered" })]), []);
  assert.deepEqual(tripUpdates([declared()], [declared({ truckChange: { plate: "B99XYZ" } })]), []);
});

test("updates come in the driver's language", () => {
  const [update] = tripUpdates([trip({})], [declared()], ro);
  assert.equal(update.title, "UIT primit");
  assert.equal(update.body, "Petea → Cluj-Napoca, camion CJ12ABC. Poți pleca.");
});
