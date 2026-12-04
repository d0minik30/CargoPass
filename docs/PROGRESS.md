# Progress

One section per teammate. **After every phase** (a finished step you push), add a situation
report at the **top** of your own section, in the same push. Edit only your own section.
Rules: `AGENTS.md` → "Progress reports".

Report template (keep it short):

```markdown
### YYYY-MM-DD HH:MM · <phase name>
- **Done:** what works now
- **Changed:** routes, tables, types, shared files touched
- **Others must do:** who, what (or "nothing")
- **Next:** your next phase
- **Blocked by:** who/what (or "nothing")
```

| Who | Area | Current phase |
|---|---|---|
| Dominik (captain) | Backend: shipments, declaration, driver routes | Step 1 done (drivers); next step 2 (shipment routes) |
| Roby | AI: Qwen extraction (`backend/src/modules/ai`) | Setting up local model |
| Krisztian | ANAF simulator (`backend/src/modules/anaf`) | Simulator on main |
| Dávid | Operator web app (Expo web) | Operator stack on main, on mock data |
| Aron | Driver Android app | Driver screens on main, on mock data |

---

## Dominik: backend

### 2026-12-04 21:10 · Step 1b: drivers without login
- **Done:** drivers have no login. `GET /drivers` is public and returns `[{ id, name }]`
  (`d-1` Kovács István, `d-2` Pop Andrei, created on server start).
- **Changed:** new `drivers` table (shared `schema.ts`), `db/drivers.repo.ts`. Removed the
  driver role, driver accounts, `SEED_DRIVER_PASSWORD` and the users-table upgrade from step 1.
- **Others must do:** Aron: drop driver login, driver picks their name from `GET /drivers`.
  Dávid: `listDrivers()` can call the real route.
- **Next:** step 2, shipment routes on seeded data (matching `Shipment` in `mobile/src/types.ts`).
- **Blocked by:** nothing.

### 2026-12-04 21:04 · Step 1: driver accounts (replaced by 1b)
- **Done:** driver role, two seeded driver accounts, `GET /drivers` for operators.

## Roby: AI

_No report yet._

## Krisztian: ANAF simulator

_No report yet. From git log (22:50–23:09): ANAF validator (XSD + compiled Schematron), UIT
generator, simulator client and routes, `anaf_uploads` table, "Simulated ANAF" label on the
driver's UIT, hardening after review._

## Dávid: operator web app

_No report yet. From git log (22:37–23:08): frontend sections of PROJECT.md, approved design and
plan, shipment types and shared mock store, inbox rules, shipments service, status guards, items
template replaced by the operator stack, one login per browser pane._

## Aron: driver Android app

_No report yet. From git log (22:36–22:42): road-sign palette, Barlow fonts, driver role; MyTrips
and TripDetail screens with UIT, QR and countdown._
