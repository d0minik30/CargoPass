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
import { refreshDemoDates, seedDemoShipments } from "./demoShipments";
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
  seedDemoShipments(db);
  refreshDemoDates(db);
  return db;
}
