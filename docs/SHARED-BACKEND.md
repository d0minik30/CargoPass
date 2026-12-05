# Shared backend (one database for the whole team)

**What:** one backend runs on **Dominik's laptop**. Everyone's app (operator web, driver phone)
points at it, so all of us see the same shipments live: the operator approves, the driver's phone
shows the UIT. Decided 2026-12-05.

**When:** demo, rehearsals, joint tests (operator + driver together). For building and `npm test`,
keep your own local backend: tests and experiments must not touch the shared data.

**Limits:** only on the **same Wi-Fi**, only while Dominik's laptop is on and awake. Plain HTTP:
use a Wi-Fi you trust and **only fictitious data** (never Robi's real papers).

---

## Everyone: point your app at it

The address is `http://<IP>:3000`. Dominik posts `<IP>` in the team chat; it changes with the Wi-Fi.

1. Check it answers, in a browser: `http://<IP>:3000/health` shows `{"status":"ok"...}`.
2. Web app (operator), in `frontend/`:
   ```powershell
   $env:EXPO_PUBLIC_API_URL="http://<IP>:3000"
   npm run web
   ```
   Open `http://localhost:8081` (operator) or `http://localhost:8081/?pane=driver` (driver).
3. Phone (Expo Go / dev build): start Expo with the same `EXPO_PUBLIC_API_URL`, phone on the same Wi-Fi.
4. Log in as `user@hackapp.test`. Dominik gives you the password in person or a private message:
   never in the repo, an issue or a screenshot.

Switching back to your own backend: `$env:EXPO_PUBLIC_API_URL="http://localhost:3000"`, restart Expo.

**Does not connect?**
- `/health` does not open: other Wi-Fi, Dominik's laptop asleep, or the firewall (Dominik, step 2).
- Venue Wi-Fi often blocks laptop-to-laptop traffic. Then all join one **phone hotspot** instead.
- Web app says it cannot reach the server but `/health` works: your page must be on
  `http://localhost:8081` (that origin is allowed); tell Dominik if you use another address.

---

## Dominik: run it

Once:
1. `backend/.env`: `DATA_KEY`, `JWT_SECRET`, `SEED_USER_PASSWORD` set (`npm run secrets`),
   `HOST=0.0.0.0`, `PORT=3000`, `CORS_ORIGINS=http://localhost:8081`, `npm run seed`.
2. Windows firewall: allow port 3000 on private networks. PowerShell **as administrator**:
   ```powershell
   New-NetFirewallRule -DisplayName "HouseOfHalTech backend 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
   ```
   and set the Wi-Fi as a **Private** network (Settings → Network → the Wi-Fi → Private).

Each session:
3. `ipconfig` → the Wi-Fi adapter's **IPv4 Address** (e.g. `192.168.1.23`) → post it in the team chat.
4. `cd backend`, `npm run dev`. Keep the laptop plugged in and set not to sleep.
5. Check from your phone's browser: `http://<IP>:3000/health`.

The shared data is the file `backend/data/hackapp.db` on Dominik's laptop. The app starts empty (no
demo shipments, no drivers; old demo rows are removed on start). Add drivers with
`npm run seed -- --driver "Kovács István"` (or `POST /drivers`). A fresh start: stop the server, delete
that file, `npm run seed`, start again.

## AI on the shared backend

- Roby's local model: in LM Studio, turn on **"Serve on Local Network"**, then in Dominik's
  `backend/.env`: `AI_PROVIDER=openai-compatible`, `AI_BASE_URL=http://<Roby's IP>:1234/v1`,
  `AI_MODEL=<model id>`, `AI_TIMEOUT_MS=300000`. Roby's laptop must stay on too.
