# Theme day: the first hour

Follow the steps in order. Each step ends in a working app, so you can stop
anywhere. Run the checks in step 7 whenever you are unsure.

Example used below: the theme needs **"tasks"** (`Task`), with a due date.
Replace `task` / `Task` / `tasks` with your own entity.

## 1. Name and colours (5 min)

1. `backend/src/config/project.ts`: set `PROJECT_NAME` (lowercase, dashes OK).
2. `mobile/src/config/project.ts`: set `displayName`, `slug`, `appId`
   (e.g. `com.yourteam.yourapp`), `tagline` and the brand `colors`.
3. `mobile/src/theme/tokens.ts`: adjust the palettes, spacing, radius and
   font sizes. Nothing else in the app has raw colours.
4. In `backend/.env`, change `DB_PATH` to the new name (or delete
   `backend/data/` to start with an empty database), then `npm run seed`.

## 2. Rename `items` to your entity – backend (15 min)

1. Rename the files:
   - `backend/src/modules/items/` → `modules/tasks/`, and inside it
     `items.schema.ts`, `items.service.ts`, `items.routes.ts` → `tasks.*.ts`
   - `backend/src/db/items.repo.ts` → `db/tasks.repo.ts`
   - `backend/tests/items.test.ts` → `tests/tasks.test.ts`
2. In those files, search and replace (match case): `items` → `tasks`,
   `Items` → `Tasks`, `item` → `task`, `Item` → `Task`.
3. `backend/src/db/schema.ts`: rename the table `items` → `tasks`.
4. `backend/src/app.ts`: fix the import and `registerTaskRoutes(app, deps)`.
5. Decide which fields leave the `data` JSON and become real columns.
   Rule of thumb: a column if you **filter, sort or show it in a list**
   (e.g. `due_date`, `priority`); keep the rest in `data`.
   For each column: add it to the table in `schema.ts`, to the repo's
   `SELECT`/`INSERT`/`UPDATE`, to the zod schemas and to the DTO in the service.
6. `backend/tests/rbac.test.ts` and `tests/helpers.ts` (`createItem`): rename too.
7. `cd backend; npm run typecheck; npm test`.

## 3. Rename `items` – mobile (10 min)

1. `mobile/src/services/items.ts` → `services/tasks.ts`; rename the functions.
2. `mobile/src/types.ts`: `Item` → `Task`, `NewItemInput`, `ItemChanges`;
   add the new columns from step 2.5.
3. `mobile/src/navigation/types.ts`: `ItemsList`, `ItemDetail`, `itemId`.
4. `mobile/src/screens/HomeScreen.tsx` and `ItemDetailScreen.tsx`: fix imports.
5. `cd mobile; npm run typecheck`.

## 4. AI tasks (10 min)

1. Look at `backend/src/modules/ai/tasks/extract.ts` and `classify.ts`.
2. Add your own task: copy one of them to `tasks/<name>.ts`, change `id`,
   `description`, the input/output zod schemas, `outputJsonSchema`,
   the **short** `systemPrompt` (one example, plain rules), and `mock`.
3. Register it in `backend/src/modules/ai/tasks/index.ts` (one line).
4. Not useful any more? Remove `extract` or `classify` from that list.
5. Try it in the app's **AI** tab, then `npm run ai:smoke` (step 7).

## 5. Screens (rest of the day)

| Screen | Keep / replace |
|---|---|
| `LoginScreen.tsx` | Keep; restyle only. |
| `HomeScreen.tsx` | Replace the row layout; keep load / refresh / states. |
| `ItemDetailScreen.tsx` | Replace with your entity's form. |
| `AiPlaygroundScreen.tsx` | Keep as a debug tab, or hide it before the demo. Real screens call `runAi(...)` from `services/ai.ts` the same way. |
| `SettingsScreen.tsx` | Keep; it is the first place to look when the demo breaks. |

Tabs and the item-detail route are in `mobile/src/navigation/RootNavigator.tsx`.

## 6. Fine-tune (optional, if time allows)

See the [FineTuner](https://github.com/d0minik30/FineTuner) repository: describe the task, generate
data with the teacher model, validate, fine-tune LFM3, load the new GGUF in
LM Studio, set `AI_MODEL`.

## 7. Checks before every demo

```powershell
cd backend; npm run typecheck; npm test
npm run dev                 # in one window
npm run ai:smoke            # in another: valid-output rate should be (near) 100%
cd ../mobile; npm run typecheck
```

On the phone: **Settings** shows the right server and `Reachable: yes`.
