# Shared backend (one database for the whole team)

**What:** the shared backend and LM Studio run on **Roby's laptop**. Everyone's app (operator web, driver phone)
points at it, so all of us see the same shipments live: the operator approves, the driver's phone
shows the UIT.

**When:** demo, rehearsals, joint tests (operator + driver together). For building and `npm test`,
keep your own local backend: tests and experiments must not touch the shared data.

**Limits:** only on the **same Wi-Fi**, only while Roby's laptop is on and awake. Plain HTTP:
use a Wi-Fi you trust and **only fictitious data** (never Robi's real papers).

---

## Everyone: point your app at it

The address is `http://<IP>:3000`. Use Roby's current Wi-Fi IPv4 address for `<IP>`.

1. Check it answers, in a browser: `http://<IP>:3000/health` shows `{"status":"ok"...}`.
2. Web app (operator), in `frontend/`:
   ```powershell
   $env:EXPO_PUBLIC_API_URL="http://<IP>:3000"
   npm.cmd run web
   ```
   Open `http://localhost:8081` (operator) or `http://localhost:8081/?pane=driver` (driver).
3. Phone (Expo Go / dev build): start Expo with the same `EXPO_PUBLIC_API_URL`, phone on the same Wi-Fi.
4. No login: the app opens straight away (backend `OFFICE_LOGIN=off`). Anyone on the same Wi-Fi
   can use the office side, so run it only on our own Wi-Fi or a phone hotspot.

Switching back to your own backend: `$env:EXPO_PUBLIC_API_URL="http://localhost:3000"`, restart Expo.

**Does not connect?**
- `/health` does not open: check the Wi-Fi, whether Roby's laptop is awake, and the firewall (step 2 below).
- Venue Wi-Fi often blocks laptop-to-laptop traffic. Then all join one **phone hotspot** instead.
- Web app says it cannot reach the server but `/health` works: your page must be on
  an origin listed in `CORS_ORIGINS`. The standard Expo web address is `http://localhost:8081`.

---

## Roby: run it

Once:
1. In `backend/.env`, set `DATA_KEY` and `JWT_SECRET` (`npm.cmd run secrets`) and
   `SEED_ADMIN_PASSWORD` and `SEED_USER_PASSWORD`. Set `HOST=0.0.0.0`, `PORT=3000`, and include
   `http://localhost:8081` in `CORS_ORIGINS`. For Expo on port 8082, add `http://localhost:8082`.
   For a page opened by IP, also add its exact origin, such as `http://<IP>:8082`.
   From `backend/`, run `npm.cmd run seed` to create the accounts.
2. Windows firewall: allow port 3000 on private networks. PowerShell **as administrator**:
   ```powershell
   New-NetFirewallRule -DisplayName "HouseOfHalTech backend 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -RemoteAddress LocalSubnet -Action Allow -Profile Private
   ```
   and set the Wi-Fi as a **Private** network (Settings → Network → the Wi-Fi → Private).

Each session:
3. Use `ipconfig` to find the Wi-Fi adapter's **IPv4 Address**. Set it in `frontend/.env` as
   `EXPO_PUBLIC_API_URL=http://<IP>:3000` and share the new address with the team if it changes.
4. Start LM Studio as described below, then run `npm.cmd run dev` from `backend/`. Keep the laptop
   plugged in and awake. Start Expo from `frontend/` and use `--port 8082` if 8081 is occupied.
5. On a phone on the same Wi-Fi, open `http://<IP>:3000/health` and then connect Expo Go to the app.

The shared data is `backend/data/hackapp.db` on Roby's laptop. The new database starts empty apart
from the seeded accounts. Add drivers with `npm.cmd run seed -- --driver "Kovács István"` or
`POST /drivers`. If an existing shipment database is needed, arrange a separate migration of the
database and its matching `DATA_KEY` with Dominik before switching to it.

## AI on the shared backend

Run the LM Studio server on port 1234 with **"Serve on Local Network"** off. In `backend/.env`, set
`AI_PROVIDER=openai-compatible`, `AI_BASE_URL=http://127.0.0.1:1234/v1`,
`AI_MODEL=mistralai/ministral-3-3b`, and `AI_TIMEOUT_MS=120000` (the app waits 180 s; keep this below it). If LM Studio requires authentication,
set `AI_API_KEY` to its token in the same file. Check `GET /ai/health` after login.
