# Idea context: e-Transport copilot (working idea, not yet approved)

Status: **brainstorming**. The team chose the B2B direction on 2026-12-04; the niche
(road freight) and the feature list below are proposals waiting for team approval.
Nothing here is built. Facts marked _(verify)_ come from secondary sources.

Theme: PoliHack v20, AppDev, "Zero-Friction Living - Smart Tools for Everyday Problems".
Pitch angle for the theme: zero friction for small business owners.

## 1. The idea in one line

> Photograph the shipment papers; a local model reads them, plain code checks them,
> and the e-Transport declaration is ready, without the company's data leaving the machine.

## 2. Why B2B, why this niche

- Romania has the **lowest enterprise AI adoption in the EU: 5.2%** (EU 20%, 2025).
- Only ~25% of Romanian firms pay for cloud (EU ~53%), so a **local** model is a selling point.
- New ANAF systems (e-Factura, SAF-T, e-TVA, **e-Transport**) create manual retyping and fines.
- Road freight: ~48,000 firms, 19,000 with a single truck.
- **26.2M lei in e-Transport fines in 2025**, ~80% of the value for undeclared transports or expired UIT codes.
- No AI found in Romanian transport software (truckTMS, CMR Management, Cargoson).

Runner-up niches: accounting firms (receipt photo -> SAGA XML import, documented; crowded
by Profluo, Cosmio, Declaro), building administrators (best theme fit), HoReCa HACCP logs.

## 3. The problem

**Who declares:** usually the company that owns the goods (the Romanian buyer for
imports and intra-EU purchases, the seller for exports), often through a freight
forwarder. The carrier must carry a valid UIT on the CMR and is stopped and fined
without one. _(verify against the ANAF e-Transport guide 2025)_

**What goes wrong today:**
- Data sits in a supplier invoice (often German, Italian, Hungarian), a CMR photo and
  an order email; someone retypes it into ANAF's SPV portal for every shipment.
- The declaration must exist before the truck moves.
- A UIT is valid **5 calendar days** (15 for intra-EU acquisitions and some storage
  operations), counted from the declared start date; a delayed truck means an expired code.
  Declare at most 3 days before the start. (ANAF e-Transport guide 2025)
- A new truck, plate or date means amending the declaration.
- Scope: vehicles of 2.5 t or more carrying a consignment over 500 kg gross **or** over
  10,000 lei; below both, no UIT is needed. (OPANAF 1337/2024 art. 1(4))
- Clearest unserved segment: **intra-EU acquisitions and imports**, where the data arrives
  on a foreign supplier's invoice and CMR before anything is in the Romanian ERP.
  Oblio, SmartBill and Saga generate declarations only from documents already typed in.
- Fines: 20,000-100,000 lei per case for companies, possible confiscation. _(verify)_

**Problem statement:** every cross-border shipment forces a small company to retype
foreign paperwork into ANAF's portal against a deadline, and one slip costs tens of
thousands of lei.

**Primary user (proposal):** the office clerk of a small company that imports or
exports. Growth pitch: freight forwarders (many clients, batch review).

## 4. Workflow

```
1. Collect   invoice PDF, CMR photo or order email
2. Read      model extracts sender, recipient, goods, NC codes, weight, value,
             plate, route, dates (documents in any language)
3. Decide    rules: is a UIT needed at all?
4. Check     CUI check digit, live ANAF company lookup, plate format, sums,
             required fields; failures and unsure fields -> review queue
5. Declare   e-Transport XML (real product: ANAF API; demo: valid XML)
6. Watch     UIT expiry countdown, amend alerts, UIT sent to the driver
```

Not in scope: transport management, route planning, GPS tracking (a separate legal duty).

**The model reads; code decides.** The model only turns documents into JSON. The
exemption rule, validators and XML are deterministic code, which is what businesses trust.

## 5. Feature list (proposal)

### MUST (the live demo, ~24 h)
1. Login + company profile (name, CUI). Login exists in the template.
2. Capture 1-2 photos per shipment (CMR + invoice). Image picker exists.
3. Extraction AI task (one file in `backend/src/modules/ai/tasks/`); empty when unsure.
4. "Is a declaration needed?" rule.
5. Validators: CUI checksum, live ANAF lookup, plate format, sums, required fields.
6. Review screen: fields green/red next to the photo, inline edit.
7. e-Transport XML generation, checked against ANAF's schema; share/download.
8. Shipment list with status (Draft / Needs review / Ready / Declared) and UIT countdown.
9. Audit log: model output, who changed what, who approved.

### SHOULD (if MUST is stable)
10. Notification before UIT expiry.
11. Send UIT + QR to the driver via the share sheet.
12. Highlight on the photo where each field came from.
13. Big-model fallback (Claude) when the small one is unsure, with the company's consent.
14. Amend a declaration (truck, plate, date).
15. Foreign-language document in the demo (German or Hungarian CMR).
16. Measured results on our test set: share with no human correction, time saved. Measured numbers only.

### WON'T (pitch slide at most)
- Real ANAF submission (needs a qualified certificate); demo stops at valid XML.
- GPS, routing, TMS, invoicing, e-Factura, customs (non-EU borders).
- Other countries' adapters (EKÁER, SENT), multi-client forwarder accounts.
- On-phone model; fine-tuning only if test accuracy is weak.

### Needed, not features
- ~20 test documents (real, redacted + generated) to measure against.
- Model test in hour one: Qwen3-VL vs LFM on Romanian and German papers.
- ANAF list of high-fiscal-risk NC codes.

## 6. Why not just ChatGPT / Claude

A plain LLM can read the paper but cannot do the job:
- it is confidently wrong; we validate with code and send doubts to a human;
- it does not produce or submit ANAF's XML;
- it does not remember shipments or watch the 15-day expiry;
- shipment papers hold prices, suppliers and customers; our model runs locally;
- pasting documents one by one into a chat does not scale to dozens a day;
- no audit trail for an ANAF inspection; it costs per use.

Honest caveat: big models read better, so they can be an opt-in fallback.

Judge line: *ChatGPT reads the waybill. We check it, declare it and watch the expiry,
without the company's data leaving the machine.*

## 7. Model choice (risk)

- **LFM (template default) does not list Romanian** among supported languages.
- Qwen3 covers 119 languages (Romanian named only in secondary sources) _(verify)_;
  Qwen3-VL-2B has a documented invoice fine-tuning recipe. OpenLLM-Ro has Romanian
  fine-tunes (RoQwen3-VL-2B; RoGemma3-4B is non-commercial).
- Swapping is a config change: the backend talks to any OpenAI-compatible server.
- LM Studio warns structured output is unreliable below 7B: keep the existing parser + retry.

## 8. Beyond Romania (pitch, not build)

- Core (document -> shipment JSON -> checks -> review) is the same across Europe; only
  the national output adapter differs.
- Similar systems: Hungary **EKÁER** (since 2015, now mainly risky goods, the model for
  RO e-Transport), Poland **SENT** (sensitive goods + GPS).
- EU **eFTI**: from **9 July 2027** authorities must accept electronic freight data from
  certified platforms. e-CMR is spreading (Serbia, North Macedonia, Montenegro, Albania in 2026).
- Pitch: start in Romania, where mistakes are strictest and costliest; same core from
  Hungary to Poland; eFTI makes digital freight data an EU-wide need from 2027.

## 9. Proposed team split

| Who | What |
|---|---|
| Dávid | Mobile screens (list, capture, review) |
| 1 | Backend: shipment entity, rules, validators, XML |
| 1 | AI: extraction task, model choice, evaluation |
| 1 | Data: test documents, ANAF XML schema, risky-goods list |
| 1 | Pitch, demo script, testing, backup video |

## 10. Open questions

1. Confirm who declares in which case (ANAF guide 2025). Decides the customer.
2. Primary user: the company's clerk (proposal) or freight forwarders?
3. Does Qwen3-VL read Romanian and German shipment papers well enough?
4. Can we use ANAF's e-Transport test environment, or stop at schema-valid XML?
5. PoliHack judging rubric (ask the organisers).

## 11. Parked alternatives

- **Plan A, student errand app:** photo of a document becomes an errand placed on the
  daily bus/car route (CTP GTFS, live City Hall parking feed `sitpark.json`, no key).
- **Scam Shield:** SMS screenshot -> scam verdict + family alert (DNSC cases +91% in 2025).
- **Bill & Split:** utility bill photo -> anomaly check + roommate split.

## Sources

- Eurostat AI use 2025: https://ec.europa.eu/eurostat/web/products-eurostat-news/w/ddn-20251211-2
- e-Transport fines 2025: https://startupcafe.ro/e-transport-2026-antifrauda-anaf-a-dat-amenzi-de-aproape-2-milioane-eur-in-doar-trei-luni-principalele-abateri-101094
- UNTRR haulier numbers: https://www.zf.ro/anuar-logistica-transporturi-2026/interviu-radu-dinescu-secretar-general-untrr-ponderea-costului-cu-23171620
- ANAF e-Transport guide 2025: https://static.anaf.ro/static/10/Anaf/AsistentaContribuabili_r/Ghid_RO_e_Transport_2025.pdf
- OPANAF 1337/2024: https://static.anaf.ro/static/10/Anaf/legislatie/OPANAF_1337_2024.pdf
- Mainfreight on e-Transport: https://mainfreight.com/en-nz/the-ro-e-transport-system-in-romania
- Essers e-Transport FAQ: https://www.essers.com/faq-romania-e-transport/
- ANAF web services (company lookup): https://static.anaf.ro/static/10/Anaf/Informatii_R/Servicii_web/servicii_sincron.html
- SAGA XML import: https://manual.sagasoft.ro/sagac/topic-76-import-date.html
- Qwen3: https://qwenlm.github.io/blog/qwen3/
- LFM2.5 languages: https://huggingface.co/LiquidAI/LFM2.5-1.2B-Instruct
- OpenLLM-Ro: https://huggingface.co/OpenLLM-Ro
- LM Studio structured output: https://lmstudio.ai/docs/app/api/structured-output
- Review queue practice: https://www.llamaindex.ai/blog/ocr-document-processing-review-queues
- EKÁER vs RO e-Transport: https://www.europeanpapers.eu/e-journal/national-esystems-combating-vat-evasion-intra-eu-trade-hungary-eaker-romania-ro-etransport
- eFTI regulation: https://transport.ec.europa.eu/transport-themes/logistics-and-multimodal-transport/efti-regulation_en
- e-CMR 2026: https://trans.info/en/ecmr-in-2026-434860
