# ANAF e-Transport API: the contract our simulator copies

**How sure is this:** endpoint paths and JSON field names are taken from the open-source Go client
[printesoi/e-factura-go](https://github.com/printesoi/e-factura-go) (`pkg/etransport/rest.go`,
Apache-2.0), which talks to the real API. **Values in the examples are invented.** Things marked
_(guess)_ are not confirmed by any source we could read. ANAF's own pages (static.anaf.ro,
mfinante.gov.ro) were blocked from our build environment; check them when you can:
<https://static.anaf.ro/static/10/Anaf/Informatii_R/Servicii_web/url_eTransport.html>.

## Base URL and auth

```
https://api.anaf.ro/test/ETRANSPORT/ws/v1/     (test, still needs a certificate-backed token)
https://api.anaf.ro/prod/ETRANSPORT/ws/v1/     (production)
Authorization: Bearer <OAuth2 token from logincert.anaf.ro, obtained with a qualified certificate>
```

## 1. Upload a declaration

`POST upload/ETRANSP/{cif}/2` with `Content-Type: application/xml`, body = the e-Transport v2 XML.
`{cif}` = the declarant's CUI without "RO".

Success (`ExecutionStatus` 0):

```json
{
  "dateResponse": "202612051032",
  "ExecutionStatus": 0,
  "index_incarcare": 5003927164,
  "UIT": "DEM4T7K2P9XWAC74",
  "trace_id": "8a1c2e9e-3f1b-4c55-9a77-1d2f3b4c5d6e",
  "ref_declarant": "RE-2026-04817"
}
```

Error (`ExecutionStatus` other than 0 _(guess: 1)_):

```json
{
  "dateResponse": "202612051032",
  "ExecutionStatus": 1,
  "trace_id": "…",
  "errors": [{ "errorMessage": "…text from ANAF…" }]
}
```

Optional field `atentie` (a warning text). `dateResponse` format `yyyyMMddHHmm` _(guess, same as e-Factura)_.

## 2. Status of an upload

`GET stareMesaj/{index_incarcare}`

```json
{ "stare": "ok", "dateResponse": "202612051033", "ExecutionStatus": 0, "trace_id": "…" }
```

`stare` is one of:

| Value | Meaning |
|---|---|
| `ok` | processed, the UIT is valid |
| `nok` | processing failed (business-rule errors) |
| `in prelucrare` | still processing |
| `XML cu erori nepreluat de sistem` | XML rejected (schema errors) |

Errors come as `errors: [{ "errorMessage": "…" }]`. ANAF's exact error texts are unknown to us;
the simulator returns the Schematron rule id and message (for example `[BR-019] …`, see
`../reference-data/business-rules.json`).

## 3. List of declarations

`GET lista/{days}/{cif}` (`days` 1-60)

```json
{
  "mesaje": [{
    "uit": "DEM4T7K2P9XWAC74", "cod_decl": 90000650, "ref_decl": "RE-2026-04817", "sursa": "…",
    "id_incarcare": 5003927164, "data_creare": "…", "stare": "OK", "tip": "…", "tip_op": 10,
    "data_transp": "2026-12-05",
    "pc_tara": "DE", "pc_cod": "DE123456789", "pc_den": "Musterbau Baustoffe GmbH",
    "tr_tara": "RO", "tr_cod": "90000669", "tr_den": "TRANSCLUJ DEMO LOGISTIC SRL",
    "nr_veh": "CJ12ABC", "nr_rem1": "CJ34XYZ",
    "gr_tot_bruta": 1320, "gr_tot_neta": 1240, "val_tot": 6021.74, "nr_linii": 2,
    "mesaje": [{ "tip": "WARN", "mesaj": "…" }]
  }],
  "serial": "…", "cui": "90000650", "titlu": "…",
  "dateResponse": "…", "ExecutionStatus": 0, "trace_id": "…"
}
```

Message `stare` here is `OK` or `ERR`; inner `mesaje[].tip` is `ERR`, `WARN` or `INFO`.

## UIT

16 characters: `[0-9ACDEFHJKLMNPQRTUVWXY]{14}[0-9]{2}`. The last two digits are the last two digits of
the sum of the ASCII codes of the first 14 (XSD comment; checked against ANAF's example UIT
`6T1Q7E3U0R8T4R32`). Valid 5 days, 15 for intra-EU acquisitions, from `dataTransport`.

## What the simulator must do

`upload` → run XSD + Schematron → store → return `index_incarcare` (+ UIT when valid);
`stareMesaj` → `in prelucrare` for ~2 s, then `ok`, `nok` or `XML cu erori nepreluat de sistem`;
`lista` → the stored declarations. Same paths and JSON, under our own base URL, behind an
`AnafClient` interface so a real client can replace it. Show "Simulated ANAF" in the app.
