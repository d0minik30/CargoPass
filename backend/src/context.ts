/**
 * context.ts
 *
 * What: the small bundle of shared things (config, database, AI caller)
 *       that is handed to every route and service.
 * Why:  passing it explicitly - instead of using global variables - keeps
 *       the code easy to follow and lets tests build a private copy with an
 *       in-memory database and a fake AI.
 */
import type { AppConfig } from "./config/env";
import type { Db } from "./db/database";
import type { AiProvider } from "./modules/ai/modelCall";
import type { AnafClient } from "./modules/anaf/anafClient";
import type { CompanyLookup } from "./modules/companies/companyLookup";
import type { ExchangeRates } from "./modules/rates/bnrRates";

export interface AppContext {
  config: AppConfig;
  db: Db;
  /** The AI provider chosen by AI_PROVIDER (local model, Claude or mock). */
  ai: AiProvider;
  /** ANAF e-Transport (simulator unless ANAF_MODE=real). */
  anaf: AnafClient;
  /** ANAF's public company register (COMPANY_LOOKUP=anaf) or nothing (off). */
  companies: CompanyLookup;
  /** BNR reference rates (EXCHANGE_RATES=bnr) or none (off). */
  rates: ExchangeRates;
}
