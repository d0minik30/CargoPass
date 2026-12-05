/**
 * modules/rates/bnrRates.ts
 *
 * What: BNR (National Bank of Romania) reference exchange rates, lei per 1 unit of a currency,
 *       for a given day. BNR publishes one XML per year on its rates host:
 *         https://curs.bnr.ro/files/xml/years/nbrfxrates2026.xml
 *       (since BNR's new website, www.bnr.ro answers its old XML paths with the home page;
 *       checked live 2026-12-05)
 *         <Cube date="2026-12-04"><Rate currency="EUR">4.9750</Rate><Rate currency="HUF" multiplier="100">1.2650</Rate>...
 *       A day without rates (weekend, holiday) uses the latest earlier day. Each year's file is
 *       kept for 6 hours.
 * Why:  ANAF wants goods values in lei; a German invoice is in EUR. EXCHANGE_RATES=off (and
 *       every test) uses no network: values not in lei stay empty with a warning, as before.
 */
import type { AppConfig } from "../../config/env";

export interface BnrRate {
  currency: string;
  /** Lei for 1 unit of the currency. */
  rate: number;
  /** The BNR publication day used (≤ the asked day). */
  date: string;
}

/** null when BNR does not answer, has no such currency, or rates are off. */
export type ExchangeRates = (currency: string, date: string) => Promise<BnrRate | null>;

export const yearUrl = (year: number) => `https://curs.bnr.ro/files/xml/years/nbrfxrates${year}.xml`;
const TIMEOUT_MS = 5000;
const CACHE_MS = 6 * 60 * 60 * 1000;

type DayRates = Map<string, Map<string, number>>; // date → currency → lei per unit

/** Reads BNR's XML. Unknown shape → empty (treated as "no rate"). */
export function parseBnrXml(xml: string): DayRates {
  const days: DayRates = new Map();
  for (const cube of xml.matchAll(/<Cube date="(\d{4}-\d{2}-\d{2})">([\s\S]*?)<\/Cube>/g)) {
    const rates = new Map<string, number>();
    for (const r of cube[2]!.matchAll(/<Rate currency="([A-Z]{3})"(?:\s+multiplier="(\d+)")?\s*>([\d.]+)<\/Rate>/g)) {
      const value = Number(r[3]) / Number(r[2] ?? 1);
      if (Number.isFinite(value) && value > 0) rates.set(r[1]!, value);
    }
    days.set(cube[1]!, rates);
  }
  return days;
}

export function createBnrRates(fetchFn: typeof fetch = fetch, now: () => number = Date.now): ExchangeRates {
  const cache = new Map<number, { at: number; days: DayRates }>();

  async function year(y: number): Promise<DayRates | null> {
    const cached = cache.get(y);
    if (cached && now() - cached.at < CACHE_MS) return cached.days;
    try {
      const response = await fetchFn(yearUrl(y), { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) return null;
      const days = parseBnrXml(await response.text());
      if (days.size === 0) return null;
      cache.set(y, { at: now(), days });
      return days;
    } catch {
      return null;
    }
  }

  return async (currency, date) => {
    const code = currency.trim().toUpperCase();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const asked = Number(date.slice(0, 4));
    // Early January has no rate yet: the last one of the year before counts.
    for (const y of [asked, asked - 1]) {
      const days = await year(y);
      if (!days) return null;
      const day = [...days.keys()].filter((d) => d <= date && days.get(d)!.has(code)).sort().at(-1);
      if (day) return { currency: code, rate: days.get(day)!.get(code)!, date: day };
    }
    return null;
  };
}

export const noExchangeRates: ExchangeRates = async () => null;

export function createExchangeRates(config: AppConfig): ExchangeRates {
  return config.exchangeRates === "bnr" ? createBnrRates() : noExchangeRates;
}
