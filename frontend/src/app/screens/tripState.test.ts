import { test } from "node:test";
import assert from "node:assert/strict";
import type { DriverTrip } from "../../types";
import { TRIP_ORDER, canDeliver, tripState } from "./tripState.ts";

const trip = (over: Partial<DriverTrip>): DriverTrip => ({
  id: "t1", status: "ready", routeFrom: "Petea", routeTo: "Oradea", clientName: "BuildCo SRL", plate: "BH07XYZ",
  uit: null, uitStartDate: null, uitValidityDays: null, documentCount: 0, truckChange: null, declarationNeeded: null, ...over,
});
const noUit = { required: false, reason: "420 kg, 6,200 lei: below both thresholds" };

test("a ready trip that needs no declaration is drivable with no UIT", () => {
  assert.equal(tripState(trip({ declarationNeeded: noUit })), "noUit");
});

test("not worked out yet (null), or missing in an old saved copy, is NOT no-UIT", () => {
  assert.equal(tripState(trip({ declarationNeeded: null })), "waiting");
  assert.equal(tripState(trip({ declarationNeeded: undefined as unknown as null })), "waiting");
});

test("a ready trip that needs a UIT waits for the office", () => {
  assert.equal(tripState(trip({ declarationNeeded: { required: true, reason: "740 kg > 500 kg" } })), "waiting");
});

test("after Delivered a no-UIT trip is delivered, then closed", () => {
  assert.equal(tripState(trip({ status: "delivered", declarationNeeded: noUit })), "delivered");
  assert.equal(tripState(trip({ status: "closed", declarationNeeded: noUit })), "closed");
});

test("no-UIT trips sort with the declared ones (both drivable)", () => {
  assert.equal(TRIP_ORDER.noUit, TRIP_ORDER.declared);
});

test("Delivered waits while a truck change is not approved or refused yet", () => {
  const declared = trip({ status: "declared", uit: "4P7RCN1V8H2L5E25", uitStartDate: "2099-01-01", uitValidityDays: 15 });
  assert.equal(canDeliver(declared), true);
  assert.equal(canDeliver({ ...declared, truckChange: { plate: "CJ34XYZ" } }), false);
  assert.equal(canDeliver(trip({ declarationNeeded: noUit })), true);
  assert.equal(canDeliver(trip({ declarationNeeded: null })), false); // waiting for the office
  assert.equal(canDeliver(trip({ status: "delivered", declarationNeeded: noUit })), false);
});
