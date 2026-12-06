# Demo checklist: what works, what is left

Audit of `main` at `2c1c648` (2026-12-06), against `PROJECT.md` §2.1 MUST and the demo script §2.3.
Tick `[x]` with the commit or the person when done, in the same push.

## 1. Verified working (run on a clean database)

Checks: backend typecheck, **310/310 tests**, frontend typecheck: all pass.

One shipment pushed through the whole demo path on a fresh backend (simulated ANAF) and the
Expo web app in Chromium:

| MUST (§2.1) | Result |
|---|---|
| 1. Two sides, company profile | Office web opens straight on the Inbox (no login, `OFFICE_LOGIN=off`); driver side logs in with the code the office got at Add driver (no list of names); profile = constants (declarant CUI 90000650, "DEMO INDUSTRIE SRL") |
| 2. Papers per shipment, tagged | Invoice / CMR added; tags shown on Review |
| 4. Declaration needed? | "740 kg > 500 kg · intra-EU acquisition · 15-day UIT" |
| 5. Validators | Plate with spaces, missing NC code, gross < net: errors on the right field |
| 6. Review | Errors listed, "Fix 3 errors first", Approve blocked; after the fix Approve works |
| 7. XML v2 | `GET /xml` valid against ANAF's XSD + Schematron, no errors |
| 8. Send to ANAF | Simulator: upload → UIT with a valid check digit, `declared`, 15 days |
| 9. UIT to the driver | Driver trip shows UIT, **QR code**, "14 days left · valid until 19 Dec", Delivered, Truck changed, Add CMR photo |
| 10. List by status | Inbox: count tiles + columns (Need you / On the road / Ready to send ...) |
| 11. Audit log | Created → papers → edits → approved → sent → UIT → driver Delivered → confirmation to ANAF → closed |

Also: `presentation.html` loads (200); no page errors in the browser console.

**Not verifiable in this container** (no model, no ANAF / BNR access): MUST **3, Read documents**
with the local model, the live ANAF company lookup, the BNR rate. They passed on a laptop
on 12-05/12-06 (`BACKEND.md` §4, PROGRESS "first full run"); they must pass again on the demo laptop.

## 2. Mandatory before the demo

| # | What | Why it is mandatory | Who |
|---|---|---|---|
| 1 | [ ] (script: `REHEARSAL.md`; rehearsed in a browser 12-06, all steps pass) **Full dress rehearsal on the demo laptop**: LM Studio model loaded, shared backend, office web + presentation view + the APK on Aron's phone, the demo invoice + e-mail → Read documents → fix → Approve → Send → UIT on the phone → Delivered → confirm. Time Read documents | The only step of the live path not proven end to end on the demo machine (MUST 3) | Dominik + Roby (backend, model), Dávid (web), Aron (phone) |
| 2 | [x] **CargoPass**, done (shown name + pitch; internal ids `hackapp` kept so phones and the database keep working). Was: **App name**: `frontend/src/config/project.ts` still says "HackApp" / "Hackathon template" (Android icon label, browser tab); `PITCH.md` says `[app name]` | Judges see it on the phone and the slides | Team decides; then one line each in `frontend/src/config/project.ts`, `backend/src/config/project.ts` (shared files), APK rebuilt |
| 3 | [ ] **Real invoices in a public repo**: the GitHub repo is **public** and `backend/eval/extract/real/` holds Robi's real invoices (4 PDFs + e-mail); GAPS (Dominik) says remove before the demo | Real company data visible to anyone, judges included. Deleting the files on `main` does **not** remove them from history; only making the repo private (GitHub settings) does, short of a force-push the team rules forbid | Dominik decides with Roby: make the repo private, or move the files to the gitignored `eval/extract/local/` (then `readingChecks.test.ts` needs another sample PDF) |
| 4 | [x] Removed from git and ignored (stays on your disk; still in history). Was: **`backend/credentials.txt`** is committed in the public repo: a test account (`user@hackapp.test`) with its password | Harmless while the login is off, but anyone can read it; remove and add to `.gitignore` | Dominik |
| 5 | [x] Fixed: an exact copy is read once, with a warning. Was: **Same page added twice = goods doubled** (HANDOFFS, Aron 12-05): two identical pages give duplicate goods rows and a false "lines add up to 25800, invoice says 12900" | Easy to trigger live (double tap, driver and office both add the page). Fix: `/extract` skips a page whose bytes equal an earlier page's, with a warning | Dominik (backend) |
| 6 | [ ] **Shared backend settings for the demo**: `CORS_ORIGINS` lists every web origin used on stage (office web, presentation view), `AI_TIMEOUT_MS=120000`, LM Studio GPU offload all layers + Max Concurrent Predictions ≥ 3 (`LOCAL-AI.md` §6b), phone on the same Wi-Fi / hotspot | A missing CORS origin shows "Cannot reach the server" on stage (seen in this audit) | Roby (shared laptop) |
| 7 | [ ] **APK** built against the shared backend's IP, installed on the demo phone | MUST 9 is shown on the real phone | Aron |
| 8 | [ ] **Backup video** of the full path (§2.3 step 6) and one rehearsal against the 3-minute pitch | If Wi-Fi or the model fails live | Krisztian |

## 3. Not mandatory (after the demo, or only if the list above is done)

- Romanian server texts (check messages, no-UIT reason in English inside the Romanian app): HANDOFFS, Aron.
- `GET /exchange-rates`: tell "BNR did not answer" from "no rate for that day".
- SHOULD items still open: expiry push notification (Aron), highlight on the photo, Claude fallback (Roby).
- Everything under `later` / `shortcut` in `GAPS.md`.
