# ANAF e-Transport simulator: design (approved 2026-12-05, Krisztian)

**Why:** the demo must "send to ANAF" and get a UIT without a qualified certificate (PROJECT.md 2.1 MUST 8).
The shipments module calls one `AnafClient`; a real client replaces the simulator later.

**Contract:** `docs/etransport/anaf-api/README.md` (paths, JSON field names, `stare` values, UIT rule). Error texts are
the Schematron messages from `reference-data/business-rules.json` as `[RULE-ID] message`; never invented.

## Behaviour
- `upload(xml, cif)`: not XML or bad cif → `ExecutionStatus 1` + errors, nothing stored. Otherwise store and return
  `ExecutionStatus 0` + `index_incarcare`; plus `UIT` only when XSD and Schematron both pass and the message is a
  `notificare` or `corectie`. Final state is decided at upload:
  XSD errors → `XML cu erori nepreluat de sistem`; fatal Schematron failures → `nok`; else `ok`.
- `status(index)`: `in prelucrare` until `processingMs` (default 2000) after upload, then the stored state (+ errors).
- `list(days, cif)`: stored uploads of that cif in the last `days` (1-60), fields from the README built from the XML.
- Schematron reports/warnings (`flag="warning"`) are not errors.
- Confirmare / modifVehicul / stergere: validated only; the referenced UIT is not looked up.
- UIT: 14 random chars from `0-9ACDEFHJKLMNPQRTUVWXY` (crypto) + last 2 digits of their ASCII sum.
- Uploads belong to the logged-in user (`owner_id`); status/list only return the caller's own uploads.

## Approaches
- XSD: **xmllint-wasm** (chosen; pure wasm) vs libxmljs2 (native build, unmaintained on new Node/Windows).
- Schematron: **SchXslt 1.10.1 compiled once with xslt3 → `.xsl` + `.sef.json`, run with SaxonJS** (chosen, the
  official rules unchanged) vs hand-coding op-10 rules (fallback only). SchXslt jar fetched from Maven Central (no Maven).
- Exe validator from the earlier session: rejected (Windows/Python, XSD only, rewrites ANAF texts).

## Structure
`backend/src/modules/anaf/`: anafClient.ts (interface, types, `createAnafClient`), simulatedAnafClient.ts,
validator.ts, uit.ts, anaf.repo.ts (SQL), anaf.schema.ts (zod), anaf.routes.ts. `AppContext.anaf: AnafClient`.
Routes (logged in): `POST /anaf-sim/upload/ETRANSP/:cif/2` (application/xml, 5 MB limit on this route only),
`GET /anaf-sim/stareMesaj/:index`, `GET /anaf-sim/lista/:days/:cif`.
Config `ANAF_MODE=simulated|real` (real → throws "not configured: needs a qualified certificate").
Shared-file edits: `db/schema.ts` (table `anaf_uploads`), `context.ts`, `app.ts`, `env.ts`, `.env.example`,
mobile `TripDetailScreen.tsx` ("Simulated ANAF" label).

**Non-goals:** real ANAF calls, the shipments module, any AI.
