/**
 * eval/extract/score.ts
 *
 * What: compares one reading (what the model returned, plus what code derives from it) with the
 *       answers a person wrote for that sample. Per field: right / empty / wrong.
 *         expected null   → the paper does not show it: right only when the model left it empty
 *         expected "*"    → any value is right (e.g. the Romanian name, written freely)
 *         numbers         → equal to the cent
 *         text            → equal once case, diacritics, spaces and punctuation are ignored
 *                           ("HU ABC 123" = "HUABC123", "9405 11 40 90" = "9405114090")
 *         carrier CUI     → also with or without the "RO" prefix ("RO 90000669" = "90000669"):
 *                           papers write it both ways, and ANAF takes the digits
 *       Paths: "goods.0.ncCode", "goods.length"; "@rows..." and "@border" are derived by code
 *       (invoiceGoods rows, the mapped border crossing code).
 * Why:  a model change or a prompt change must show, field by field, whether reading got better.
 */
export type Verdict = "right" | "empty" | "wrong";

export interface FieldScore {
  path: string;
  expected: unknown;
  actual: unknown;
  verdict: Verdict;
}

/** "goods.0.ncCode" in an object; "x.length" for arrays. */
export function valueAt(source: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((value, key) => {
    if (value === null || value === undefined) return undefined;
    if (Array.isArray(value) && key === "length") return value.length;
    return (value as Record<string, unknown>)[key];
  }, source);
}

const plain = (text: string): string =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const isEmpty = (v: unknown): boolean => v === null || v === undefined || (typeof v === "string" && v.trim() === "");

export function scoreField(expected: unknown, actual: unknown): Verdict {
  if (expected === null) return isEmpty(actual) ? "right" : "wrong";
  // ["A", "9405114090"]: any of these is right (a key, or the code it stands for); [null, 625.5] too.
  if (Array.isArray(expected)) {
    if (expected.some((e) => scoreField(e, actual) === "right")) return "right";
    return isEmpty(actual) ? "empty" : "wrong";
  }
  if (isEmpty(actual)) return "empty";
  if (expected === "*") return "right";
  if (typeof expected === "number") return typeof actual === "number" && Math.abs(actual - expected) < 0.005 ? "right" : "wrong";
  return plain(String(actual)) === plain(String(expected)) ? "right" : "wrong";
}

/** "RO 90000669" → "90000669"; anything else as it is (lists item by item). */
const withoutRo = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(withoutRo) : typeof v === "string" && v !== "*" ? v.replace(/^\s*RO[\s-]*(?=\d)/i, "") : v;

export function scoreReading(expected: Record<string, unknown>, reading: unknown, derived: Record<string, unknown> = {}): FieldScore[] {
  return Object.entries(expected).map(([path, want]) => {
    const actual = path.startsWith("@") ? valueAt(derived, path.slice(1)) : valueAt(reading, path);
    const verdict = path.endsWith("carrierCode") ? scoreField(withoutRo(want), withoutRo(actual)) : scoreField(want, actual);
    return { path, expected: want, actual, verdict };
  });
}

export function tally(scores: FieldScore[]): Record<Verdict, number> {
  const counts: Record<Verdict, number> = { right: 0, empty: 0, wrong: 0 };
  for (const s of scores) counts[s.verdict]++;
  return counts;
}
