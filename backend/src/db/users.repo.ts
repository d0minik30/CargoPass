/**
 * db/users.repo.ts
 *
 * What: all SQL that touches the `users` table.
 * Why:  keeping SQL in small "repository" files means the rest of the code
 *       never builds queries by hand, and every query here is parameterised.
 */
import type { Db } from "./database";

/** Exactly two roles: normal users and admins (who can see everything). */
export const ROLES = ["user", "admin"] as const;
export type Role = (typeof ROLES)[number];

export interface UserRow {
  id: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: string;
}

const SELECT_USER = `
  SELECT id, email, password_hash AS passwordHash, role, created_at AS createdAt
  FROM users`;

export function findUserByEmail(db: Db, email: string): UserRow | undefined {
  return db.prepare(`${SELECT_USER} WHERE email = ?`).get(email.toLowerCase()) as UserRow | undefined;
}

export function findUserById(db: Db, id: string): UserRow | undefined {
  return db.prepare(`${SELECT_USER} WHERE id = ?`).get(id) as UserRow | undefined;
}

export function insertUser(db: Db, user: UserRow): void {
  db.prepare(`INSERT INTO users (id, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)`).run(
    user.id,
    user.email.toLowerCase(),
    user.passwordHash,
    user.role,
    user.createdAt,
  );
}

export function updateUserPassword(db: Db, userId: string, passwordHash: string): void {
  db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(passwordHash, userId);
}

/** The one office account used when OFFICE_LOGIN=off. "!" is no argon2 hash: nobody can log in as it. */
export const OFFICE_USER = { id: "u-office", email: "office@office.local", role: "admin" as Role };

/** Creates the office account once; returns it. */
export function ensureOfficeUser(db: Db): UserRow {
  db.prepare(`INSERT OR IGNORE INTO users (id, email, password_hash, role, created_at) VALUES (?, ?, '!', ?, ?)`).run(
    OFFICE_USER.id,
    OFFICE_USER.email,
    OFFICE_USER.role,
    new Date().toISOString(),
  );
  return findUserById(db, OFFICE_USER.id)!;
}
