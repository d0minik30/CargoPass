/**
 * security/tokens.ts
 *
 * What: creates and checks the two kinds of tokens the app uses.
 *
 *   1. ACCESS token  - a signed JWT that lives 15 minutes. Sent with every
 *      request. Short life means a stolen one is useful only briefly.
 *   2. REFRESH token - a long random string that lives days. Used only to
 *      get a new access token. Stored in the database as a HASH, so a
 *      leaked database does not contain usable tokens.
 *
 * Why two tokens: the phone stays logged in for days without the server
 * having to trust a long-lived, non-revocable JWT.
 */
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";
import type { AppConfig } from "../config/env";
import { PROJECT_NAME } from "../config/project";
import { ROLES, type Role } from "../db/users.repo";

export const JWT_ISSUER = `${PROJECT_NAME}-api`;
export const JWT_AUDIENCE = `${PROJECT_NAME}-app`;
/** Pin ONE algorithm. Accepting whatever the token claims is a classic JWT bug. */
const JWT_ALGORITHM = "HS256";

export interface AccessTokenPayload {
  userId: string;
  role: Role;
}

export function signAccessToken(payload: AccessTokenPayload, config: AppConfig): string {
  return jwt.sign({ role: payload.role }, config.jwtSecret, {
    algorithm: JWT_ALGORITHM,
    subject: payload.userId,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: config.accessTokenTtlSeconds,
  });
}

/** Returns the payload, or null when the token is invalid or expired. */
export function verifyAccessToken(token: string, config: AppConfig): AccessTokenPayload | null {
  try {
    const decoded = jwt.verify(token, config.jwtSecret, {
      algorithms: [JWT_ALGORITHM],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    if (typeof decoded === "string" || typeof decoded.sub !== "string") return null;
    const role: unknown = decoded["role"];
    if (!ROLES.includes(role as Role)) return null;
    return { userId: decoded.sub, role: role as Role };
  } catch {
    return null;
  }
}

/** SHA-256 as hex. Fine for refresh tokens because they are 256 random bits. */
export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/**
 * Compares two strings without leaking, through timing, how many leading
 * characters match. Both sides are hashed first so their lengths are equal
 * (timingSafeEqual requires equal lengths).
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a, "utf8").digest();
  const hashB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(hashA, hashB);
}

export interface NewRefreshToken {
  /** Row id in the database. Not secret. */
  id: string;
  /** What the client receives: "<id>.<secret>". Shown exactly once. */
  token: string;
  /** What the database stores: SHA-256 of the secret part. */
  secretHash: string;
}

export function createRefreshToken(): NewRefreshToken {
  const id = randomUUID();
  const secret = randomBytes(32).toString("base64url");
  return { id, token: `${id}.${secret}`, secretHash: sha256Hex(secret) };
}

/** Splits "<id>.<secret>". Returns null when the shape is wrong. */
export function parseRefreshToken(token: string): { id: string; secret: string } | null {
  const separator = token.indexOf(".");
  if (separator < 1) return null;
  const id = token.slice(0, separator);
  const secret = token.slice(separator + 1);
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^[A-Za-z0-9_-]{43}$/.test(secret)) return null;
  return { id, secret };
}
