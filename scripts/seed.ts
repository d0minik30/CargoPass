/**
 * scripts/seed.ts
 *
 * What: creates the demo users (one admin, one user). Run it from the backend folder:
 *
 *           cd backend
 *           npm run seed              (create missing users)
 *           npm run seed -- --reset   (also reset existing demo passwords)
 *
 * Why here: helper scripts live in scripts/. The real work is in
 *       backend/src/db/seed.ts so it can also run inside Docker.
 */
import { runSeedCli } from "../backend/src/db/seed";

runSeedCli().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
