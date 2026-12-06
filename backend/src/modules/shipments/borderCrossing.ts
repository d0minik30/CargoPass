/**
 * modules/shipments/borderCrossing.ts
 *
 * What: the border crossing as someone wrote it ("intrare prin vama Borș 2 (A3)", "PTF Nadlac")
 *       → ANAF's code (codPtf, BORDER_CROSSINGS in declaration.ts), or the list of crossings it
 *       could mean so the operator picks.
 * Why:  the model only copies the words; picking the code is plain code. Names that start
 *       another name are ambiguous on their own: "Borș" may be Borș (2) or Borș 2 - A3 (38),
 *       "Nădlac" may be 4 or 37, "Turnu" may be 21 or Turnu Măgurele (7).
 */
import { BORDER_CROSSINGS } from "./declaration";

/** "Vama Borș 2 (A3)" → "vama bors 2 a3"; a Roman "II" is 2 ("Borș II" = Borș 2). */
const plain = (text: string): string =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\bii\b/g, "2").trim();

/** Each crossing's names: the official one, and without the motorway suffix ("Borș 2 - A3" → "Borș 2"). */
const NAMES: Array<{ code: number; name: string }> = Object.entries(BORDER_CROSSINGS).flatMap(([code, name]) =>
  [...new Set([plain(name), plain(name.split(" - ")[0]!)])].map((n) => ({ code: Number(code), name: n })),
);

export type BorderMatch =
  | { kind: "found"; code: number }
  | { kind: "ambiguous"; codes: number[] }
  | { kind: "none" };

export function matchBorderCrossing(text: string | null | undefined): BorderMatch {
  if (!text) return { kind: "none" };
  const words = ` ${plain(text)} `;
  const hits = NAMES.filter((n) => words.includes(` ${n.name} `));
  // A longer name that contains a shorter one wins ("bors 2" over "bors").
  const best = hits.filter((h) => !hits.some((o) => o.name !== h.name && o.name.length > h.name.length && ` ${o.name} `.includes(` ${h.name} `)));
  const codes = [...new Set(best.map((h) => h.code))];
  if (codes.length === 0) return { kind: "none" };
  if (codes.length > 1) return { kind: "ambiguous", codes: codes.sort((a, b) => a - b) };
  // A name that starts another crossing's name is not enough on its own.
  const [code] = codes as [number];
  const names = best.filter((h) => h.code === code).map((h) => h.name);
  const longer = NAMES.filter((n) => n.code !== code && names.some((name) => n.name.startsWith(`${name} `))).map((n) => n.code);
  return longer.length > 0 ? { kind: "ambiguous", codes: [...new Set([code, ...longer])].sort((a, b) => a - b) } : { kind: "found", code };
}
