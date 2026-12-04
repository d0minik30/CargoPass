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
