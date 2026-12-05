/**
 * modules/companies/cui.ts
 *
 * What: the Romanian CUI (company tax id) check digit, as ANAF computes it.
 *         digits without the last one, padded left to 9, times 7 5 3 2 1 7 5 3 2, summed,
 *         × 10 mod 11 (10 → 0) must equal the last digit.
 * Why:  a typo in the carrier's CUI is caught on the Review screen, before ANAF refuses it.
 */
const KEY = [7, 5, 3, 2, 1, 7, 5, 3, 2];

/** "RO 14399840" → "14399840"; null when it is not 2-10 digits. */
export function cuiDigits(code: string): string | null {
  const digits = code.trim().toUpperCase().replace(/^RO/, "").replace(/\s+/g, "");
  return /^\d{2,10}$/.test(digits) ? digits : null;
}

export function isValidCui(code: string): boolean {
  const digits = cuiDigits(code);
  if (!digits) return false;
  const body = digits.slice(0, -1).padStart(9, "0");
  const sum = KEY.reduce((total, k, i) => total + k * Number(body[i]), 0);
  const control = (sum * 10) % 11;
  return (control === 10 ? 0 : control) === Number(digits.at(-1));
}
