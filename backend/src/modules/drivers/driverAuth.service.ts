/**
 * modules/drivers/driverAuth.service.ts
 *
 * What: the office sets a driver's CNP and PIN; the driver signs in on the phone with them.
 * Why:  the security rules of the driver app, in one file:
 *   - The CNP is checked (13 digits, real date, check digit) and stored only as a keyed hash;
 *     it is never returned and never logged. One CNP belongs to one driver (409 CNP_TAKEN).
 *   - The PIN is stored only as an argon2id hash (the same slow, salted hash as office passwords).
 *   - A wrong CNP and a wrong PIN get the same 401 WRONG_CREDENTIALS, after the same slow check,
 *     so nobody can learn which CNPs exist.
 *   - Tries are limited per phone (IP) and per CNP: 429 TOO_MANY_ATTEMPTS.
 *   - New CNP or PIN = the driver is signed out of every phone.
 */
import { randomUUID } from "node:crypto";
import type { AppContext } from "../../context";
import {
  deleteDriverSession,
  deleteDriverSessions,
  deleteExpiredDriverSessions,
  findDriver,
  findDriverByCnpHash,
  insertDriver,
  insertDriverSession,
  renameDriverRow,
  setDriverCnpHash,
  setDriverPinHash,
  type DriverRow,
} from "../../db/drivers.repo";
import { AppError, notFound } from "../../middleware/errors";
import { cnpHash, isValidCnp } from "../../security/cnp";
import { signDriverToken, verifyDriverToken } from "../../security/driverTokens";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "../../security/passwords";
import type { SecurityLog } from "../auth/auth.service";

const DAY_MS = 24 * 60 * 60 * 1000;

const invalidCnp = () => new AppError(400, "INVALID_CNP", "This CNP is not valid: check the 13 digits.");
const cnpTaken = () => new AppError(409, "CNP_TAKEN", "Another driver already has this CNP.");
const wrongCredentials = () => new AppError(401, "WRONG_CREDENTIALS", "CNP or PIN is incorrect.");

/** The hash to store, after the CNP is checked and free (another driver's = 409). */
function checkedCnpHash(ctx: AppContext, cnp: string, driverId: string | null): string {
  if (!isValidCnp(cnp)) throw invalidCnp();
  const hash = cnpHash(ctx.config.cnpPepper, cnp);
  const owner = findDriverByCnpHash(ctx.db, hash);
  if (owner && owner.id !== driverId) throw cnpTaken();
  return hash;
}

/** A UNIQUE clash between our check and the write (two offices at once) is still a 409. */
function uniqueCnp<T>(write: () => T): T {
  try {
    return write();
  } catch (error) {
    if (error instanceof Error && /UNIQUE constraint failed: drivers\.cnp_hash/.test(error.message)) throw cnpTaken();
    throw error;
  }
}

/** POST /drivers: the office adds a driver, with the CNP (and PIN) to sign in with. */
export async function createDriver(ctx: AppContext, input: { name: string; cnp?: string; pin?: string }): Promise<DriverRow> {
  const cnp = input.cnp === undefined ? null : checkedCnpHash(ctx, input.cnp, null);
  const pinHash = input.pin === undefined ? null : await hashPassword(input.pin);
  const driver = { id: `d-${randomUUID().slice(0, 8)}`, name: input.name };
  uniqueCnp(() => insertDriver(ctx.db, { ...driver, cnpHash: cnp, pinHash }));
  return driver;
}

/**
 * PATCH /drivers/:driverId: name, CNP and PIN. null removes the CNP (the driver cannot sign in) or the
 * PIN (the CNP alone signs in). Any CNP or PIN change signs every phone out.
 */
export async function updateDriver(
  ctx: AppContext,
  driverId: string,
  input: { name?: string; cnp?: string | null; pin?: string | null },
): Promise<DriverRow> {
  const driver = findDriver(ctx.db, driverId);
  if (!driver) throw notFound();
  const cnp = input.cnp === undefined ? undefined : input.cnp === null ? null : checkedCnpHash(ctx, input.cnp, driverId);
  const pinHash = input.pin === undefined ? undefined : input.pin === null ? null : await hashPassword(input.pin);
  uniqueCnp(() =>
    ctx.db.transaction(() => {
      if (input.name !== undefined) renameDriverRow(ctx.db, driverId, input.name);
      if (cnp !== undefined) setDriverCnpHash(ctx.db, driverId, cnp);
      if (pinHash !== undefined) setDriverPinHash(ctx.db, driverId, pinHash);
      if (cnp !== undefined || pinHash !== undefined) deleteDriverSessions(ctx.db, driverId);
    })(),
  );
  return { id: driverId, name: input.name ?? driver.name };
}

/** A new sign-in row and its token. Also used by the tests. */
export function issueDriverToken(ctx: AppContext, driverId: string): string {
  const now = new Date();
  const sessionId = randomUUID();
  insertDriverSession(ctx.db, {
    id: sessionId,
    driverId,
    expiresAt: new Date(now.getTime() + ctx.config.driverTokenTtlDays * DAY_MS).toISOString(),
    createdAt: now.toISOString(),
  });
  return signDriverToken({ driverId, sessionId }, ctx.config);
}

/**
 * Counts tries per key in a one-minute window (in memory: a restart resets it).
 * shortcut: one server process only; several would each count on their own (see docs/GAPS.md).
 */
export function createAttemptLimiter(max: number, windowMs = 60_000) {
  const tries = new Map<string, { count: number; until: number }>();
  return {
    /** Counts one try for each key; false when any key is over the limit. */
    allow(keys: string[], now = Date.now()): boolean {
      if (tries.size > 10_000) for (const [key, t] of tries) if (t.until <= now) tries.delete(key);
      let ok = true;
      for (const key of keys) {
        const t = tries.get(key);
        const entry = t && t.until > now ? t : { count: 0, until: now + windowMs };
        entry.count += 1;
        tries.set(key, entry);
        if (entry.count > max) ok = false;
      }
      return ok;
    },
  };
}
export type AttemptLimiter = ReturnType<typeof createAttemptLimiter>;

/** POST /drivers/login. Every failure looks the same and takes the same slow PIN check. */
export async function driverLogin(
  ctx: AppContext,
  input: { cnp: string; pin?: string },
  phone: string,
  limiter: AttemptLimiter,
  log: SecurityLog,
): Promise<{ driver: DriverRow; token: string }> {
  const hash = cnpHash(ctx.config.cnpPepper, input.cnp);
  if (!limiter.allow([`ip:${phone}`, `cnp:${hash}`])) {
    throw new AppError(429, "TOO_MANY_ATTEMPTS", "Too many tries. Wait a minute and try again.");
  }
  const driver = isValidCnp(input.cnp) ? findDriverByCnpHash(ctx.db, hash) : undefined;
  let ok: boolean;
  if (driver?.pinHash) ok = await verifyPassword(driver.pinHash, input.pin ?? "");
  else {
    // No such driver, or no PIN set: the same slow work, so timing does not tell which.
    await verifyAgainstDummy(input.pin ?? "");
    ok = driver !== undefined;
  }
  if (!driver || !ok) {
    // Only a short piece of the keyed hash: never the CNP.
    log.warn({ cnpHash: hash.slice(0, 12) }, "Driver login failed");
    throw wrongCredentials();
  }
  deleteExpiredDriverSessions(ctx.db, new Date().toISOString());
  return { driver: { id: driver.id, name: driver.name }, token: issueDriverToken(ctx, driver.id) };
}

/** POST /drivers/logout ("Not you?"): ends this phone's sign-in. Unknown tokens are ignored. */
export function driverLogout(ctx: AppContext, token: string | null): void {
  const payload = token ? verifyDriverToken(token, ctx.config) : null;
  if (payload) deleteDriverSession(ctx.db, payload.sessionId);
}

/** DELETE /drivers/:driverId/sessions: the office signs a driver out of every phone (lost phone). */
export function signOutEverywhere(ctx: AppContext, driverId: string): void {
  if (!findDriver(ctx.db, driverId)) throw notFound();
  deleteDriverSessions(ctx.db, driverId);
}
