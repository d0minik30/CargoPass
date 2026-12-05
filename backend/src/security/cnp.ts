/**
 * security/cnp.ts
 *
 * What: checks a Romanian personal number (CNP) and turns it into the value we store.
 * Why:  the CNP is personal data and the driver's login name. We never store or return it:
 *       only a KEYED hash (HMAC-SHA256 with a secret pepper from .env). Keyed, not salted,
 *       so the server can still find a driver by CNP; without the pepper, a leaked database
 *       cannot be reversed by trying every possible CNP.
 */
import { createHmac } from "node:crypto";

const CHECK_KEY = [2, 7, 9, 1, 4, 6, 3, 5, 8, 2, 7, 9];
/** First digit → possible centuries (7-9: residents and foreigners, century not encoded). */
const CENTURIES: Record<string, number[]> = {
  "1": [1900], "2": [1900], "3": [1800], "4": [1800], "5": [2000], "6": [2000],
  "7": [1900, 2000], "8": [1900, 2000], "9": [1900, 2000],
};

function isRealDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** 13 digits, a real birth date and the right check digit. */
export function isValidCnp(cnp: string): boolean {
  if (!/^[1-9]\d{12}$/.test(cnp)) return false;
  const digits = [...cnp].map(Number);
  const sum = CHECK_KEY.reduce((acc, weight, i) => acc + weight * digits[i]!, 0);
  const check = sum % 11 === 10 ? 1 : sum % 11;
  if (check !== digits[12]) return false;
  const yy = Number(cnp.slice(1, 3));
  const month = Number(cnp.slice(3, 5));
  const day = Number(cnp.slice(5, 7));
  return CENTURIES[cnp[0]!]!.some((century) => isRealDate(century + yy, month, day));
}

/** What the drivers table stores instead of the CNP. */
export function cnpHash(pepper: Buffer, cnp: string): string {
  return createHmac("sha256", pepper).update(cnp, "utf8").digest("hex");
}
