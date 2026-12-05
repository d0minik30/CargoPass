# Team rules for AI agents

Read by Codex directly and by Claude Code through `CLAUDE.md`. These rules apply to
every agent working on this repo. Five people, one repo: keep in sync, keep it small.

Project context: PoliHack v.20, AppDev, theme "Zero-Friction Living". Read
`README.md`, then `docs/ARCHITECTURE.md` before changing structure.

**What we are building: read `docs/PROJECT.md` first.** It defines the product
(e-Transport Copilot), the hackathon scope (MUST / SHOULD / WON'T), the backend contract,
the mobile screens and the research. Build only what its section 2 lists. Official ANAF
e-Transport schema, rules and examples are in `docs/etransport/anaf-reference/`.

**How the real process runs: read `docs/etransport/WORKFLOW.md`** before touching shipments,
document reading, the ANAF XML or the driver flow. It walks one real case end to end (who
declares, how invoices become ANAF rows, the data traps). Team version in Hungarian:
`docs/etransport/WORKFLOW.hu.md`.

## Git workflow

- **Everyone works on `main`.** No feature branches. Commit locally, push to `main` often.
- **Before every push** (pull first, then check, then push):
  ```bash
  git pull --rebase origin main
  # run the checks below; push only if they all pass
  git push origin main
  ```
  If the rebase conflicts, fix it locally (`git rebase --continue`) and re-run the checks.
  Never push a `main` that does not build: everyone pulls it.
- **Push small and often** (every 30-60 minutes). Small pushes rarely conflict.
- **Stay in your area** (e.g. one person on `backend/src/modules/agent`, one on mobile screens,
  one on docs). Ask the team before editing a shared file (list below).
- **Never** force-push `main` or rewrite pushed history.
- **Commits are authored by the human teammate**, under their own git name and email.
  Do not add AI co-author trailers. Small commits, imperative messages ("Add receipt scan task").
- Never commit secrets: `.env` files, keys, passwords, model files (`*.gguf`, `*.safetensors`).

## Progress reports (`docs/PROGRESS.md`)

- Read `docs/PROGRESS.md` before you start: it shows what everyone has done and what they need.
- **After every phase** (each finished step you push), add a situation report at the **top of
  your own section**, using the template in that file, **in the same push**.
- Say what changed for others (routes, tables, types, shared files) and who must do what.
- Edit only your own section and your row in the summary table.

## Handoffs (`docs/HANDOFFS.md`)

- Read **your** section before you start: it lists what teammates need from you.
- Need something from someone? Add `- [ ] what (from <you>, <date>)` to **their** section, in your push.
- When you finish one, tick it (`- [x]`, with the commit) in the same push.

## Gaps (`docs/GAPS.md`)

- Anything you **skip, leave half done, or build the quick way**: add a line to your section of
  `docs/GAPS.md` in the same push (`missing` / `shortcut` / `later`), and a `// shortcut:`
  comment at that place in the code for every `shortcut`.
- Found a gap in someone else's area? Add it to their section.
- Fixed one? Tick it with the commit, in the same push.

## Every push, in short

Pull → checks → commit your code **plus** the doc updates it causes: your report in
`PROGRESS.md`, ticks and new asks in `HANDOFFS.md`, new or fixed lines in `GAPS.md` → push.

## Shared files: change carefully, tell the team

These are touched by everyone. Keep edits small and say in the commit message what changed:

- `backend/src/db/schema.ts` (tables and columns)
- `backend/src/modules/ai/tasks/index.ts` (AI task list)
- `frontend/src/types.ts`, `frontend/src/navigation/*`
- `frontend/src/theme/tokens.ts`, `frontend/src/config/project.ts`, `backend/src/config/project.ts`

No broad renames or reformatting of files you are not working on.

## Checks before every push to main

```bash
cd backend && npm run typecheck && npm test
cd ../frontend && npm run typecheck
```

All must pass. Add or update tests for new backend behaviour.

## Code conventions (keep what the template does)

- Backend: route → guards → zod validation → service → repo. All SQL lives in `*.repo.ts`
  and is parameterised. Every item route checks the owner on the server.
- New AI features = one file in `backend/src/modules/ai/tasks/` + one line in `tasks/index.ts`.
  Short system prompt, zod output schema; a test answer in `backend/tests/mockAi.ts` (the app has no mock).
- Frontend (`frontend/`, one Expo app): operator web code in `src/web/` (Dávid), driver Android code
  in `src/app/` (Aron), shared code in the other `src/` folders. Colours, spacing and fonts come only
  from `frontend/src/theme/tokens.ts`.
  Screens call AI only through `runAi(...)` in `services/ai.ts`. No secrets in the app.

## Skills every agent uses

- **Frontend work** (screens, components, styling): use the **design-taste-frontend** skill.
- **All work**: use the **ponytail** skill. Write only what the task needs, reuse what the repo
  already has, keep answers and diffs short to save tokens. Never cut validation, error
  handling, security or accessibility to make code shorter.

Install once per machine:

| | Claude Code | Codex |
|---|---|---|
| ponytail | `/plugin marketplace add DietrichGebert/ponytail` then `/plugin install ponytail@ponytail` | `codex plugin marketplace add DietrichGebert/ponytail` then `codex plugin add ponytail@ponytail`, then trust its hooks in `/hooks` |
| design-taste-frontend | `npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"` | same command |
