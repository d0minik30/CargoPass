/**
 * db/shipments.repo.ts
 *
 * What: all SQL for the `shipments` table.
 * Why:  `status` and `driver_id` are real columns; the rest of the Shipment
 *       is JSON in `data`. This file joins them back into one object.
 */
import type { Shipment } from "../modules/shipments/shipments.types";
import type { Db } from "./database";

interface ShipmentRow {
  id: string;
  status: Shipment["status"];
  driverId: string | null;
  data: string;
  createdAt: string;
}

const SELECT_SHIPMENT = `
  SELECT id, status, driver_id AS driverId, data, created_at AS createdAt
  FROM shipments`;

function toShipment(row: ShipmentRow): Shipment {
  const rest = JSON.parse(row.data) as Omit<Shipment, "id" | "status" | "driverId" | "createdAt">;
  return { ...rest, id: row.id, status: row.status, driverId: row.driverId, createdAt: row.createdAt };
}

/** Columns first, everything else as JSON (no duplicate copies of the columns). */
function dataJson(s: Shipment): string {
  const { id: _id, status: _status, driverId: _driverId, createdAt: _createdAt, ...rest } = s;
  return JSON.stringify(rest);
}

export function listShipments(db: Db, limit = 200): Shipment[] {
  const rows = db.prepare(`${SELECT_SHIPMENT} ORDER BY created_at DESC, id LIMIT ?`).all(limit) as ShipmentRow[];
  return rows.map(toShipment);
}

/** A driver's trips: shipments assigned to them that left review (ready and later). */
/** The driver's trips: approved ones, and the papers they sent themselves (still in the office). */
export function listDriverShipments(db: Db, driverId: string): Shipment[] {
  const rows = db
    .prepare(
      `${SELECT_SHIPMENT} WHERE driver_id = ?
         AND (status NOT IN ('draft', 'needs_review') OR json_extract(data, '$.fromDriver') = 1)
       ORDER BY created_at DESC, id`,
    )
    .all(driverId) as ShipmentRow[];
  return rows.map(toShipment);
}

/** Every shipment of a driver, closed ones too (deleting a driver). */
export function listShipmentsOfDriver(db: Db, driverId: string): Shipment[] {
  const rows = db.prepare(`${SELECT_SHIPMENT} WHERE driver_id = ?`).all(driverId) as ShipmentRow[];
  return rows.map(toShipment);
}

export function findShipment(db: Db, id: string): Shipment | undefined {
  const row = db.prepare(`${SELECT_SHIPMENT} WHERE id = ?`).get(id) as ShipmentRow | undefined;
  return row ? toShipment(row) : undefined;
}

export function insertShipment(db: Db, s: Shipment): void {
  db.prepare(
    `INSERT INTO shipments (id, status, driver_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(s.id, s.status, s.driverId, dataJson(s), s.createdAt, new Date().toISOString());
}

export function saveShipment(db: Db, s: Shipment): void {
  db.prepare(`UPDATE shipments SET status = ?, driver_id = ?, data = ?, updated_at = ? WHERE id = ?`).run(
    s.status,
    s.driverId,
    dataJson(s),
    new Date().toISOString(),
    s.id,
  );
}

/** Deletes a shipment; its stored document files go with it (ON DELETE CASCADE). */
export function deleteShipment(db: Db, id: string): void {
  db.prepare(`DELETE FROM shipments WHERE id = ?`).run(id);
}

export function countShipments(db: Db): number {
  return (db.prepare(`SELECT COUNT(*) AS n FROM shipments`).get() as { n: number }).n;
}

