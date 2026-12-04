/**
 * db/refreshTokens.repo.ts
 *
 * What: all SQL that touches the `refresh_tokens` table.
 * Why:  refresh tokens are stored only as hashes and grouped in "families"
 *       (one family per login) so a whole family can be revoked at once
 *       when token theft is detected.
 */
import type { Db } from "./database";

export interface RefreshTokenRow {
  id: string;
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: string;
  revoked: 0 | 1;
  createdAt: string;
}

export function insertRefreshToken(db: Db, row: Omit<RefreshTokenRow, "revoked">): void {
  db.prepare(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, family_id, expires_at, revoked, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
  ).run(row.id, row.userId, row.tokenHash, row.familyId, row.expiresAt, row.createdAt);
}

export function findRefreshToken(db: Db, id: string): RefreshTokenRow | undefined {
  return db
    .prepare(
      `SELECT id, user_id AS userId, token_hash AS tokenHash, family_id AS familyId,
              expires_at AS expiresAt, revoked, created_at AS createdAt
       FROM refresh_tokens WHERE id = ?`,
    )
    .get(id) as RefreshTokenRow | undefined;
}

/**
 * Marks ONE token as used. Returns false if it was already revoked, which
 * makes "use a token exactly once" safe even with two requests at once.
 */
export function revokeRefreshToken(db: Db, id: string): boolean {
  const result = db.prepare(`UPDATE refresh_tokens SET revoked = 1 WHERE id = ? AND revoked = 0`).run(id);
  return result.changes === 1;
}

/** Revokes every token that came from the same login. */
export function revokeTokenFamily(db: Db, familyId: string): void {
  db.prepare(`UPDATE refresh_tokens SET revoked = 1 WHERE family_id = ?`).run(familyId);
}

/** Housekeeping: delete tokens that expired, so the table does not grow forever. */
export function deleteExpiredRefreshTokens(db: Db, nowIso: string): void {
  db.prepare(`DELETE FROM refresh_tokens WHERE expires_at < ?`).run(nowIso);
}
