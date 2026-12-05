/**
 * db/drivers.repo.ts
 *
 * What: all SQL for drivers (no login, just id and name).
 */
import type { Db } from "./database";

export interface DriverRow {
  id: string;
  name: string;
}

export function listDrivers(db: Db): DriverRow[] {
  return db.prepare(`SELECT id, name FROM drivers ORDER BY name`).all() as DriverRow[];
}

export function insertDriver(db: Db, driver: DriverRow): void {
  db.prepare(`INSERT INTO drivers (id, name) VALUES (?, ?)`).run(driver.id, driver.name);
}

export function driverExists(db: Db, id: string): boolean {
  return db.prepare(`SELECT 1 FROM drivers WHERE id = ?`).get(id) !== undefined;
}

export function findDriver(db: Db, id: string): DriverRow | undefined {
  return db.prepare(`SELECT id, name FROM drivers WHERE id = ?`).get(id) as DriverRow | undefined;
}

export function renameDriverRow(db: Db, id: string, name: string): void {
  db.prepare(`UPDATE drivers SET name = ? WHERE id = ?`).run(name, id);
}

export function deleteDriverRow(db: Db, id: string): void {
  db.prepare(`DELETE FROM drivers WHERE id = ?`).run(id);
}
