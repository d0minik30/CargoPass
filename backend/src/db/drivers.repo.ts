/**
 * db/drivers.repo.ts
 *
 * What: all SQL for drivers and their phone sessions. A driver logs in with a personal code: the
 *       table keeps its HMAC (code_hash), never the code; a session keeps the SHA-256 of its secret.
 */
import type { Db } from "./database";

export interface DriverRow {
  id: string;
  name: string;
  /** The driver's usual truck, set by the office; null = none given. */
  plate: string | null;
}

export interface DriverSessionRow {
  id: string;
  driverId: string;
  secretHash: string;
}

export function listDrivers(db: Db): Array<DriverRow & { hasCode: boolean }> {
  const rows = db.prepare(`SELECT id, name, plate, code_hash IS NOT NULL AS hasCode FROM drivers ORDER BY name`).all() as Array<DriverRow & { hasCode: number }>;
  return rows.map((r) => ({ id: r.id, name: r.name, plate: r.plate, hasCode: r.hasCode === 1 }));
}

export function insertDriver(db: Db, driver: Omit<DriverRow, "plate"> & { plate?: string | null }, codeHash: string | null = null): void {
  db.prepare(`INSERT INTO drivers (id, name, code_hash, plate) VALUES (?, ?, ?, ?)`).run(driver.id, driver.name, codeHash, driver.plate ?? null);
}

export function driverExists(db: Db, id: string): boolean {
  return db.prepare(`SELECT 1 FROM drivers WHERE id = ?`).get(id) !== undefined;
}

export function findDriver(db: Db, id: string): DriverRow | undefined {
  return db.prepare(`SELECT id, name, plate FROM drivers WHERE id = ?`).get(id) as DriverRow | undefined;
}

export function findDriverByCodeHash(db: Db, codeHash: string): DriverRow | undefined {
  return db.prepare(`SELECT id, name, plate FROM drivers WHERE code_hash = ?`).get(codeHash) as DriverRow | undefined;
}

/** A new code: the old one stops working and every phone logged in with it is logged out. */
export function setDriverCode(db: Db, id: string, codeHash: string): void {
  db.transaction(() => {
    db.prepare(`UPDATE drivers SET code_hash = ? WHERE id = ?`).run(codeHash, id);
    db.prepare(`DELETE FROM driver_sessions WHERE driver_id = ?`).run(id);
  })();
}

export function updateDriverRow(db: Db, id: string, name: string, plate: string | null): void {
  db.prepare(`UPDATE drivers SET name = ?, plate = ? WHERE id = ?`).run(name, plate, id);
}

export function deleteDriverRow(db: Db, id: string): void {
  db.prepare(`DELETE FROM drivers WHERE id = ?`).run(id);
}

export function insertDriverSession(db: Db, session: DriverSessionRow): void {
  db.prepare(`INSERT INTO driver_sessions (id, driver_id, secret_hash, created_at) VALUES (?, ?, ?, ?)`).run(
    session.id, session.driverId, session.secretHash, new Date().toISOString(),
  );
}

export function findDriverSession(db: Db, id: string): DriverSessionRow | undefined {
  return db.prepare(`SELECT id, driver_id AS driverId, secret_hash AS secretHash FROM driver_sessions WHERE id = ?`).get(id) as DriverSessionRow | undefined;
}

export function deleteDriverSession(db: Db, id: string): void {
  db.prepare(`DELETE FROM driver_sessions WHERE id = ?`).run(id);
}
