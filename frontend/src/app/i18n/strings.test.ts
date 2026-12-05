import { test } from "node:test";
import assert from "node:assert/strict";
import { en, ro } from "./strings.ts";

test("Romanian counts: 1, 2-19, then 'de' from 20", () => {
  assert.equal(ro.countdown.daysLeft(1), "1 zi rămasă");
  assert.equal(ro.countdown.daysLeft(14), "14 zile rămase");
  assert.equal(ro.countdown.daysLeft(20), "20 de zile rămase");
  assert.equal(ro.trips.photosSent(1), "1 fotografie trimisă");
  assert.equal(ro.trips.photosSent(3), "3 fotografii trimise");
  assert.equal(ro.papers.sendN(2), "Trimite 2 fotografii");
});

test("English counts stay as before", () => {
  assert.equal(en.countdown.daysLeft(1), "1 day left");
  assert.equal(en.countdown.daysLeft(14), "14 days left");
  assert.equal(en.trips.photosSent(2), "2 photos sent");
});

test("every Romanian text differs from the English one where a translation is expected", () => {
  assert.notEqual(ro.trip.delivered, en.trip.delivered);
  assert.notEqual(ro.picker.title, en.picker.title);
  assert.equal(ro.locale, "ro-RO");
});
