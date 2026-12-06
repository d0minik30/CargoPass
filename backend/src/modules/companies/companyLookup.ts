/**
 * modules/companies/companyLookup.ts
 *
 * What: asks ANAF's public company register whether a CUI exists and is active
 *         POST https://webservicesp.anaf.ro/api/PlatitorTvaRest/v9/tva  [{ cui, data: YYYY-MM-DD }]
 *         → { found: [{ date_generale: { cui, denumire }, stare_inactiv: { statusInactivi, dataRadiere } }], notFound: [cui] }
 *       Answers are cached for a day (ANAF allows about 1 request per second).
 * Why:  PROJECT.md MUST 5 "live ANAF lookup": a CUI with a valid check digit can still belong
 *       to no company, or to one that is inactive or deregistered.
 *       COMPANY_LOOKUP=off (and every test) uses no network and adds no check.
 */
import { z } from "zod";
import type { AppConfig } from "../../config/env";
import { romanianDate } from "../shipments/declaration";
import { cuiDigits } from "./cui";

export type CompanyLookupResult =
  | { kind: "found"; name: string; active: boolean }
  | { kind: "not_found" }
  /** ANAF did not answer or answered something unexpected. */
  | { kind: "unavailable" }
  /** COMPANY_LOOKUP=off: no check at all. */
  | { kind: "off" };

export type CompanyLookup = (cui: string) => Promise<CompanyLookupResult>;

const ANAF_URL = "https://webservicesp.anaf.ro/api/PlatitorTvaRest/v9/tva";
const TIMEOUT_MS = 4000;
const CACHE_MS = 24 * 60 * 60 * 1000;

// Shape from ANAF's v9 documentation, checked live 2026-12-05 (RO14399840 → found, active).
// Anything else is treated as "unavailable" (a warning), never as a refusal.
const anafAnswer = z.object({
  found: z
    .array(
      z.object({
        date_generale: z.object({ cui: z.union([z.number(), z.string()]), denumire: z.string() }).passthrough(),
        stare_inactiv: z.object({ statusInactivi: z.boolean().optional(), dataRadiere: z.string().optional() }).passthrough().optional(),
      }).passthrough(),
    )
    .default([]),
  notFound: z.array(z.union([z.number(), z.string()])).default([]),
}).passthrough();

export function createAnafCompanyLookup(fetchFn: typeof fetch = fetch, now: () => number = Date.now): CompanyLookup {
  const cache = new Map<string, { at: number; result: CompanyLookupResult }>();
  return async (code) => {
    const cui = cuiDigits(code);
    if (!cui) return { kind: "not_found" };
    const cached = cache.get(cui);
    if (cached && now() - cached.at < CACHE_MS) return cached.result;

    let body: unknown;
    try {
      const response = await fetchFn(ANAF_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify([{ cui: Number(cui), data: romanianDate(new Date(now())) }]),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      // ANAF answers a CUI it does not know with 404 and the usual body ({ found: [], notFound: [cui] }).
      if (!response.ok && response.status !== 404) return { kind: "unavailable" };
      body = await response.json();
    } catch {
      return { kind: "unavailable" };
    }
    const parsed = anafAnswer.safeParse(body);
    if (!parsed.success) return { kind: "unavailable" };

    const hit = parsed.data.found.find((f) => String(f.date_generale.cui) === cui);
    let result: CompanyLookupResult;
    if (hit) {
      const inactive = hit.stare_inactiv?.statusInactivi === true || Boolean(hit.stare_inactiv?.dataRadiere?.trim());
      result = { kind: "found", name: hit.date_generale.denumire.trim(), active: !inactive };
    } else if (parsed.data.notFound.some((n) => String(n) === cui)) {
      result = { kind: "not_found" };
    } else {
      return { kind: "unavailable" };
    }
    cache.set(cui, { at: now(), result });
    return result;
  };
}

export const offlineCompanyLookup: CompanyLookup = async () => ({ kind: "off" });

export function createCompanyLookup(config: AppConfig): CompanyLookup {
  return config.companyLookup === "anaf" ? createAnafCompanyLookup() : offlineCompanyLookup;
}
