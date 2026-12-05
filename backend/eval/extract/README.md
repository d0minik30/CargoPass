# Reading accuracy test

`cd backend && npm run ai:accuracy` runs the `shipment-extract` task with the model in `backend/.env`
on the samples here and prints **right / empty / wrong** per field. Options: `-- --case PDF`
(name contains), `-- --all` (print right fields too), `-- --local` (only your own samples).

Scored as the app delivers it: after the model, code fills empty fields the text says plainly
(total weight, supplier VAT number, e-mail plates, carrier, date; `textFallbacks.ts`). Scores from
before 5 Dec 2026 (afternoon) are the model alone. `-- --raw` scores the validated model JSON
before the task's invoice output transform and before `textFallbacks.ts`. It excludes all `@`
derived fields and fails on empty required readings as well as wrong ones. Raw and app scores
have different denominators; compare like with like, per sample, on the same PDF reader and model.

`case-02.json` adds the existing German invoice/CMR PDFs and booking e-mail from
`docs/etransport/test-cases/02-de-invoice-cmr/`. Numeric answers come from `expected.json`,
the transport date and crossing from `email.txt`, and the accepted names from the original
item descriptions and literal Romanian translations. No ANAF declaration/XML is sent to the model.
Run `npm run ai:accuracy -- --case 02-de-invoice-cmr --raw --all` for the raw reading or omit
`--raw` to also check code grouping and border mapping. The names are checked against explicit
accepted variants; review any other faithful translation manually rather than accepting arbitrary text.
The model must read three physical invoice lines; the second declaration row is derived by code.

The samples in this folder are fictitious. **`real/`** holds Robi's real case (4 invoices split one
per file, the request e-mail; answers checked against the two ANAF notifications), committed with
the team's agreement until the demo: `npm run ai:accuracy -- --real`. Other real papers go in
`local/`, which is gitignored.

## Your own samples: `eval/extract/local/`

Put the files in `backend/eval/extract/local/` and write `local/cases.json` (paths relative to `local/`):

```json
{
  "cases": [
    {
      "name": "Real invoice 1",
      "kind": "invoice",
      "pdf": "invoice1.pdf",
      "expected": {
        "supplier.country": "FR",
        "document.number": "12345",
        "goods.length": 2,
        "goods.0.quantity": 40,
        "goods.0.unitPrice": 27.608,
        "goods.0.value": 1104.32,
        "goods.0.currency": "EUR",
        "totalGrossKg": 640,
        "@rows.0.ncCode": "94051140"
      }
    },
    { "name": "Real CMR 1", "kind": "cmr", "image": "cmr1.jpg", "expected": { "transport.plate": "HU ABC 123" } },
    { "name": "Transport e-mail 1", "kind": "request", "text": "email1.txt", "expected": { "borderCrossing": "*" } }
  ]
}
```

- `kind`: `invoice`, `cmr`, `aviz` or `request` (the transport e-mail, as a `.txt` file).
- A file: `pdf` (with a text layer), `image` (JPG / PNG: needs a vision model) or `text`.
- `expected`: only the fields you know. `null` = not on the paper (must stay empty), `"*"` = any value.
  Paths: `supplier.name`, `goods.0.ncCode`, `goods.length`, `transport.plate`, `document.date`
  (YYYY-MM-DD) and so on (`DocumentReading` in `src/modules/shipments/extraction.ts`). Derived by
  code: `@rows.N.ncCode` / `@rows.N.valueLei` (ANAF rows), `@border` (crossing code),
  `@supplierCountry`.
