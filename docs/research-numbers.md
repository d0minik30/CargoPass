# Research: the numbers (draft, not committed)

Collected 2026-12-05. Tags: **[official]** = ANAF text, **[secondary]** = press citing ANAF,
**[estimate]** = our own arithmetic, label it as such on any slide.

---

## 1. e-Transport sanctions (ANAF Antifraud data via press) [secondary]

| Period | Sanctions + warnings | Fines | Confiscations |
|---|---|---|---|
| 2024 | 1,607 | 24.89M lei | > 180M lei |
| 2025 | 1,266 | 26.17M lei | 2.81M lei |
| Q1 2026 | 484 | ~10M lei (~€2M) | 0.91M lei |

- **Three offences make ~80% of the money every year:** undeclared transports, expired UIT
  codes, and unloading in Romania goods declared as transit.
  - 2024: those three = 20.96M lei fines + 178.19M lei confiscations.
  - 2025: those three = 20.23M lei fines + 2.63M lei confiscations.
  - Q1 2026: those three = 8.23M lei fines + 0.83M lei confiscations.
- **Q1 2026 is running at ~1,900 sanctions / ~40M lei a year** if the pace held [estimate];
  no H1 or 9-month 2026 figure is published yet (searched, none found).
- Fines ÷ sanctions: 2025 ≈ 20,700 lei; Q1 2026 ≈ 20,600 lei [estimate]. Not an average fine: the
  counts include warnings, so do not put "average fine" on a slide.
- Fines for companies: **20,000-100,000 lei** per offence (OUG 41/2022 art. 13^1). The articles
  say fines apply since 1 January 2023 (OUG 132), not from July 2024.
- Total confiscations 2024 to Q1 2026: **over 183M lei** (>180 + 2.81 + 0.91) [estimate].
- 2024 confiscations were huge (>180M lei) and fell to 2.8M lei after OUG 129/2024 made
  confiscation graduated (none on the 1st offence, then 15% / 50% / 100%).
- One roadside month for scale (March 2025) [official, ANAF release]: 13,056 vehicles
  checked, 3.25M lei fines, 0.76M lei goods confiscated; 20.8M lei extra tax assessed
  after risk-based follow-up checks.

**Unclear figure:** the articles say "64,544 transports declared in 2024 and 83,523 in 2025"
(56,161 until 29 Apr 2026). That cannot be all UITs (see section 2: ~2.8M per *month*). It is
probably a subset (e.g. transports checked or flagged). Do not use it on a slide.

## 2. Scale of the system [official]

- **2,821,673 UIT codes in one month (March 2025)**, ~75% domestic high-risk goods,
  ~25% international.
- **37,011 companies declared that month**: 28,973 (78%) international, 8,038 (22%) domestic
  high-risk.
- So roughly **~700,000 international UITs a month** and **~29,000 companies** doing it
  [estimate from the two numbers above].
- Detection rate: ~1,300 sanctions vs. ~30M+ UITs a year ≈ **0.004%** [estimate]. Keep the
  honest framing already in PROJECT.md: the pain is the manual work on every declaration
  plus a ≥20,000 lei downside when one slips, not "everyone gets fined".

## 3. What companies pay today

### Software
| Tool | Price | e-Transport |
|---|---|---|
| SmartBill Facturare | from **€5.84/month + VAT** (Silver: 30 invoices/month; Gold 100; Platinum unlimited). Extra user €1.50/month | **Add-on, from €1.99/month + VAT** on every plan, no UIT cap stated |
| SmartBill Gestiune + Facturare | from **€16.32/month + VAT** | same add-on |
| Oblio | free tier exists (plan prices page returned 404) | **free** on Facturare and Stocuri |
| Procesio eTransport HUB | free up to 30 UIT/month | needs Excel input |
| Deloitte D.Tax, PwC | not public (enterprise, ERP connector) | n/a |

- Cheapest SmartBill + e-Transport: (5.84 + 1.99) × 12 ≈ **€94/year + VAT**;
  with Gestiune ≈ **€220/year + VAT** [estimate].
- **The software is cheap; the labour is not.** None of these tools read a foreign invoice or
  CMR: a person still retypes the data. That is our pitch, not "SmartBill is expensive".
- **Purchases (checked 6 Dec 2026):** Oblio declares an intra-EU acquisition from a supplier
  document / NIR typed into the app; Saga generates it from its Intrari screens. SmartBill's public
  pages only describe declarations from invoices the company issues. So "billing software only
  declares sales" is wrong: the true gap is that nobody reads the foreign paper.

### SmartBill as a business [secondary]
- Owned 100% by Visma (Norway) since founders sold last shares; CEO Alex Leca.
- Revenue **~€15M in 2024** (+70% since Visma entered in 2020).
- **150,000+ customers end of 2024, ~160,000 cited later.** No 2025 revenue published.
- If even 10% of its customers paid the €1.99 e-Transport add-on ≈ €380k/year [estimate,
  illustrative only: SmartBill does not publish add-on uptake].

### Time
- UNTRR "15-60 minutes per rejected or late UIT" (PROJECT.md): **no source found** on 6 Dec 2026; removed from the deck. Do not use.
- UNTRR (2026) asked the Finance Ministry to fix the platform and **suspend fines** until it
  works: missing rules for some operations, unstable app and API, no English version for
  foreign drivers, OUG 129/2024 changes not yet in the system.
- No published figure for minutes per normal declaration. If we want one, time ourselves
  retyping a real invoice + CMR into the SPV form and quote it as our own measurement.

## 4. Other ANAF penalties worth one line on a slide [secondary]

- **e-Factura B2B:** not sending through e-Factura = fine of **15% of the invoice total**.
- **e-Factura B2C** (from 1 Jul 2025): 1,000-10,000 lei by company size.
- **GPS data** for UIT transports: fines from 2026 (press cites 50,000 lei per case).
- **TollRo** (new truck road toll, 1 Oct 2026): UNTRR says +10-25% domestic transport cost;
  another system carriers are fighting with. Context only, not our product.

## 5. What actually gets fined

- **Malformed XML is not what gets fined.** ANAF rejects invalid XML
  (`nok`) and gives no UIT; the fine comes when the truck then moves **without a valid UIT**,
  or the UIT expires, or goods/quantity don't match. So the risk chain is
  *bad data → rejected or wrong declaration → no/expired UIT on the road → 20k+ lei*.
- **Cars bought in the EU need a UIT per buyer.** A Bucharest company was fined 20,000 lei for
  a car bought in the EU even though a UIT already existed, because it had not filed its own
  declaration.

## Sources

- Fines 2024/2025/Q1 2026, breakdown: https://startupcafe.ro/e-transport-2026-antifrauda-anaf-a-dat-amenzi-de-aproape-2-milioane-eur-in-doar-trei-luni-principalele-abateri-101094
- Same, Q1 2026: https://blog.neofisc.ro/amenzile-ro-e-transport-au-ajuns-la-aproape-10-milioane-lei-in-primul-trimestru-din-2026/
- Same: https://hotnews.ro/e-transport-2026-antifrauda-anaf-a-dat-amenzi-de-aproape-2-milioane-eur-in-doar-trei-luni-principalele-abateri-2268753
- UIT volume March 2025: https://www.cabinetexpert.ro/2025-04-09/anaf-monitorizarea-transporturilor-rutiere-de-bunuri-in-luna-martie-2025-un-numar-de-2-821-673-coduri-uit.html
- 2024 first fines (ANAF release): https://static.anaf.ro/static/3/Anaf/20240705144148_comdgaf%205iulie.pdf
- SmartBill prices: https://www.smartbill.ro/preturi
- Saga e-Transport from Intrari: https://manual.sagasoft.ro/sagac/topic-81-e-transport.html
- Fine levels and graduated confiscation: https://contabilul.manager.ro/a/29442/e-transport-tot-ce-trebuie-sa-stii-despre-confiscarea-graduala-a-bunurilor-nedeclarate.html , https://static.anaf.ro/static/10/Anaf/legislatie/OUG_129_2024.pdf
- 500 kg / 10,000 lei rule: https://static.anaf.ro/static/10/Anaf/AsistentaContribuabili_r/Ghid_RO_e_Transport_2025.pdf
- eFTI from 9 July 2027: https://transport.ec.europa.eu/transport-themes/logistics-and-multimodal-transport/efti-regulation_en
- Oblio e-Transport (free): https://www.oblio.eu/integrari/e-transport
- SmartBill revenue/customers: https://www.forbes.ro/?p=441093 , https://www.romania-insider.com/major-change-smartbill-alexandru-leca-takes-over-ceo-radu-hasan
- UNTRR complaints 2026: https://startupcafe.ro/ro-e-transport-2026-transportatorii-se-plang-de-blocaje-in-aplicatie-si-cer-suspendarea-amenzilor-apel-catre-ministerul-finantelor-103813
- TollRo cost: https://agerpres.ro/2026/10/07/untrr-taxa-de-drum-poate-majora-pretul-transportului-cu-10-25--1600729
- e-Factura 15% fine: https://www.fiscalitatea.ro/sanctiuni-e-factura-in-2025-atentie-la-amenzile-egale-cu-15-din-valoarea-facturii-video-24062
- Cars from the EU need UIT per buyer: https://contabilul.manager.ro/a/30268/codul-uit-pentru-autoturisme-cumparate-din-strainatate-cine-declara-transportul-si-cand-nu-mai-este-necesar.html
- 20,000 lei fine, car from EU: https://startupcafe.ro/un-antreprenor-roman-s-a-trezit-cu-amenda-anaf-de-20-000-lei-dupa-ce-a-cumparat-o-masina-din-ue-pe-firma-ajunge-statul-roman-a-transformat-digitalizarea-intr-o-arma-impotriva-contribuabil-98403
