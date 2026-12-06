/**
 * db/seed.ts
 *
 * What: creates the two demo accounts: one admin and one normal user.
 * Why:  a demo must work right after setup. Passwords come from the
 *       environment (SEED_ADMIN_PASSWORD, SEED_USER_PASSWORD) or are
 *       randomly generated and printed ONCE to the terminal. They are never
 *       written to a file or a log. More users can sign up through
 *       POST /auth/register (always with the "user" role).
 *
 * Run:  `npm run seed`            create missing users
 *       `npm run seed -- --reset` also give existing demo users new passwords
 *       `npm run seed -- --driver "Kovács István"` add a driver and print their phone login code (the app starts with none)
 */
import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { loadConfig } from "../config/env";
import { PROJECT_NAME } from "../config/project";
import { MIN_PASSWORD_LENGTH, hashPassword } from "../security/passwords";
import { openDatabase, type Db } from "./database";
import { insertDriver } from "./drivers.repo";
import { driverCodeHash, newDriverCode } from "../security/driverCodes";
import { findUserByEmail, insertUser, updateUserPassword, type Role } from "./users.repo";

interface DemoUser {
  email: string;
  role: Role;
  /** Name of the env variable that may hold this user's password. */
  passwordEnv: string;
}

export const DEMO_USERS: DemoUser[] = [
  { email: `admin@${PROJECT_NAME}.test`, role: "admin", passwordEnv: "SEED_ADMIN_PASSWORD" },
  { email: `user@${PROJECT_NAME}.test`, role: "user", passwordEnv: "SEED_USER_PASSWORD" },
];

export interface SeedResult {
  email: string;
  role: Role;
  outcome: "created" | "password reset" | "already exists (unchanged)";
  /** Set only when this run generated a new random password. */
  generatedPassword?: string;
}

export async function seedDemoUsers(db: Db, env: NodeJS.ProcessEnv, reset: boolean): Promise<SeedResult[]> {
  const results: SeedResult[] = [];

  for (const demo of DEMO_USERS) {
    const existing = findUserByEmail(db, demo.email);
    if (existing && !reset) {
      results.push({ email: demo.email, role: demo.role, outcome: "already exists (unchanged)" });
      continue;
    }

    const fromEnv = env[demo.passwordEnv]?.trim();
    if (fromEnv !== undefined && fromEnv !== "" && fromEnv.length < MIN_PASSWORD_LENGTH) {
      throw new Error(`${demo.passwordEnv} must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    }
    // 18 random bytes = 24 characters, far beyond guessable.
    const password = fromEnv || randomBytes(18).toString("base64url");
    const passwordHash = await hashPassword(password);

    if (existing) {
      updateUserPassword(db, existing.id, passwordHash);
    } else {
      insertUser(db, { id: randomUUID(), email: demo.email, passwordHash, role: demo.role, createdAt: new Date().toISOString() });
    }
    results.push({
      email: demo.email,
      role: demo.role,
      outcome: existing ? "password reset" : "created",
      ...(fromEnv ? {} : { generatedPassword: password }),
    });
  }
  return results;
}

/** Command-line entry: prints a small table of what happened. */
export async function runSeedCli(): Promise<void> {
  const config = loadConfig();
  const db = openDatabase(config.dbPath);
  const results = await seedDemoUsers(db, process.env, process.argv.includes("--reset"));
  const driverAt = process.argv.indexOf("--driver");
  const driverName = driverAt >= 0 ? process.argv[driverAt + 1]?.trim() : undefined;
  if (driverAt >= 0 && (!driverName || driverName.length < 2 || driverName.length > 80)) {
    throw new Error('Give the driver\'s name: npm run seed -- --driver "Kovács István"');
  }
  if (driverName) {
    const driver = { id: `d-${randomUUID().slice(0, 8)}`, name: driverName };
    const code = newDriverCode();
    insertDriver(db, driver, driverCodeHash(code, config.dataKey));
    console.log(`\nDriver added: ${driver.name} (${driver.id}), login code for the phone: ${code} (shown only now)`);
  }
  db.close();

  console.log("\nDemo users:");
  for (const result of results) {
    const password = result.generatedPassword
      ? `password: ${result.generatedPassword}`
      : result.outcome === "already exists (unchanged)"
        ? ""
        : "password: (taken from your .env)";
    console.log(`  ${result.role.padEnd(6)} ${result.email.padEnd(24)} ${result.outcome}  ${password}`);
  }
  if (results.some((result) => result.generatedPassword)) {
    console.log("\nGenerated passwords are shown only this once. Store them in a password manager.");
    console.log("Lost them? Run `npm run seed -- --reset`.\n");
  }
}

// Allows `node dist/db/seed.js` (used inside Docker).
if (require.main === module) {
  runSeedCli().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
