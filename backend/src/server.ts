/**
 * server.ts
 *
 * What: the program entry point. Loads the configuration, opens the
 *       database, chooses the AI implementation and starts listening.
 * Why:  everything that can fail at startup (bad config, unreadable
 *       database) fails HERE, loudly, before a single request is served.
 */
import "dotenv/config"; // reads backend/.env into process.env (development convenience)
import { buildApp } from "./app";
import { loadConfig, type AppConfig } from "./config/env";
import { PROJECT_NAME } from "./config/project";
import type { AppContext } from "./context";
import { openDatabase } from "./db/database";
import { createAiProvider } from "./modules/ai/providers";
import { createAnafClient } from "./modules/anaf/anafClient";
import { createCompanyLookup } from "./modules/companies/companyLookup";
import { createExchangeRates } from "./modules/rates/bnrRates";

async function main(): Promise<void> {
  let config: AppConfig;
  try {
    config = loadConfig();
  } catch (error) {
    // The message lists variable NAMES only, never values.
    console.error(error instanceof Error ? error.message : "Invalid configuration.");
    process.exit(1);
  }

  const db = openDatabase(config.dbPath);

  // AI_PROVIDER picks a local model (default) or Claude.
  const ctx: AppContext = { config, db, ai: createAiProvider(config.ai), anaf: createAnafClient(config, db), companies: createCompanyLookup(config), rates: createExchangeRates(config) };

  const app = await buildApp(ctx);

  // Close cleanly on Ctrl+C / `docker stop`, so the database is not cut off mid-write.
  const shutdown = async (signal: string): Promise<void> => {
    app.log.info(`${signal} received, shutting down`);
    await app.close();
    db.close();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ host: config.host, port: config.port });
  app.log.info(`${PROJECT_NAME} API ready`);
  app.log.info({ provider: ctx.ai.name, model: ctx.ai.model }, "AI provider");
  if (ctx.ai.name === "openai-compatible" && !(await ctx.ai.isReachable())) {
    app.log.warn(`AI server not reachable at ${config.ai.baseUrl}. Start LM Studio / Ollama / llama.cpp (Read documents fails until then).`);
  }
  if (config.officeLogin === "off") {
    app.log.warn("OFFICE_LOGIN=off: no login. Anyone who can reach this server acts as the office. Keep it on a private network.");
  }
  if (config.nodeEnv === "production" && !config.trustProxy) {
    app.log.warn("Production must be served over HTTPS (put a TLS reverse proxy in front and set TRUST_PROXY=true).");
  }
}

void main();
