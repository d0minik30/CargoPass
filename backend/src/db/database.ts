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
  upgradeUsersTable(db);
  return db;
}

/**
 * Databases created before the `driver` role have the old users table (no
 * `name`, role check without 'driver'). SQLite cannot change a CHECK, so the
 * table is rebuilt once, keeping every row. New databases skip this.
 */
function upgradeUsersTable(db: Db): void {
  const row = db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'`).get() as { sql: string };
  if (row.sql.includes("'driver'")) return;
  db.pragma("foreign_keys = OFF");
  const createUsers = /CREATE TABLE IF NOT EXISTS users \(.*?\n\);/s.exec(SCHEMA_SQL)![0];
  db.transaction(() => {
    db.exec(createUsers.replace("users (", "users_new ("));
    db.exec(`INSERT INTO users_new (id, email, password_hash, role, created_at)
             SELECT id, email, password_hash, role, created_at FROM users`);
    db.exec(`DROP TABLE users`);
    db.exec(`ALTER TABLE users_new RENAME TO users`);
  })();
  db.pragma("foreign_keys = ON");
}
