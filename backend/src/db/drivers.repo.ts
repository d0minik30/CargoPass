/**
 * db/drivers.repo.ts
 *
 * What: all SQL for drivers and their phone sign-ins (driver_sessions).
 * Why:  the CNP and PIN are stored only as hashes; nothing here returns them to a route.
 */
import type { Db } from "./database";

export interface DriverRow {
  id: string;
  name: string;
}

/** The office list: whether the driver can sign in yet (never the CNP itself). */
export interface DriverListRow extends DriverRow {
  hasCnp: boolean;
  hasPin: boolean;
}

export function listDrivers(db: Db): DriverListRow[] {
  const rows = db
    .prepare(`SELECT id, name, cnp_hash IS NOT NULL AS hasCnp, pin_hash IS NOT NULL AS hasPin FROM drivers ORDER BY name`)
    .all() as Array<DriverRow & { hasCnp: number; hasPin: number }>;
  return rows.map((r) => ({ id: r.id, name: r.name, hasCnp: r.hasCnp === 1, hasPin: r.hasPin === 1 }));
}

export function insertDriver(db: Db, driver: DriverRow & { cnpHash?: string | null; pinHash?: string | null }): void {
  db.prepare(`INSERT INTO drivers (id, name, cnp_hash, pin_hash) VALUES (?, ?, ?, ?)`).run(
    driver.id, driver.name, driver.cnpHash ?? null, driver.pinHash ?? null,
  );
}

export function driverExists(db: Db, id: string): boolean {
  return db.prepare(`SELECT 1 FROM drivers WHERE id = ?`).get(id) !== undefined;
}

export function findDriver(db: Db, id: string): DriverRow | undefined {
  return db.prepare(`SELECT id, name FROM drivers WHERE id = ?`).get(id) as DriverRow | undefined;
}

/** Sign-in lookup by the CNP's hash. */
export function findDriverByCnpHash(db: Db, cnpHash: string): (DriverRow & { pinHash: string | null }) | undefined {
  return db.prepare(`SELECT id, name, pin_hash AS pinHash FROM drivers WHERE cnp_hash = ?`).get(cnpHash) as
    | (DriverRow & { pinHash: string | null })
    | undefined;
}

export function renameDriverRow(db: Db, id: string, name: string): void {
  db.prepare(`UPDATE drivers SET name = ? WHERE id = ?`).run(name, id);
}

/** null removes the CNP (the driver cannot sign in until the office sets one). */
export function setDriverCnpHash(db: Db, id: string, cnpHash: string | null): void {
  db.prepare(`UPDATE drivers SET cnp_hash = ? WHERE id = ?`).run(cnpHash, id);
}

/** null removes the PIN (the driver signs in with the CNP alone). */
export function setDriverPinHash(db: Db, id: string, pinHash: string | null): void {
  db.prepare(`UPDATE drivers SET pin_hash = ? WHERE id = ?`).run(pinHash, id);
}

export function deleteDriverRow(db: Db, id: string): void {
  db.prepare(`DELETE FROM drivers WHERE id = ?`).run(id);
}

// --- Phone sign-ins ------------------------------------------------------------------

export function insertDriverSession(db: Db, session: { id: string; driverId: string; expiresAt: string; createdAt: string }): void {
  db.prepare(`INSERT INTO driver_sessions (id, driver_id, expires_at, created_at) VALUES (?, ?, ?, ?)`).run(
    session.id, session.driverId, session.expiresAt, session.createdAt,
  );
}

/** True when this sign-in exists for this driver and has not expired. */
export function driverSessionValid(db: Db, id: string, driverId: string, now: string): boolean {
  return db.prepare(`SELECT 1 FROM driver_sessions WHERE id = ? AND driver_id = ? AND expires_at > ?`).get(id, driverId, now) !== undefined;
}

export function deleteDriverSession(db: Db, id: string): void {
  db.prepare(`DELETE FROM driver_sessions WHERE id = ?`).run(id);
}

/** Signs the driver out of every phone. */
export function deleteDriverSessions(db: Db, driverId: string): void {
  db.prepare(`DELETE FROM driver_sessions WHERE driver_id = ?`).run(driverId);
}

export function deleteExpiredDriverSessions(db: Db, now: string): void {
  db.prepare(`DELETE FROM driver_sessions WHERE expires_at <= ?`).run(now);
}
