import { test } from "node:test";
import assert from "node:assert/strict";
import { createSavedTrips, type TripStorage } from "./savedTrips.ts";
import type { DriverTrip } from "../../types";

function memory(): TripStorage & { data: Map<string, string>; writes: number } {
  const data = new Map<string, string>();
  const store = {
    data,
    writes: 0,
    async getItem(k: string) { return data.get(k) ?? null; },
    async setItem(k: string, v: string) { store.writes++; data.set(k, v); },
    async removeItem(k: string) { data.delete(k); },
  };
  return store;
}

const trip = (id: string, uit: string | null): DriverTrip => ({
  id, status: uit ? "declared" : "ready", routeFrom: "Nădlac II", routeTo: "Arad", clientName: "Client SRL",
  plate: "AR21MKT", uit, uitStartDate: uit ? "2026-12-05" : null, uitValidityDays: uit ? 15 : null,
  documentCount: 0, truckChange: null, declarationNeeded: null,
});

test("a saved list comes back with its time, per driver", async () => {
  const saved = createSavedTrips(memory(), () => new Date("2026-12-05T12:32:00Z"));
  await saved.save("d-1", [trip("s-1", "4K7PQ2XRT9M3LF")]);
  assert.deepEqual(await saved.read("d-1"), { savedAt: "2026-12-05T12:32:00.000Z", trips: [trip("s-1", "4K7PQ2XRT9M3LF")] });
  assert.equal(await saved.read("d-2"), null);
});

test("the 3 s poll writes only when the list changed", async () => {
  const store = memory();
  const saved = createSavedTrips(store);
  await saved.save("d-1", [trip("s-1", null)]);
  await saved.save("d-1", [trip("s-1", null)]);
  assert.equal(store.writes, 1);
  await saved.save("d-1", [trip("s-1", "4K7PQ2XRT9M3LF")]);
  assert.equal(store.writes, 2);
});

test("unreadable or broken storage never throws", async () => {
  const store = memory();
  const saved = createSavedTrips(store);
  store.data.set("hackapp.driver.trips.d-1", "{not json");
  assert.equal(await saved.read("d-1"), null);
  store.data.set("hackapp.driver.trips.d-1", JSON.stringify({ savedAt: 1, trips: "x" }));
  assert.equal(await saved.read("d-1"), null);
  const broken = createSavedTrips({ ...store, setItem: async () => { throw new Error("full"); } });
  await broken.save("d-1", [trip("s-1", null)]); // no throw
});

test("Not you? forgets the driver's saved trips", async () => {
  const saved = createSavedTrips(memory());
  await saved.save("d-1", [trip("s-1", null)]);
  await saved.forget("d-1");
  assert.equal(await saved.read("d-1"), null);
});
