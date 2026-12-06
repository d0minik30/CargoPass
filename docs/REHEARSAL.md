# Dress rehearsal: the live demo, step by step

Run this exact path at least once on the demo laptop and phone before the pitch. It was rehearsed
end to end on 2026-12-06 in a browser (stand-in model, no BNR), with no errors. What is left to prove is the
**real model**, **BNR** and the **phone** on the demo network.
Papers: `docs/etransport/test-cases/02-de-invoice-cmr/` (invoice.pdf, cmr.png, email.txt; all fictitious).

## 0. Before (15 min before going on stage)

| Check | How | OK when |
|---|---|---|
| Laptop plugged in, sleep off, notifications off | | |
| LM Studio | model loaded, GPU offload all layers, Max Concurrent Predictions ≥ 3 (`LOCAL-AI.md` §6b) | Developer log shows > 20 tokens/s |
| **Empty database** | stop the backend, move `backend/data/hackapp.db` aside, start `npm run dev` | Inbox shows all zeros, Drafts 0 |
| Backend | `http://<IP>:3000/health` from the **phone** | `{"status":"ok"...}` |
| `CORS_ORIGINS` | lists every web address open on stage (office web, presentation view) | no "Cannot reach the server" |
| BNR | `GET http://<IP>:3000/exchange-rates/EUR` | a rate, not an error (else see §3) |
| Phone | APK named **CargoPass**, pointed at `<IP>:3000`, same Wi-Fi / hotspot | "Log in" with one code field opens |
| Files on the desktop | invoice.pdf, cmr.png, email.txt open in a text editor | |
| Backup video | on the laptop, offline | plays |

## 1. The path (target: under 3 minutes)

| # | Who does what | What the audience sees |
|---|---|---|
| 1 | Office → Settings → type `Kovács István` → **Add driver** | "Kovács István added" + his login code in yellow (shown only now) |
| 2 | Phone: type that code → **Log in** → office: **Done, I gave it** | empty trip list; the phone never shows other drivers' names |
| 3 | Office → **New shipment** → Invoice: **Add photo or PDF** → invoice.pdf; CMR: **Add photo or PDF** → cmr.png | "1 page" under each |
| 4 | Paste email.txt into the e-mail box → **Save e-mail** | the e-mail under "Transport e-mail" |
| 5 | **Read documents** | seconds counter; with the real model **time it** (write it here: ____ s) |
| 6 | Review: point at "UIT REQUIRED · 640 kg > 500 kg ... 15-day UIT", plate already `BH00TST` (spaces on the CMR), 3 invoice lines grouped into 2 rows by NC code, border crossing 38 Borș 2 from the e-mail | |
| 7 | Type the two **gross weights** (the invoice prints only a 640 kg total; the code does not guess): line 1 **55.84**, line 2 **584.16** | errors turn green |
| 8 | Pick driver **Kovács István** → **Approve declaration** | "Valid against ANAF schema v2" + the XML |
| 9 | **Send to ANAF** (same screen) | the UIT from the simulated ANAF (a few seconds) |
| 10 | Phone, no tap needed: trip turns from "Waiting for UIT" to the UIT + QR, **"Starts 7 Dec 2026 · valid until 21 Dec"** | |
| 11 | Phone: open the trip → **Delivered** → **Yes, delivered** | "Waiting for the office to close the trip" |
| 12 | Office Inbox → **Confirm delivery** → **Confirm full delivery** | CLOSED; scroll to the **audit log**; phone shows "Trip closed by the office" |

## 2. Know before you say it

- The countdown starts on the **transport date on the CMR (7 Dec)**. Before 7 Dec the phone says
  "Starts 7 Dec", not "15 days left": say *"valid 15 days from the transport date"*.
- After fixing, Review still lists 2 warnings (values converted from EUR, gross total split by hand).
  They are reminders, not errors; Approve works.
- The goods names are the invoice's German text (the XML accepts it).
- "Approve all" in the Inbox approves **and sends** every clean shipment.
- The client shown on the phone is our company, **DEMO INDUSTRIE SRL** (the buyer on the papers).

## 3. If something fails on stage

| Symptom | Do |
|---|---|
| Read documents runs > 3 min | keep talking about the checks (§2b of `BACKEND.md`); if it fails, play the backup video from step 5 |
| Values in lei red ("Value in lei is missing"): BNR not reachable | press **Convert from EUR**; if that fails too, type **5796.90** and **5573.16** (EUR × 5.085) |
| "Cannot reach the server" in the browser | wrong `CORS_ORIGINS` or IP: switch to the backup video |
| Phone does not update | go back and reopen the trip; Wi-Fi blocks laptop-to-phone traffic → phone hotspot |
| A paper added twice | Review shows "Paper 2 is the same file as paper 1": remove it, read again |
| Approve says a driver is missing | pick Kovács István (step 8) |
| Phone says "This code is not valid" / code lost | Office → Settings → Drivers → **New code** next to the name, type the new one |
