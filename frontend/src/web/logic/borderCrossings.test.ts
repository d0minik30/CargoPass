import assert from "node:assert/strict";
import { test } from "node:test";
import { BORDER_CROSSINGS, crossingLabel, searchCrossings } from "./borderCrossings.ts";

const codes = (q: string) => searchCrossings(q).map(([n]) => n);

test("an empty search lists all 38, Hungarian crossings first", () => {
  const all = searchCrossings("");
  assert.equal(all.length, BORDER_CROSSINGS.length);
  assert.deepEqual(all.slice(0, 2).map(([, , side]) => side), ["HU", "HU"]);
  assert.ok(all.findIndex(([, , side]) => side !== "HU") > 0);
});

test("names match without diacritics and ignoring case", () => {
  assert.deepEqual(codes("bors"), [2, 38]);
  assert.deepEqual(codes("NADLAC"), [4, 37]);
});

test("a number finds that code first", () => {
  assert.equal(codes("2")[0], 2);
  assert.ok(codes("2").includes(12));
});

test("a country code finds its crossings", () => {
  assert.ok(codes("bg").length > 0);
  assert.ok(searchCrossings("bg").every(([, , side]) => side === "BG"));
});

test("label shows code, name and neighbour", () => {
  assert.equal(crossingLabel([2, "Borș", "HU"]), "2 · Borș (HU)");
  assert.equal(crossingLabel([35, "Constanța Sud Agigea", null]), "35 · Constanța Sud Agigea");
});
