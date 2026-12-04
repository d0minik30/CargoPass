/**
 * modules/anaf/uit.ts
 *
 * What: makes and checks e-Transport UIT codes.
 * Rule (ANAF XSD comment): 14 characters from 0-9ACDEFHJKLMNPQRTUVWXY, then the last two digits
 * of the sum of the ASCII codes of those 14. Checked against ANAF's example UIT 6T1Q7E3U0R8T4R32.
 */
import { randomInt } from "node:crypto";

const ALPHABET = "0123456789ACDEFHJKLMNPQRTUVWXY";
const UIT_PATTERN = /^[0-9ACDEFHJKLMNPQRTUVWXY]{14}[0-9]{2}$/;

function checkDigits(body: string): string {
  let sum = 0;
  for (const ch of body) sum += ch.charCodeAt(0);
  return String(sum % 100).padStart(2, "0");
}

export function generateUit(): string {
  let body = "";
  for (let i = 0; i < 14; i++) body += ALPHABET[randomInt(ALPHABET.length)];
  return body + checkDigits(body);
}

export function isValidUit(uit: string): boolean {
  return UIT_PATTERN.test(uit) && checkDigits(uit.slice(0, 14)) === uit.slice(14);
}
