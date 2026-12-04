# Romanian transport (non-e-Transport), fleet, agriculture and field-operations workflows as B2B app ideas

Scope: Romania/EU rules in force or applying 2025-2026. RO e-Transport/UIT excluded. Accounting/invoicing excluded.
Research date: 2026-12-04. Note: several primary hosts (eur-lex.europa.eu, capital.ro, primaria PDFs) could not be fetched from this session's network, so some findings rest on search-result snippets. Those are marked.

Shortlist (ranked for a 2-day hackathon with Expo + Fastify/SQLite + local vision LLM):
1. **Pesticide treatment register (registrul de evidență a tratamentelor) -> machine-readable electronic record (EU Impl. Reg. 2023/564).** Strongest fit: a new legal format duty, paper-heavy users, data scattered across labels, invoices and handwritten notes.
2. **Fleet compliance document vault (ITP, RCA, rovinietă, CPC/atestat, medical, tachograph card, ADR, licence copies) by photo capture.** Easy to demo and the fines are real, but consumer reminder apps and fleet/GPS vendors already crowd the space.
3. **Posted-driver (Mobility Package / IMI) declaration prep pack.** Real pain, but the EU IMI portal and specialist vendors already do much of the work. Weak as a standalone idea.
4. APIA GeoFoto / CAP monitoring evidence. **Mostly solved by APIA's own app.** Flag as do not build.
eFTI (Reg. 2020/1056) is not a 2025-2026 obligation for operators. Leave it out.

## Q1. Pesticide treatment register (plant protection product records), the best candidate

### Takeaway
Every professional user of plant protection products (PPP) in the EU must keep treatment records under Art. 67 of Reg. 1107/2009. Romania enforces this with a paper "Registrul de evidență a tratamentelor", and county phytosanitary offices check it. Implementing Reg. (EU) 2023/564 requires these records in a **machine-readable electronic format from 1 Jan 2026**. Records not created electronically must be transferred within 30 days of use. A 2025 amendment lets member states defer the electronic duty for uses before 1 Jan 2027. In effect, Romanian farmers face a "digitise or be non-compliant" transition in 2026-2027. The inputs are messy: product labels and cans, purchase invoices, handwritten field notes and WhatsApp messages from tractor operators. That makes this the clearest "photo/text -> structured JSON -> validated record" fit found.

### Cited Findings
- Reg. (EU) 2023/564 sets the content and format of records kept by professional users under Art. 67 of Reg. 1107/2009. Records must be in a machine-readable electronic format. Records not initially created electronically must be transferred within 30 days of use. The rules apply from 1 Jan 2026 (entry into force 2 Apr 2023). — [EUR-Lex 2023/564 (consolidated)](https://eur-lex.europa.eu/eli/reg_impl/2023/564/2025-11-23); [EUR-Lex 2023/564 OJ](https://eur-lex.europa.eu/eli/reg_impl/2023/564/oj) (search snippets; the page itself could not be fetched here)
- Amending Implementing Reg. (EU) 2025/2203 (31 Oct 2025) lets member states allow records of uses before 1 Jan 2027 not to be transferred into electronic format. In effect, this is an optional one-year deferral. — [EUR-Lex 2025/2203](https://eur-lex.europa.eu/eli/reg_impl/2025/2203/oj/eng); [Norwegian EEA note](https://www.regjeringen.no/no/sub/eos-notatbasen/notatene/2025/okt/plantevernmidler-endring-av-gjennomforingsforordning-eu-2023564-elektronisk-sproytejournal/id3192706/)
- Example of another authority using the deferral: Northern Ireland (DAERA) delayed mandatory electronic records until 1 Jan 2027. — [DAERA grace period](https://www.daera-ni.gov.uk/news/grace-period-transition-mandatory-digital-record-keeping-plant-protection-products)
- France publishes official guidance on its electronic PPP-use register, which shows that member states are actively implementing this. — [agriculture.gouv.fr](https://agriculture.gouv.fr/le-registre-dutilisation-des-produits-phytopharmaceutiques-au-format-electronique)
- At the 27 Apr 2026 AGRIFISH Council, Germany, backed by AT, BE, CZ, FI, IT, LV, LT, LU, PL and PT, raised the administrative burden of these rules and asked for proportionality. The burden is acknowledged, and the rules may still change. — [Council doc ST-8203-2026](https://data.consilium.europa.eu/doc/document/ST-8203-2026-INIT/en/pdf)
- Romanian practice today: "After each treatment, the farmer will fill in the 'Registrul de evidenţă a tratamentelor cu produse de protecţie a plantelor'" on a prescribed model, under HG 1230/2012 (national measures implementing Reg. 1107/2009). The same guide also requires records of annual technical checks of spraying equipment. — [Oficiul Fitosanitar Timiș guide SMR7/SMR8 (2025)](https://www.satchinez.ro/wp-content/uploads/2025/05/Informare-Oficiul-Fitosanitar-Timiș-Ghidul-de-bune-practici-pentru-utilizare-în-siguranță-a-produselor-de-protecție-a-plantelor-SMR7-și-SMR8.pdf)
- Fine for professional users who do not keep the register: **8,000-10,000 lei**, citing HG 1230/2012 art. 3(1) pct. i. This comes from a search snippet of a local phytosanitary office notice. The current consolidated amount is unverified. — [Oficiul Fitosanitar Mureș notice](https://e-comune.ro/primaria-sanpetru-de-campie-ms/download/C5pgQvBbsDE5AemvGy1bhSQlxDCA08HBsMqPb3nK.docx)
- Records must be kept at least 3 years, per ANF warning bulletins citing Reg. 1107/2009. — [ANF bulletins, e.g. Septoria 2026](https://anfdf.ro/wp-content/uploads/2026/04/Septorioza-Septoria-tritici.pdf.pdf)
- The register is also a condition for public support: HG 325/2025 requires beneficiaries to "deţină Registrul de evidenţă a tratamentelor". It also feeds CAP conditionality (SMR7/SMR8). — [HG 325/2025](https://static.anaf.ro/static/10/Anaf/legislatie/HG_325_2025.pdf); [Timiș SMR7/SMR8 guide](https://www.satchinez.ro/wp-content/uploads/2025/05/Informare-Oficiul-Fitosanitar-Timiș-Ghidul-de-bune-practici-pentru-utilizare-în-siguranță-a-produselor-de-protecție-a-plantelor-SMR7-și-SMR8.pdf)
- In April 2026, ANF (Autoritatea Națională Fitosanitară) ran an information campaign on new PPP-use rules with "stricter controls and increased sanctions", headlined as fines up to 35,000 lei. This is a press headline. The act number and amount could not be verified because the page was not fetchable. — [Capital.ro, Apr 2026](https://www.capital.ro/reguli-noi-pentru-fermieri-pot-fi-amendati-cu-35-000-de-lei-decizia-luata-de-anf.html)
- ANF was reorganised by HG 1636/2024, from 41 county offices to 18 zonal plus 2 county offices. ANF lists digitalising phytosanitary certificates as an achievement, but no farmer-facing electronic register was found. — [ANF retrospective 2026](https://anfdf.ro/wp-content/uploads/2026/07/Retrospectiva_ANF_Soldea_FINAL.pdf)
- A neighbouring example: in Moldova, ANSA made farmers keep electronic treatment records on the e-ANSA platform. This is not Romania. — [logos-pres.md](https://logos-pres.md/en/news/farmers-were-obliged-to-keep-electronic-records-of-sanitation-treatments)
- Competitors:
  - xFarm offers a "Digital Farm Logbook", lists Romanian in its app, has a free basic tier and a WhatsApp/voice logging assistant (vendor claims 70% less recording time), and the FAO page says it had over 32k farmers. — [xFarm field notebook](https://xfarm.ag/en/modulo-quaderno-di-campo); [xFarm agent](https://www.xfarm.ag/en/xfarm-agent); [FAO observatory](https://agritechobservatory.review.fao.org/ru/xfarm)
  - Agroptima's field journal records PPP applications and produces inspection reports. It is Spain/EU-focused, and no Romanian localisation was found. — [Agroptima](https://www.agroptima.com/en/digital-field-journal)
  - Agrobase (Farmis), ADAMA and Agrii Codex+ are Romanian-store apps for product and pest information, not compliant registers. — [Agrobase](https://apps.apple.com/ro/app/agrobase/id1314976795?l=ro); [ADAMA RO](https://apps.apple.com/ro/app/adama/id1636292803); [Agrii Codex+](https://apps.apple.com/ro/app/agrii-codex/id1621581730)
- The list of homologated PPP in Romania is published by ANF and can serve as a validation reference list (product name, active substance, authorised crops and doses). — [ANF PPP omologate 16.06.2025](https://anfdf.ro/wp-content/uploads/2025/08/ppp_omologate_16_06_2025_1.pdf)

### Inferences
- **Current workflow (inferred from the guide and register model):**
  1. The farm manager or agronomist decides on a treatment, often prompted by an ANF warning bulletin.
  2. The operator buys the product, which comes with an invoice and a label.
  3. The tractor operator sprays and reports by phone or WhatsApp: field, product, quantity, date.
  4. Someone, often days later, hand-writes the paper register: date, crop and parcel, area, product, dose and quantity, target pest, operator and certificate.
  5. In a check by the ANF zonal office or APIA conditionality, the inspector reads the paper.
  From 2026-27, step 4 must also produce a machine-readable file within 30 days.
- **AI fit:**
  - A local vision LLM reads the product label or can photo (trade name, homologation no., active substance) and the purchase invoice line (product, quantity, lot).
  - A text model parses the operator's message ("am dat 1,2 l/ha Decis pe sola 14 grâu azi").
  - Rule validation then checks:
    - the product exists in the ANF homologated list;
    - the crop is authorised and the dose is within the label limit;
    - the date is not in the future and is within 30 days;
    - the area does not exceed the parcel area;
    - stock reconciliation: purchased minus used.
  - A human confirms, and the app exports the 2023/564-style record (JSON/CSV) and a printable register page.
- **2-minute demo:**
  1. Photo of a pesticide can, which extracts product and active substance.
  2. Paste a WhatsApp voice-note transcript from the operator.
  3. The app proposes a register row and flags "dose 1.5 l/ha exceeds label max 1.0" and "parcel 14 area 12 ha < treated 15 ha".
  4. The user fixes it, and the row is saved.
  5. Export the electronic register plus a 30-day-deadline dashboard showing 2 entries due soon.
- **Gap vs competitors:** existing farm-management systems (FMS) assume manual form entry by the agronomist. The gap is capture from messy evidence (labels, invoices, chat messages) plus Romanian homologation-list validation. Romanian localisation of the major FMSs is thin.
- **Risks:**
  - Romania may use the deferral to 2027, so urgency would be lower in 2026.
  - No official Romanian electronic schema or ANF upload portal is known, so the export format is a guess based on the EU annex fields.
  - The ANF list's PDF format makes ingestion fiddly.
  - Dose and label validation needs care, and liability if a wrong dose is approved.
  - xFarm could add the same features.

### Gaps
- Exact Annex field list of 2023/564: eur-lex was not reachable. Expected fields include user name, product name, authorisation no., quantity/dose, date (and time where relevant), area/crop and location, but this needs verification.
- Whether Romania exercised the 2025/2203 deferral, and which Romanian act (ANF/MADR order) implements 2023/564. Nothing found.
- Current consolidated fine under HG 1230/2012 and the act behind the "35,000 lei" headline.
- Number of Romanian professional PPP users or certified operators. Not found.

## Q2. Fleet compliance document vault (ITP, RCA, rovinietă, driver CPC/atestat, medical, tachograph card, ADR)

### Takeaway
Fines for expired vehicle and driver documents are large, especially for companies and trucks, and documents expire on staggered dates per vehicle and per driver. But expiry reminders are **already a crowded, largely solved space** for consumers, and fleet GPS/TMS vendors cover parts of it. A hackathon angle is plausible only as "snap any document -> auto-extract type, number, plate/driver, expiry -> validate -> calendar". Even then, differentiation is weak.

### Cited Findings
- ITP: driving with an expired ITP suspends the registration automatically and can be sanctioned as two contraventions. One 2025 source gives about 1,822.5-4,050 lei plus 4,050 lei for driving with a suspended registration. Sources disagree on the class and amount. — [Playtech 2025](https://playtech.ro/2025/amenda-de-peste-8-000-de-lei-pentru-itp-expirat-de-ce-se-cumuleaza-amenzile-pentru-soferii-neglijenti/); [Digi24](https://www.digi24.ro/stiri/actualitate/inmatriculare-suspendata-si-amenzi-mai-mari-in-2025-ce-categorii-de-soferi-risca-sanctiuni-majore-daca-sunt-opriti-in-trafic-3119489); [Capital](https://www.capital.ro/itp-2025-obligatoriu-pentru-romanii-care-au-masini-mai-vechi-de-12-ani.html)
- For legal entities and trucks, one source cites class V fines of 4,252.5-20,250 lei. — [Playtech AMP](https://playtech.ro/2025/cat-te-costa-itp-ul-expirat-sanctiunile-in-2025-pentru-soferii-romani-inspectia-tehnica-periodica-mai-importanta-decat-crezi-la-prima-vedere/amp)
- Police can detect missing ITP/RCA automatically without stopping the vehicle (camera system). — [BZI](https://www.bzi.ro/aparatul-politiei-care-te-poate-amenda-fara-oprire-cum-functioneaza-sistemul-care-verifica-itp-si-rca-in-trafic-5499229)
- Rovinietă fines are set in OG 15/2002, annex 2. A draft amendment proposes up to 550 lei for cars. Truck figures were not confirmed. — [Fiscalitatea](https://www.fiscalitatea.ro/amenzi-de-pana-la-550-lei-pentru-soferii-de-autoturisme-care-nu-au-rovinieta-valabila-conform-unui-proiect-de-lege-21767/)
- Existing reminder apps:
  - Evită Amenzi: ITP, RCA, transport licence and rovinietă alerts at 15 days, 2 days and on the day; free. — [App Store](https://apps.apple.com/us/app/id6443938063)
  - DriveDoc: RCA, CASCO, rovinietă, ITP. — [App Store](https://apps.apple.com/ro/app/drivedoc-alerte-%C8%99i-documente/id6479372669)
  - Alerte Mașina. — [App Store](https://apps.apple.com/us/app/alerte-masina/id1357102861)
  - CarEvidence. — [AppAdvice](https://appadvice.com/app/carevidence/6752996451)
- ISCTR enforcement: in July 2025, a weighing-focused action checked over 2,500 goods vehicles, with fines above 3 million lei. — [Agerpres, 16 Jul 2025](https://agerpres.ro/economic-extern/2025/07/16/peste-2-500-de-vehicule-de-marfa-controlate-in-trafic-amenzile-pentru-nereguli-au-depasit-trei-milio--1468924)
- Tachograph: the second-generation smart tachograph (G2v2) became mandatory for international transport from summer 2025. Romanian trucks with older tachographs have been fined abroad, for example in Poland in Dec 2025. — [trans.info](https://trans.info/ro/amenzi-pentru-tahograf-421389); [trans.info Poland case](https://trans.info/ro/camion-romanesc-sanctionat-in-polonia-469585)

### Inferences
- **Workflow today (inferred):** the fleet admin keeps an Excel sheet of plates and drivers with expiry columns. They update it from photos of ITP certificates, RCA policies, rovinietă receipts, the driver's atestat/CPC card and medical certificate, often sent on WhatsApp. Misses lead to fines and grounded vehicles.
- **AI fit:** photo -> classify document type -> extract plate/VIN or driver name, series, issue and expiry date -> rule checks:
  - expiry earlier than the next planned trip;
  - plate matches the fleet register;
  - driver CPC valid for vehicle category;
  - duplicate RCA.
- **Demo:** batch-upload 6 mixed photos, then show a dashboard with "TR-12-ABC: RCA expires in 3 days; driver Ion: medical expired".
- **Gap:** consumer apps need manual date entry for individuals. GPS fleet vendors focus on telematics. Mid-size fleets (10-100 vehicles) using Excel are underserved. That said, this is a reminder app with OCR, not a government-submission workflow, so the "zero friction" story is thin and it is easy to copy.
- **Risk:** the space is well served, so judges may call it unoriginal. Romanian fine figures in the press conflict.

### Gaps
- Official fine tables (OUG 195/2002; OG 27/2011 for transport; OG 15/2002) were not verified from legislatie.just.ro.
- Whether SafeFleet, Ecomotive or other Romanian fleet vendors include document-expiry modules with OCR. No source confirmed SafeFleet has this.
- Driver CPC/atestat fine amounts and ISCTR tachograph infringement statistics were not found.

## Q3. Posted-driver declarations (Mobility Package, Directive 2020/1057, IMI portal)

### Takeaway
Since 2 Feb 2022, EU hauliers performing cabotage or cross-trade must file a posting declaration per driver per host country in the EU IMI road-transport portal before the posting. Each declaration lasts up to 6 months and generates a document or QR code for the driver. Missing declarations and minimum-wage gaps are fined by the host country. The pain is real for Romania's large international haulage sector, but the IMI portal itself plus specialist providers already cover the filing. AI value is limited to pre-filling from driver ID and contract scans and planning which countries need declarations.

### Cited Findings
- IMI is used to enforce road transport rules. Operators submit posting declarations to the host country. The rules come from Directive 2020/1057 and apply from 2 Feb 2022. — [EC IMI posting declarations guide](https://ec.europa.eu/internal_market/imi-net/_docs/library/road-transport/posting-declarations_en.pdf); [EC posting rules legal acts](https://transport.ec.europa.eu/transport-modes/road/mobility-package-i/posting-rules_en)
- A declaration covers up to 6 months, is filed by the company before the posting, and generates a document or QR for the driver. Host-country fines cover missing declarations, underpayment and tachograph breaches. This is a commercial secondary source. — [Eurofiscalis](https://www.eurofiscalis.com/en/posted-drivers/)
- Enforcement guidance for inspectors exists (TRACE II). — [TRACE II guidance](https://transport.ec.europa.eu/system/files/2023-12/TRACE_II_Posting_of_Drivers_Enforcement_Guidance.pdf)
- In Romania, the Labour Inspectorate (ITM) can request posting data from carriers. — [Univ. Transilvania paper](https://webbut.unitbv.ro/index.php/Series_VII/article/download/4593/3521)
- ITM checks of transport companies in Nov 2024 produced sanctions, which shows labour-law enforcement on hauliers is active. — [InfoTVA](https://infotva.manager.ro/articole/infotva/controale-itm-la-transportatori-in-luna-noiembrie-2024-ce-sanctiuni-au-fost-aplicate-23827.html)

### Inferences
- Already well served: the public IMI portal plus consultancies. Input data (driver ID, licence, employment contract, vehicle plates) is fairly structured and reused across declarations, so OCR adds little after the first time. Determining whether an operation counts as posting (cabotage or cross-trade vs bilateral) requires tachograph and route data, which is beyond a 2-day build.
- **Verdict:** low priority. At most a side feature ("driver onboarding: scan ID + licence + CPC -> driver profile reused for IMI and document vault"), which merges with Q2.

### Gaps
- Romanian-specific fines and the number of Romanian hauliers filing were not found. IMI usage statistics were not retrieved.

## Q4. APIA field evidence (GeoFoto / CAP monitoring) and eFTI, both flagged as not to build

### Takeaway
APIA runs area monitoring of all declared parcels by satellite. When satellite data is inconclusive, farmers must send geotagged photos through APIA's own **GeoFoto APIA** app, which works offline and logs in with the farmer ID. APIA's app already solves this, and the photo must come from the official app, so a third-party tool adds little. **eFTI** applies only from 9 Jul 2027, obliges authorities rather than operators, and lets operators keep using paper. It is not a 2025-2026 operator pain.

### Cited Findings
- Monitoring control applies nationally to all parcels in APIA payment claims, and geotagged photos via GeoFoto APIA play a key role. — [Capital.ro](https://www.capital.ro/proprietarii-de-teren-care-sunt-verificati-prin-satelit-se-pierd-banii-de-la-stat-obligatiile-care-trebuie-indeplinite.html); [Botoșăneanul / APIA notice](https://botosaneanul.ro/blog/risca-fermierii-sa-si-piarda-subventiile-prin-actiunea-de-monitoring-anuntul-apia/descarca/ea3cd6df-7346-486e-875d-95bb38139b25618)
- 2026 campaign:
  - Payment claims were due 5 Jun 2026, with no extension.
  - Fallow (pârloagă) and eco-scheme PD-28 applicants had to send GeoFoto photos, the fallow ones by 5 Jun.
  - The 2% non-productive-area documents were due 30 Nov 2026.
  - APIA could request extra photos or documents when satellite data is insufficient.
  — [Newsweek.ro](https://newsweek.ro/economie/apia-alarma-fermieri-termenele-2026-aduc-taieri-subventii); [Capital APIA](https://www.capital.ro/apia.html)
- APIA said it had checked over 88% of farmers for 2026 claims, and about 15,000 farmers faced on-the-spot checks before payment. — [Stiripesurse](https://www.stiripesurse.ro/apia-a-verificat-peste-88-dintre-fermieri-in-privinta-cererilor-pe-2026_3922944); [Alba24](https://alba24.ro/apia-controleaza-15-000-de-fermieri-inainte-de-plata-subventiilor-pe-2026-ce-se-intampla-daca-agricultorii-refuza-verificarile-1148496)
- GeoFoto leaflet 2026: offline capture, farmer ID login, support at geofoto.asistenta@apia.org.ro. The PDF itself could not be fetched; this is from the search snippet. — [Pliant GeoFoto 2026](https://primaria-valea-teilor.ro/uploads/sites/51/2026/09/Pliant-Geofoto-2026_final.pdf)
- eFTI: Reg. 2020/1056 applies in full from 9 Jul 2027. Authorities must accept data from certified eFTI platforms. Operators are not obliged to provide electronic data and may still use paper. Platform certification opens in 2026. — [EC eFTI page](https://transport.ec.europa.eu/transport-themes/logistics-and-multimodal-transport/efti-regulation_en); [Impl. Reg. 2025/2243](https://eur-lex.europa.eu/eli/reg_impl/2025/2243/oj/eng/pdf); [trans.info](https://trans.info/en/paperless-freight-by-2027-how-forwarders-can-get-their-order-data-ready-for-efti-517388)

### Inferences
- APIA's own app covers GeoFoto evidence. The real APIA pain is understanding monitoring notifications and parcel discrepancies, which an advisory or explainer tool could address, but it is not a data re-typing task.
- eFTI and e-CMR are a 2027+ platform play that needs certification. Not a hackathon idea. Paper CMR and proof-of-delivery photo -> claims or invoice matching is an operational, not legal, workflow and borders on invoicing (excluded).

### Gaps
- Not researched due to budget: animal health/ANSVSA registers, nitrate (manure) records, ADR document specifics.
- No source found on APIA's monitoring traffic-light notifications or the follow-up response time.
- The source summarising one search claimed 2023/564 concerns "statistics". That is contradicted by the EUR-Lex title/snippets and the DAERA and Norwegian notes, which all describe professional-user record format under Art. 67. Treat it as a summariser error.
