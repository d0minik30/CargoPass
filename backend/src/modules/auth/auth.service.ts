/**
 * modules/auth/auth.service.ts
 *
 * What: register, login, refresh-token rotation and logout.
 * Why:  this file holds the most security-sensitive rules of the server:
 *
 *   - Registration always creates a normal "user"; nobody can sign up as admin.
 *   - Login never says whether the email or the password was wrong.
 *   - A refresh token can be used ONCE. Using it gives a new one (rotation).
 *   - If an already-used refresh token shows up again, somebody copied it.
 *     We cannot know who is the thief, so we revoke the whole "family"
 *     (every token from that login). Both sides must log in again.
 */
import { randomUUID } from "node:crypto";
import type { FastifyBaseLogger } from "fastify";
import type { AppContext } from "../../context";
import {
  deleteExpiredRefreshTokens,
  findRefreshToken,
  insertRefreshToken,
  revokeRefreshToken,
  revokeTokenFamily,
} from "../../db/refreshTokens.repo";
import { findUserByEmail, findUserById, insertUser, type UserRow } from "../../db/users.repo";
import { AppError } from "../../middleware/errors";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "../../security/passwords";
import { constantTimeEqual, createRefreshToken, parseRefreshToken, sha256Hex, signAccessToken } from "../../security/tokens";

/** Only `warn` is needed: security events go to the server log. */
export type SecurityLog = Pick<FastifyBaseLogger, "warn">;

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  /** Seconds until the access token expires. */
  expiresIn: number;
  user: { id: string; email: string; role: UserRow["role"] };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Same error for every refresh problem, so nothing is revealed. */
function invalidRefreshToken(): AppError {
  return new AppError(401, "INVALID_REFRESH_TOKEN", "Your session has expired. Please log in again.");
}

/** Creates an access token plus a new refresh token inside `familyId`. */
function issueTokens(ctx: AppContext, user: UserRow, familyId: string): SessionTokens {
  const now = new Date();
  const refresh = createRefreshToken();
  insertRefreshToken(ctx.db, {
    id: refresh.id,
    userId: user.id,
    tokenHash: refresh.secretHash,
    familyId,
    expiresAt: new Date(now.getTime() + ctx.config.refreshTokenTtlDays * DAY_MS).toISOString(),
    createdAt: now.toISOString(),
  });
  return {
    accessToken: signAccessToken({ userId: user.id, role: user.role }, ctx.config),
    refreshToken: refresh.token,
    expiresIn: ctx.config.accessTokenTtlSeconds,
    user: { id: user.id, email: user.email, role: user.role },
  };
}

/**
 * Creates a normal user and logs them in. The role is fixed to "user":
 * admins are only created by the seed script.
 */
export async function register(ctx: AppContext, email: string, password: string): Promise<SessionTokens> {
  // Hash first, so "email taken" and "created" take about the same time.
  const passwordHash = await hashPassword(password);
  if (findUserByEmail(ctx.db, email)) {
    throw new AppError(409, "EMAIL_TAKEN", "An account with this email already exists.");
  }
  const user: UserRow = { id: randomUUID(), email: email.toLowerCase(), passwordHash, role: "user", createdAt: new Date().toISOString() };
  insertUser(ctx.db, user);
  return issueTokens(ctx, user, randomUUID());
}

export async function login(ctx: AppContext, email: string, password: string, log: SecurityLog): Promise<SessionTokens> {
  const user = findUserByEmail(ctx.db, email);

  let passwordOk = false;
  if (user) {
    passwordOk = await verifyPassword(user.passwordHash, password);
  } else {
    // Unknown email: still do the slow work so timing does not reveal it.
    await verifyAgainstDummy(password);
  }

  if (!user || !passwordOk) {
    // Only a short hash of the typed email is logged: people sometimes
    // type their password into the email field by mistake.
    log.warn({ emailHash: sha256Hex(email.toLowerCase()).slice(0, 16) }, "Login failed");
    throw new AppError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
  }

  deleteExpiredRefreshTokens(ctx.db, new Date().toISOString());
  return issueTokens(ctx, user, randomUUID());
}

export function refreshSession(ctx: AppContext, presentedToken: string, log: SecurityLog): SessionTokens {
  const parsed = parseRefreshToken(presentedToken);
  if (!parsed) throw invalidRefreshToken();

  const row = findRefreshToken(ctx.db, parsed.id);
  // Constant-time comparison of the secret's hash with the stored hash.
  if (!row || !constantTimeEqual(row.tokenHash, sha256Hex(parsed.secret))) throw invalidRefreshToken();

  if (row.expiresAt < new Date().toISOString()) throw invalidRefreshToken();

  // `revokeRefreshToken` only succeeds for a token that was not used before.
  const firstUse = row.revoked === 0 && revokeRefreshToken(ctx.db, row.id);
  if (!firstUse) {
    // REUSE DETECTED: a correct but already-used token. Kill the family.
    revokeTokenFamily(ctx.db, row.familyId);
    log.warn({ userId: row.userId, familyId: row.familyId }, "Refresh token reuse detected, session family revoked");
    throw invalidRefreshToken();
  }

  const user = findUserById(ctx.db, row.userId);
  if (!user) throw invalidRefreshToken();
  return issueTokens(ctx, user, row.familyId);
}

/** Ends the session on the server. Silently ignores unknown tokens. */
export function logout(ctx: AppContext, presentedToken: string): void {
  const parsed = parseRefreshToken(presentedToken);
  if (!parsed) return;
  const row = findRefreshToken(ctx.db, parsed.id);
  if (!row || !constantTimeEqual(row.tokenHash, sha256Hex(parsed.secret))) return;

  revokeTokenFamily(ctx.db, row.familyId);
}
