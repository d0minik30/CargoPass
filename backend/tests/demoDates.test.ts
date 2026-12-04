/**
 * tests/demoDates.test.ts
 *
 * Proves: on a later server start the demo shipments' dates move with today, so the UIT
 * countdowns read the same as on seeding day; operators' own shipments are not touched.
 */
import { describe, expect, it } from "vitest";
import { openDatabase } from "../src/db/database";
import { refreshDemoDates } from "../src/db/demoShipments";
import { findShipment, insertShipment } from "../src/db/shipments.repo";
import type { Shipment } from "../src/modules/shipments/shipments.types";

const plus = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString();

describe("demo dates follow the server start", () => {
  it("three days after seeding, every demo date has moved three days", () => {
    const db = openDatabase(":memory:"); // seeded today
    const before = findShipment(db, "s-expiring")!;
    const own: Shipment = { ...findShipment(db, "s-demo")!, id: "s-own" };
    insertShipment(db, own);

    const later = new Date(Date.now() + 3 * 86_400_000);
    expect(refreshDemoDates(db, later)).toBe(8);
    const after = findShipment(db, "s-expiring")!;
    expect(after.createdAt).toBe(plus(before.createdAt, 3));
    expect(after.uitStartDate).toBe(plus(`${before.uitStartDate!}T00:00:00.000Z`, 3).slice(0, 10));
    expect(after.transport.date).toBe(after.uitStartDate);
    expect(after.audit[0]?.at).toBe(plus(before.audit[0]!.at, 3));
    expect(after.uit).toBe(before.uit);

    expect(findShipment(db, "s-own")).toEqual(own);
    expect(refreshDemoDates(db, later)).toBe(0); // already current
    db.close();
  });
});
