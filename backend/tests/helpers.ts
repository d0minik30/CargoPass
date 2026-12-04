/**
 * tests/helpers.ts
 *
 * What: builds a complete, private copy of the server for one test file:
 *       random keys, an in-memory database, seeded users, mock AI.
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
import { insertUser } from "../src/db/users.repo";
import { hashPassword } from "../src/security/passwords";
import type { AiProvider } from "../src/modules/ai/modelCall";
import { createMockProvider } from "../src/modules/ai/providers/mock";
import { createAnafClient } from "../src/modules/anaf/anafClient";

/** The seeded admin and demo user, plus a second normal user created only for tests. */
export const ADMIN = `admin@${PROJECT_NAME}.test`;
export const USER_A = `user@${PROJECT_NAME}.test`;
export const USER_B = `user-b@${PROJECT_NAME}.test`;
export const DRIVER_1 = `driver1@${PROJECT_NAME}.test`;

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
    // Tests never call a real model.
    AI_PROVIDER: "mock",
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
  close: () => Promise<void>;
}

export async function createTestServer(options: { env?: Record<string, string>; ai?: AiProvider } = {}): Promise<TestServer> {
  const config = testConfig(options.env);
  const db = openDatabase(":memory:");
  const ctx: AppContext = { config, db, ai: options.ai ?? createMockProvider(), anaf: createAnafClient(config, db) };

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

  return {
    app,
    ctx,
    passwords,
    login,
    close: async () => {
      await app.close();
      db.close();
    },
  };
}

/** Creates an item through the API and returns its id. */
export async function createItem(
  server: TestServer,
  session: Session,
  overrides: Partial<{ title: string; status: string; data: Record<string, unknown>; clientRequestId: string }> = {},
): Promise<string> {
  const response = await server.app.inject({
    method: "POST",
    url: "/items",
    headers: session.auth,
    payload: { title: "Example item", ...overrides },
  });
  if (response.statusCode !== 201) throw new Error(`Test item creation failed: ${response.statusCode} ${response.body}`);
  return response.json<{ item: { id: string } }>().item.id;
}
