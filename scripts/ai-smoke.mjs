/**
 * scripts/ai-smoke.mjs
 *
 * What: checks the AI pipeline against a RUNNING backend: logs in as the
 *       seeded demo user, calls GET /ai/health, then runs every example
 *       task 5 times with POST /ai/run and prints the valid-output rate and
 *       the average duration per task.
 * Why:  small local models are not 100% reliable. Run this after changing
 *       the model, a prompt or AI_TEMPERATURE, and before every demo.
 *
 * Run:  cd backend
 *       npm run dev            (in another window)
 *       npm run ai:smoke       (optional: npm run ai:smoke -- --runs 10)
 *
 * Login: AI_SMOKE_EMAIL / AI_SMOKE_PASSWORD, or the seeded demo user
 *        (user@<PROJECT_NAME>.test with SEED_USER_PASSWORD from backend/.env).
 *
 * It never prints tokens or passwords. Exit code 1 if any run failed.
 */
import { readFileSync } from "node:fs";

const API = (process.env.API_URL ?? `http://127.0.0.1:${process.env.PORT ?? 3000}`).replace(/\/+$/, "");
const runsArg = process.argv.indexOf("--runs");
const RUNS = runsArg > 0 ? Math.max(1, Number(process.argv[runsArg + 1]) || 5) : 5;

/** Reads PROJECT_NAME from backend/src/config/project.ts so the demo email matches. */
function projectName() {
  try {
    const source = readFileSync(new URL("../backend/src/config/project.ts", import.meta.url), "utf8");
    return /PROJECT_NAME\s*=\s*"([^"]+)"/.exec(source)?.[1] ?? "hackapp";
  } catch {
    return "hackapp";
  }
}

const EMAIL = process.env.AI_SMOKE_EMAIL ?? `user@${projectName()}.test`;
const PASSWORD = process.env.AI_SMOKE_PASSWORD ?? process.env.SEED_USER_PASSWORD;

/** One realistic input per example task. Add your own tasks here on theme day. */
const SAMPLES = {
  extract: {
    text: "Hi, I'm Ana Pop from Cluj. I'd like to book a table for 4 people on Friday at 19:30.",
    fields: ["name", "city", "people", "day", "time"],
  },
  classify: {
    text: "The app closes by itself every time I open the camera screen.",
    labels: ["bug", "question", "feature_request"],
  },
};

async function call(method, path, { token, body } = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return { status: response.status, data };
}

const errorCode = (result) => result.data?.error?.code ?? `HTTP ${result.status}`;

async function main() {
  if (!PASSWORD) {
    console.error("No password: set SEED_USER_PASSWORD in backend/.env (then `npm run seed -- --reset`) or AI_SMOKE_PASSWORD.");
    process.exit(1);
  }

  let login;
  try {
    login = await call("POST", "/auth/login", { body: { email: EMAIL, password: PASSWORD } });
  } catch {
    console.error(`Cannot reach ${API}. Is \`npm run dev\` running?`);
    process.exit(1);
  }
  if (login.status !== 200) {
    console.error(`Login as ${EMAIL} failed: ${errorCode(login)}`);
    process.exit(1);
  }
  const token = login.data.accessToken;

  const health = await call("GET", "/ai/health", { token });
  console.log(`AI smoke test against ${API}`);
  console.log(`  provider: ${health.data?.provider}   model: ${health.data?.model}   reachable: ${health.data?.reachable}\n`);

  const tasks = (await call("GET", "/ai/tasks", { token })).data?.tasks ?? [];
  let failures = 0;

  for (const task of tasks) {
    const input = SAMPLES[task.id];
    if (!input) {
      console.log(`  ${task.id.padEnd(12)} skipped (no sample input in scripts/ai-smoke.mjs)`);
      continue;
    }
    let valid = 0;
    let totalMs = 0;
    const errors = new Map();
    for (let run = 1; run <= RUNS; run++) {
      const started = Date.now();
      const result = await call("POST", "/ai/run", { token, body: { task: task.id, input } });
      totalMs += Date.now() - started;
      if (result.status === 200 && result.data?.output) valid += 1;
      else errors.set(errorCode(result), (errors.get(errorCode(result)) ?? 0) + 1);
    }
    failures += RUNS - valid;
    const rate = Math.round((valid / RUNS) * 100);
    const errorText = [...errors].map(([code, count]) => `${code} x${count}`).join(", ");
    console.log(`  ${task.id.padEnd(12)} valid ${valid}/${RUNS} (${rate}%)   avg ${Math.round(totalMs / RUNS)} ms${errorText ? `   errors: ${errorText}` : ""}`);
  }

  // Revoke the session we just created.
  await call("POST", "/auth/logout", { body: { refreshToken: login.data.refreshToken } });
  console.log(failures === 0 ? "\nAll runs returned valid output." : `\n${failures} run(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

void main();
