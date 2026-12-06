/**
 * security/driverCodes.ts
 *
 * What: the driver's personal login code. The office gets it once ("K7QM-4TXP") and gives it to
 *       the driver, who types it on the phone. 8 characters from 31 (no 0/O, 1/I/L): ~40 bits.
 *       The database keeps an HMAC of it (keyed with DATA_KEY), so it can be found by the code
 *       without storing the code, and a copied database does not reveal any code.
 * Why:  a driver must see only their own trips, without a list of everyone's names on the phone.
 *       A CNP is no password (it is printed on the ID card, the employer knows it) and ANAF's
 *       e-Transport never asks for the driver, so the app stores no CNP.
 */
import { createHmac, randomInt } from "node:crypto";

const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const LENGTH = 8;

/** A new random code, shown as two groups of four: "K7QM-4TXP". */
export function newDriverCode(): string {
  const chars = Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `${chars.slice(0, 4)}-${chars.slice(4)}`;
}

/** What the driver typed → the code's canonical form: capitals, no spaces or dashes; null if it cannot be one. */
export function normaliseDriverCode(typed: string): string | null {
  const plain = typed.toUpperCase().replace(/[\s-]/g, "");
  return new RegExp(`^[${ALPHABET}]{${LENGTH}}$`).test(plain) ? plain : null;
}

/** The value stored in drivers.code_hash. */
export function driverCodeHash(code: string, key: Buffer): string {
  const plain = normaliseDriverCode(code);
  if (!plain) throw new Error("not a driver code");
  return createHmac("sha256", key).update(`driver-code:${plain}`, "utf8").digest("hex");
}
