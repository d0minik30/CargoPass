import { test } from "node:test";
import assert from "node:assert/strict";
import type { DriverTrip } from "../../types";
import { planReminders } from "./expiryReminders.ts";
import { ro } from "../i18n/strings.ts";

const trip = (over: Partial<DriverTrip>): DriverTrip => ({
  id: "t1", status: "declared", routeFrom: "Petea", routeTo: "Cluj-Napoca", clientName: "BuildCo SRL", plate: "CJ12ABC",
  uit: "4P7RCN1V8H2L5E25", uitStartDate: "2026-12-05", uitValidityDays: 5, documentCount: 0, truckChange: null, declarationNeeded: null, ...over,
});
const at = (y: number, m: number, d: number, h = 0) => new Date(y, m - 1, d, h);

test("a declared UIT gets a reminder at 08:00 with 2 days left and on its last day", () => {
  // Valid 5 days from 5 Dec: last valid day 9 Dec.
  const plan = planReminders([trip({})], at(2026, 12, 5, 10));
  assert.deepEqual(plan.map((r) => [r.id, r.at.getTime()]), [
    ["uit-t1-2days", at(2026, 12, 8, 8).getTime()],
    ["uit-t1-last", at(2026, 12, 9, 8).getTime()],
  ]);
  assert.match(plan[0].body, /Petea → Cluj-Napoca expires in 2 days/);
  assert.match(plan[1].body, /expires tonight/);
});

test("reminders already in the past are skipped", () => {
  const plan = planReminders([trip({})], at(2026, 12, 8, 9));
  assert.deepEqual(plan.map((r) => r.id), ["uit-t1-last"]);
});

test("trips without a running UIT get none: waiting, delivered, closed", () => {
  const now = at(2026, 12, 5, 10);
  assert.equal(planReminders([trip({ status: "ready", uit: null, uitStartDate: null, uitValidityDays: null })], now).length, 0);
  assert.equal(planReminders([trip({ status: "delivered" })], now).length, 0);
  assert.equal(planReminders([trip({ status: "closed" })], now).length, 0);
});

test("reminders come in the driver's language", () => {
  const plan = planReminders([trip({})], at(2026, 12, 5, 10), ro);
  assert.equal(plan[0].title, "UIT-ul expiră în 2 zile");
  assert.match(plan[1].body, /expiră la noapte/);
});
