# scripts/

Small helper scripts. Run them **from the `backend/` folder** through npm,
because they use the backend's dependencies and its `.env` file.

| File | Run with | What it does |
|---|---|---|
| `generate-secrets.mjs` | `npm run secrets` | Prints fresh random `DATA_KEY` and `JWT_SECRET` lines to paste into `backend/.env`. |
| `seed.ts` | `npm run seed` | Creates the demo users (one admin, one operator, two drivers). Passwords come from `SEED_ADMIN_PASSWORD` / `SEED_USER_PASSWORD` / `SEED_DRIVER_PASSWORD` in `.env`, or are generated and printed once. `npm run seed -- --reset` gives existing demo users new passwords. The logic lives in `backend/src/db/seed.ts`. |
| `ai-smoke.mjs` | `npm run ai:smoke` | Against a **running** server: logs in as the demo user, shows `GET /ai/health`, runs each example AI task 5 times (`-- --runs 10` for more) and prints the valid-output rate and average duration. Needs `SEED_USER_PASSWORD` in `backend/.env` (or `AI_SMOKE_EMAIL` / `AI_SMOKE_PASSWORD`). Never prints tokens or passwords. Exits with 1 if a run failed. Needs Node 22.9+ (`--env-file-if-exists`). |

Example:

```powershell
cd backend
npm run secrets
npm run seed
npm run dev        # in one window
npm run ai:smoke   # in another window
```
