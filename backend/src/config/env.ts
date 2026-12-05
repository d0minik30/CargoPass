/**
 * config/env.ts
 *
 * What: reads every environment variable once, validates it with zod and
 *       returns one typed `AppConfig` object used by the rest of the server.
 * Why:  the server must FAIL FAST at startup when a secret is missing or
 *       weak. A server that silently starts with a bad key is far more
 *       dangerous than a server that refuses to start.
 */
import { hkdfSync } from "node:crypto";
import { z } from "zod";
import { PROJECT_NAME } from "./project";

/** Words that show a value was copied from an example instead of generated. */
const PLACEHOLDER_WORDS = ["changeme", "change-me", "change_me", "example", "password", "replace", "secret123"];

/** True when the text is standard base64 for exactly 32 random-looking bytes. */
function isStrongBase64Key(value: string): boolean {
  // 32 bytes in base64 is always 43 characters followed by one "=".
  if (!/^[A-Za-z0-9+/]{43}=$/.test(value)) return false;
  const bytes = Buffer.from(value, "base64");
  // Reject obviously non-random keys such as 32 zero bytes.
  return bytes.length === 32 && new Set(bytes).size >= 12;
}

/** True when a text secret is long and varied enough to sign tokens with. */
function isStrongTextSecret(value: string): boolean {
  const lower = value.toLowerCase();
  const looksLikePlaceholder = PLACEHOLDER_WORDS.some((word) => lower.includes(word));
  return value.length >= 32 && new Set(value).size >= 12 && !looksLikePlaceholder;
}

const base64Key = z.string().refine(isStrongBase64Key, {
  message: "must be 32 random bytes in base64 (run `npm run secrets` to generate one)",
});

/** Where AI answers come from. See modules/ai/providers/. */
export const AI_PROVIDERS = ["openai-compatible", "anthropic"] as const;
export type AiProviderName = (typeof AI_PROVIDERS)[number];

/** Used when AI_PROVIDER=anthropic and AI_MODEL is empty. */
const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-5-5";

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    HOST: z.string().min(1).default("0.0.0.0"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
    TRUST_PROXY: z.enum(["true", "false"]).default("false"),

    DB_PATH: z.string().min(1).default(`./data/${PROJECT_NAME}.db`),

    // --- secrets -----------------------------------------------------------
    DATA_KEY: base64Key,
    JWT_SECRET: z.string().refine(isStrongTextSecret, {
      message: "must be at least 32 characters and not a placeholder (run `npm run secrets`)",
    }),
    // Keys the CNP hash (security/cnp.ts). Optional: empty = derived from DATA_KEY.
    CNP_PEPPER: z
      .string()
      .refine(isStrongTextSecret, { message: "must be at least 32 characters and not a placeholder (run `npm run secrets`)" })
      .optional(),

    // --- tokens ------------------------------------------------------------
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
    // Driver app sign-in: long, because drivers are often offline on the road.
    DRIVER_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),

    // --- hardening ---------------------------------------------------------
    CORS_ORIGINS: z.string().default(""),
    RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(120),
    LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(5),
    BODY_LIMIT_BYTES: z.coerce.number().int().min(1024).max(1_048_576).default(65_536),
    // off = no login page: every office request without a token acts as the one office account.
    OFFICE_LOGIN: z.enum(["on", "off"]).default("off"),

    // --- AI ----------------------------------------------------------------
    AI_PROVIDER: z.enum(AI_PROVIDERS).default("openai-compatible"),
    AI_BASE_URL: z.url({ protocol: /^https?$/ }).default("http://localhost:1234/v1"),
    AI_MODEL: z.string().min(1).max(200).optional(),
    AI_API_KEY: z.string().min(1).optional(),
    ANTHROPIC_API_KEY: z.string().min(10).optional(),
    AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(600_000).default(120_000),
    AI_MAX_TOKENS: z.coerce.number().int().min(16).max(32_000).default(1024),
    AI_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.2),
    AI_MAX_BODY_BYTES: z.coerce.number().int().min(65_536).max(20_971_520).default(6_291_456),
    AI_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(20),
    AI_REFUSAL_FALLBACK: z.enum(["true", "false"]).default("true"),

    // --- ANAF e-Transport --------------------------------------------------
    ANAF_MODE: z.enum(["simulated", "real"]).default("simulated"),
    // anaf = check carrier CUIs in ANAF's public company register (internet); off = skip.
    COMPANY_LOOKUP: z.enum(["anaf", "off"]).default("anaf"),
    // bnr = convert invoice values to lei at BNR's reference rate (internet); off = enter lei by hand.
    EXCHANGE_RATES: z.enum(["bnr", "off"]).default("bnr"),
  })
  // A misconfigured AI provider must stop the server at startup, not on the
  // first request during a demo.
  .superRefine((env, issues) => {
    if (env.AI_PROVIDER === "openai-compatible" && !env.AI_MODEL) {
      issues.addIssue({ code: "custom", path: ["AI_MODEL"], message: "is required for AI_PROVIDER=openai-compatible (the model id your server shows)" });
    }
    if (env.AI_PROVIDER === "anthropic" && !env.ANTHROPIC_API_KEY) {
      issues.addIssue({ code: "custom", path: ["ANTHROPIC_API_KEY"], message: "is required for AI_PROVIDER=anthropic" });
    }
  });

export interface AppConfig {
  nodeEnv: "development" | "test" | "production";
  host: string;
  port: number;
  logLevel: string;
  trustProxy: boolean;
  dbPath: string;
  /** 32-byte key for the optional field-encryption helpers (security/crypto.ts). */
  dataKey: Buffer;
  jwtSecret: string;
  /** Key of the CNP hash. Changing it means every driver's CNP must be set again. */
  cnpPepper: Buffer;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
  driverTokenTtlDays: number;
  corsOrigins: string[];
  rateLimitMax: number;
  loginRateLimitMax: number;
  bodyLimitBytes: number;
  /** off = no login: requests without a valid token act as the office account (db/users.repo.ts). */
  officeLogin: "on" | "off";
  ai: AiConfig;
  /** simulated = local ANAF stand-in (modules/anaf); real needs a qualified certificate (not built). */
  anafMode: "simulated" | "real";
  /** anaf = live CUI lookup in ANAF's public register; off = no network call. */
  companyLookup: "anaf" | "off";
  /** bnr = BNR reference rates for values not in lei; off = no network call. */
  exchangeRates: "bnr" | "off";
}

export interface AiConfig {
  provider: AiProviderName;
  /** Model id sent to the provider. */
  model: string;
  /** openai-compatible only: e.g. http://localhost:1234/v1 (no trailing slash). */
  baseUrl: string;
  /** openai-compatible only: sent as Bearer when set (OpenRouter etc.). */
  apiKey: string | undefined;
  anthropicApiKey: string | undefined;
  timeoutMs: number;
  maxTokens: number;
  temperature: number;
  /** Body limit for POST /ai/run only (base64 photos are big). */
  maxBodyBytes: number;
  /** AI calls per minute per user. */
  rateLimitMax: number;
  refusalFallback: boolean;
}

/**
 * Validates the environment and builds the config object.
 * Throws an Error that names the bad variables but NEVER prints their values.
 */
export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  // Treat `NAME=` (empty) the same as "not set" so defaults apply.
  const cleaned: Record<string, string> = {};
  for (const [name, value] of Object.entries(source)) {
    if (value !== undefined && value.trim() !== "") cleaned[name] = value.trim();
  }

  const parsed = envSchema.safeParse(cleaned);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "(env)"}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid configuration. Fix these variables in backend/.env:\n${problems}`);
  }
  const env = parsed.data;

  return {
    nodeEnv: env.NODE_ENV,
    host: env.HOST,
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    trustProxy: env.TRUST_PROXY === "true",
    dbPath: env.DB_PATH,
    dataKey: Buffer.from(env.DATA_KEY, "base64"),
    jwtSecret: env.JWT_SECRET,
    // No CNP_PEPPER: a separate key derived from DATA_KEY (so a pulled .env keeps working).
    cnpPepper: env.CNP_PEPPER
      ? Buffer.from(env.CNP_PEPPER, "utf8")
      : Buffer.from(hkdfSync("sha256", Buffer.from(env.DATA_KEY, "base64"), "", "cnp-pepper", 32)),
    accessTokenTtlSeconds: env.ACCESS_TOKEN_TTL_SECONDS,
    refreshTokenTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
    driverTokenTtlDays: env.DRIVER_TOKEN_TTL_DAYS,
    corsOrigins: env.CORS_ORIGINS.split(",").map((origin) => origin.trim()).filter(Boolean),
    rateLimitMax: env.RATE_LIMIT_MAX,
    loginRateLimitMax: env.LOGIN_RATE_LIMIT_MAX,
    bodyLimitBytes: env.BODY_LIMIT_BYTES,
    officeLogin: env.OFFICE_LOGIN,
    ai: {
      provider: env.AI_PROVIDER,
      model: env.AI_MODEL ?? DEFAULT_ANTHROPIC_MODEL,
      baseUrl: env.AI_BASE_URL.replace(/\/+$/, ""),
      apiKey: env.AI_API_KEY,
      anthropicApiKey: env.ANTHROPIC_API_KEY,
      timeoutMs: env.AI_TIMEOUT_MS,
      maxTokens: env.AI_MAX_TOKENS,
      temperature: env.AI_TEMPERATURE,
      maxBodyBytes: env.AI_MAX_BODY_BYTES,
      rateLimitMax: env.AI_RATE_LIMIT_MAX,
      refusalFallback: env.AI_REFUSAL_FALLBACK === "true",
    },
    anafMode: env.ANAF_MODE,
    companyLookup: env.COMPANY_LOOKUP,
    exchangeRates: env.EXCHANGE_RATES,
  };
}
