import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore, MOCK_KEY, type KeyValue } from "./mockStore.ts";
import { seedData, mockUit } from "./mockSeed.ts";

const memory = (): KeyValue => {
  const m = new Map<string, string>();
  return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) };
};

test("read returns the seed when storage is empty", () => {
  const store = createStore(memory(), seedData);
  assert.equal(store.read().shipments.length, seedData().shipments.length);
});

test("write then read round-trips", () => {
  const store = createStore(memory(), seedData);
  const data = store.read();
  data.shipments[0].status = "closed";
  store.write(data);
  assert.equal(store.read().shipments[0].status, "closed");
});

test("reset restores the seed after writes", () => {
  const store = createStore(memory(), seedData);
  const data = store.read();
  data.shipments[0].status = "closed";
  store.write(data);
  store.reset();
  assert.equal(store.read().shipments[0].status, seedData().shipments[0].status);
});

test("read reseeds when the stored version differs", () => {
  const kv = memory();
  kv.set(MOCK_KEY, JSON.stringify({ version: 0, shipments: [], drivers: [] }));
  assert.equal(createStore(kv, seedData).read().version, seedData().version);
});

test("mockUit appends two checksum digits", () => {
  const uit = mockUit("4K7PQ2XRT9M3LF");
  assert.equal(uit.length, 16);
  assert.ok(uit.startsWith("4K7PQ2XRT9M3LF"));
  assert.match(uit, /^[0-9ACDEFHJKLMNPQRTUVWXY]{14}[0-9]{2}$/);
});
