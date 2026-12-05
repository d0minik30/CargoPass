/**
 * web/logic/parseNumber.ts
 *
 * What: reads a quantity, weight or value typed on the Review screen.
 * Why:  "1,240" or "1.240" could mean 1240 or 1.24; a wrong guess changes a weight ×1000,
 *       so anything that looks like a thousands separator is refused instead of guessed.
 */

/** A number; `null` for empty text (clears the field); `undefined` when the text is not a plain number. */
export function parseNumber(text: string): number | null | undefined {
  const t = text.trim();
  if (t === "") return null;
  // Digits with one optional "." or "," decimal; not 1-3 leading digits + separator + exactly 3 digits.
  if (!/^\d+([.,]\d+)?$/.test(t) || /^[1-9]\d{0,2}[.,]\d{3}$/.test(t)) return undefined;
  return Number(t.replace(",", "."));
}
