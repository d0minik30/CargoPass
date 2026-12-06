/**
 * tests/helpers.ts
 *
 * What: builds a complete, private copy of the server for one test file:
 *       random keys, an in-memory database, seeded users, test data, the test AI.
 * Why:  tests never touch the real database or network, never share state,
 *       and never contain hardcoded secrets (keys and passwords are random
 *       on every run).
 */
import { randomBytes, randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app";
import { loadConfig, type AppConfig } from "../src/config/env";
import { PROJECT_NAME } from "../src/config/project";
import type { AppContext } from "../src/context";
import { openDatabase } from "../src/db/database";
import { seedDemoUsers } from "../src/db/seed";
import { seedTestData } from "./fixtures";
import { insertUser } from "../src/db/users.repo";
import { hashPassword } from "../src/security/passwords";
import { createRefreshToken } from "../src/security/tokens";
import { insertDriverSession } from "../src/db/drivers.repo";
import type { AiProvider } from "../src/modules/ai/modelCall";
import { createTestAi } from "./mockAi";
import { createCompanyLookup } from "../src/modules/companies/companyLookup";
import { createExchangeRates } from "../src/modules/rates/bnrRates";
import { createAnafClient } from "../src/modules/anaf/anafClient";

/** The seeded admin and demo user, plus a second normal user created only for tests. */
export const ADMIN = `admin@${PROJECT_NAME}.test`;
export const USER_A = `user@${PROJECT_NAME}.test`;
export const USER_B = `user-b@${PROJECT_NAME}.test`;

export function testEnvVars(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
    DB_PATH: ":memory:",
    DATA_KEY: randomBytes(32).toString("base64"),
    JWT_SECRET: randomBytes(48).toString("base64url"),
    // High limits so normal tests are never rate limited.
    RATE_LIMIT_MAX: "100000",
    LOGIN_RATE_LIMIT_MAX: "100000",
    // Most tests check the login rules; the no-login mode has its own test.
    OFFICE_LOGIN: "on",
    // Tests never call a real model.
    AI_PROVIDER: "openai-compatible",
    AI_MODEL: "test-model",
    // ...nor ANAF's company register.
    COMPANY_LOOKUP: "off",
    EXCHANGE_RATES: "off",
    ...overrides,
  };
}

export function testConfig(overrides: Record<string, string> = {}): AppConfig {
  return loadConfig(testEnvVars(overrides));
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string; role: string };
  /** Ready-made header object for app.inject(). */
  auth: { authorization: string };
}

export interface TestServer {
  app: FastifyInstance;
  ctx: AppContext;
  passwords: Record<string, string>;
  login: (email: string) => Promise<Session>;
  /** Headers of a phone logged in as this driver (a session made directly, as POST /drivers/login does). */
  driverAuth: (driverId: string) => { authorization: string };
  /** The driver taps Delivered on every trip on the road, so they may send new papers (one load at a time). */
  finishTrips: (driverId: string) => Promise<void>;
  close: () => Promise<void>;
}

export async function createTestServer(options: { env?: Record<string, string>; ai?: AiProvider } = {}): Promise<TestServer> {
  const config = testConfig(options.env);
  const db = openDatabase(":memory:");
  seedTestData(db);
  const ctx: AppContext = { config, db, ai: options.ai ?? createTestAi(), anaf: createAnafClient(config, db), companies: createCompanyLookup(config), rates: createExchangeRates(config) };

  const passwords: Record<string, string> = {};
  for (const user of await seedDemoUsers(db, {}, false)) {
    passwords[user.email] = user.generatedPassword!;
  }
  passwords[USER_B] = randomBytes(18).toString("base64url");
  insertUser(db, {
    id: randomUUID(),
    email: USER_B,
    passwordHash: await hashPassword(passwords[USER_B]),
    role: "user",
    createdAt: new Date().toISOString(),
  });

  const app = await buildApp(ctx);

  const login = async (email: string): Promise<Session> => {
    const response = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: passwords[email] } });
    if (response.statusCode !== 200) throw new Error(`Test login failed for ${email}: ${response.statusCode}`);
    const body = response.json<Omit<Session, "auth">>();
    return { ...body, auth: { authorization: `Bearer ${body.accessToken}` } };
  };

  const driverAuth = (driverId: string) => {
    const session = createRefreshToken();
    insertDriverSession(db, { id: session.id, driverId, secretHash: session.secretHash });
    return { authorization: `Bearer ${session.token}` };
  };

  const finishTrips = async (driverId: string) => {
    const headers = driverAuth(driverId);
    const trips = (await app.inject({ headers, method: "GET", url: `/drivers/${driverId}/trips` })).json<Array<{ id: string; status: string }>>();
    for (const trip of trips.filter((t) => t.status === "declared" || t.status === "ready")) {
      const done = await app.inject({ headers, method: "POST", url: `/drivers/${driverId}/trips/${trip.id}/delivered` });
      if (done.statusCode !== 200) throw new Error(`Test Delivered failed for ${trip.id}: ${done.statusCode}`);
    }
  };

  return {
    app,
    ctx,
    passwords,
    login,
    driverAuth,
    finishTrips,
    close: async () => {
      await app.close();
      db.close();
    },
  };
}

