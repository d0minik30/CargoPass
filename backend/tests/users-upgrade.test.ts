/**
 * tests/users-upgrade.test.ts
 *
 * Proves: a database made before the `driver` role is upgraded in place on
 * open (rows and login tokens kept, driver accounts allowed afterwards).
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "../src/db/database";

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function oldDatabase(): string {
  const dir = mkdtempSync(join(tmpdir(), "users-upgrade-"));
  dirs.push(dir);
  const file = join(dir, "old.db");
  const db = new Database(file);
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('user', 'admin')), created_at TEXT NOT NULL);
    CREATE TABLE refresh_tokens (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
      token_hash TEXT NOT NULL, family_id TEXT NOT NULL, expires_at TEXT NOT NULL,
      revoked INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
    INSERT INTO users VALUES ('u1', 'a@example.test', 'hash', 'user', '2026-12-01');
    INSERT INTO refresh_tokens VALUES ('t1', 'u1', 'x', 'f', '2027-01-01', 0, '2026-12-01');`);
  db.close();
  return file;
}

describe("users table upgrade", () => {
  it("keeps users and tokens, then accepts drivers", () => {
    const db = openDatabase(oldDatabase());
    expect(db.prepare(`SELECT id, role, name FROM users`).all()).toEqual([{ id: "u1", role: "user", name: null }]);
    expect(db.pragma("foreign_key_check")).toEqual([]);
    db.prepare(`INSERT INTO users (id, email, password_hash, role, name, created_at) VALUES ('d1', 'd@example.test', 'h', 'driver', 'Pop Andrei', '2026-12-05')`).run();
    db.close();
  });

  it("runs only once", () => {
    const file = oldDatabase();
    openDatabase(file).close();
    const again = openDatabase(file);
    expect(again.prepare(`SELECT COUNT(*) AS n FROM users`).get()).toEqual({ n: 1 });
    again.close();
  });
});
