# Team rules for AI agents

Read by Codex directly and by Claude Code through `CLAUDE.md`. These rules apply to
every agent working on this repo. Five people, one repo: keep in sync, keep it small.

Project context: PoliHack v.20, AppDev, theme "Zero-Friction Living". Read
`README.md`, then `docs/ARCHITECTURE.md` and `docs/THEME-DAY.md` before changing
structure.

**What we are building: read `docs/PROJECT.md` first.** It defines the product
(e-Transport Copilot), the hackathon scope (MUST / SHOULD / WON'T), the backend contract,
the mobile screens and the research. Build only what its section 2 lists. Official ANAF
e-Transport schema, rules and examples are in `docs/etransport/anaf-reference/`.

## Git workflow

- **One branch per person.** Never commit directly to `main`.
  Name it `<your-name>/<topic>`, e.g. `dominik/receipt-scan`. Cut it from the latest `main`.
- **Sync often** (at least every hour, and before starting anything new):
  ```bash
  git fetch origin
  git merge origin/main
  ```
  Fix conflicts on your branch, never on `main`.
- **Push your branch regularly** (`git push -u origin <branch>`) so others can see your work.
- **Merging into `main`:** only when your branch builds and passes the checks below.
  Merge `origin/main` into your branch first, re-run the checks, then merge into `main` and push.
- **Never** force-push `main`, rewrite history on someone else's branch, or commit to another
  person's branch unless they ask.
- **Commits are authored by the human teammate**, under their own git name and email.
  Do not add AI co-author trailers. Small commits, imperative messages ("Add receipt scan task").
- Never commit secrets: `.env` files, keys, passwords, model files (`*.gguf`, `*.safetensors`).

## Shared files: change carefully, tell the team

These are touched by everyone. Keep edits small and say in the commit message what changed:

- `backend/src/db/schema.ts` (tables and columns)
- `backend/src/modules/ai/tasks/index.ts` (AI task list)
- `mobile/src/types.ts`, `mobile/src/navigation/*`
- `mobile/src/theme/tokens.ts`, `mobile/src/config/project.ts`, `backend/src/config/project.ts`

No broad renames or reformatting of files you are not working on.

## Checks before merging into main

```bash
cd backend && npm run typecheck && npm test
cd ../mobile && npm run typecheck
```

All must pass. Add or update tests for new backend behaviour.

## Code conventions (keep what the template does)

- Backend: route → guards → zod validation → service → repo. All SQL lives in `*.repo.ts`
  and is parameterised. Every item route checks the owner on the server.
- New AI features = one file in `backend/src/modules/ai/tasks/` + one line in `tasks/index.ts`.
  Short system prompt, zod output schema, a `mock`.
- Mobile: colours, spacing and fonts come only from `mobile/src/theme/tokens.ts`.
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
