/**
 * db/database.ts
 *
 * What: opens the SQLite database file and makes sure all tables exist.
 * Why:  one place that configures the database safely. Every query in the
 *       project uses prepared statements with `?` placeholders, so user
 *       input is never glued into SQL text (no SQL injection).
 */
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { SCHEMA_SQL } from "./schema";

export type Db = Database.Database;

/** Pass ":memory:" for a throw-away database (used by the tests). */
export function openDatabase(path: string): Db {
  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true });
  }
  const db = new Database(path);
  // WAL = readers do not block the writer; better availability under load.
  db.pragma("journal_mode = WAL");
  // Enforce REFERENCES between tables (off by default in SQLite).
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA_SQL);
  addMissingColumns(db);
  removeOldDemoData(db);
  return db;
}

/** Columns added after a database was first made (CREATE TABLE IF NOT EXISTS leaves old tables as they were). */
function addMissingColumns(db: Db): void {
  const driverColumns = (db.prepare(`PRAGMA table_info(drivers)`).all() as Array<{ name: string }>).map((c) => c.name);
  if (!driverColumns.includes("code_hash")) db.exec(`ALTER TABLE drivers ADD COLUMN code_hash TEXT`);
  if (!driverColumns.includes("plate")) db.exec(`ALTER TABLE drivers ADD COLUMN plate TEXT`);
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_drivers_code_hash ON drivers(code_hash)`);
}

/** Ids of the demo data older versions inserted at start (shipments, then their two drivers). */
const OLD_DEMO_SHIPMENTS = ["s-demo", "s-clean-1", "s-clean-2", "s-clean-3", "s-expiring", "s-road-1", "s-road-2", "s-not-needed"];
const OLD_DEMO_DRIVERS = ["d-1", "d-2"];

/**
 * The app starts empty now: a database made by an older version loses its demo shipments (photos
 * go with them, ON DELETE CASCADE) and the two demo drivers, unless a real shipment uses them.
 */
function removeOldDemoData(db: Db): void {
  const marks = (n: number) => Array(n).fill("?").join(", ");
  db.transaction(() => {
    db.prepare(`DELETE FROM shipments WHERE id IN (${marks(OLD_DEMO_SHIPMENTS.length)})`).run(...OLD_DEMO_SHIPMENTS);
    db.prepare(
      `DELETE FROM drivers WHERE id IN (${marks(OLD_DEMO_DRIVERS.length)}) AND id NOT IN (SELECT driver_id FROM shipments WHERE driver_id IS NOT NULL)`,
    ).run(...OLD_DEMO_DRIVERS);
  })();
}
