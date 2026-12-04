# Romanian HR / employment / foreign-worker admin workflows as B2B app ideas (2025-2026)

Method note: search-only research (Dec 2026). Direct page fetches to legislatie.just.ro, kpmg, ey, crowe, startupcafe and manager.ro were blocked by the session network, so most facts come from search-result snippets of law-firm, HR-vendor and press pages. Fine amounts in particular conflict between secondary sources and must be checked against the Monitorul Oficial text before being quoted on stage.

## Q1. REGES-ONLINE (replacement of REVISAL): onboarding a new employee from messy documents

### Takeaway
Since 2025 every Romanian employer must report each new employment contract into REGES-ONLINE (HG 295/2025) no later than the day before work starts. Data still comes from ID photos, diplomas and handwritten forms, and the operator re-types it by hand. Mid/large employers are covered by certified HR software through the REGES API. The gap is the small employer or small accounting/HR office that types into the web portal: they need the data pulled out of the documents, not a new HR suite.

### Cited Findings
- REGES-ONLINE is regulated by HG 295/2025 (27 March 2025). Companies have had to use it since 31 March 2025 — [legislatie.just.ro HG 295/2025](https://legislatie.just.ro/Public/DetaliiDocument/295995); [KPMG](https://kpmg.com/ro/ro/home/publicatii/2025/04/reges-online-sistem-evidenta-angajatilor.html)
- Migration deadline: initially 6 months (30 Sep 2025). OUG 46/2025 extended it to 31 Dec 2025, after which REVISAL stopped working — [Economedia](https://economedia.ro/oficial-termenul-de-trecere-de-la-sistemul-revisal-la-platforma-regis-online-a-fost-prelungit-pana-la-finalul-anului-decizia-in-monitorul-oficial.html); [Digi24](https://www.digi24.ro/stiri/economie/companii/angajatorii-trebuie-sa-treaca-la-reges-online-pana-la-31-decembrie-ce-risca-firmele-care-nu-respecta-termenul-3547235)
- Deadline for a new hire: the contract must be transmitted "cel târziu în ziua anterioară începerii activității". Changes to salary, allowances or bonuses: within 20 working days — [legislatiamuncii.manager.ro guide 2026](https://legislatiamuncii.manager.ro/a/31372/termene-transmitere-reges-online.html); [bbconsulting](https://bbconsulting.ro/reges-online-in-2026-obligatiile-angajatorilor-termenele-de-transmitere-si-amenzile-aplicabile/)
- Required data includes identity data, disability certificate data where relevant, contract date, number and start date, and occupation per the COR classification — [legislatie.just.ro HG 295/2025 (snippet)](https://legislatie.just.ro/Public/DetaliiDocument/295995)
- Fines, **conflicting**:
  - 3,000–5,000 lei per unregistered person and 5,000–8,000 lei for late transmission — [infotva.manager.ro](https://infotva.manager.ro/articole/infotva/firmele-pot-fi-amendate-cu-pana-la-8000-lei-daca-nu-transmit-datele-la-timp-in-reges-online-24038.html)
  - Late new-hire filing falls under Labour Code art. 260(1) e¹: 20,000 lei per person, capped at 200,000 lei. Late modifications 5,000–8,000 lei (art. 9(3)); wrong or incomplete data 3,000–6,000 lei (art. 9(4)) — [pontajangajati.ro](https://pontajangajati.ro/reges-online-termene-amenzi-pontaj/); [bbconsulting](https://bbconsulting.ro/reges-online-in-2026-obligatiile-angajatorilor-termenele-de-transmitere-si-amenzile-aplicabile/)
  - 15,000–20,000 lei for not enrolling, quoted by consultants — [contabilul.manager.ro](https://contabilul.manager.ro/a/29544/ce-aduce-nou-reges-online-autentificare-termen-limita-si-sanctiuni-pentru-angajatori.html); [BZI](https://www.bzi.ro/peste-80-000-de-angajatori-din-iasi-s-au-inscris-in-reges-online-antreprenorii-care-nu-sunt-in-sistem-risca-amenzi-de-pana-la-20-000-de-lei-5440274)
- Legal status: Curtea de Apel Constanța annulled HG 295/2025 at first instance on 2 April 2026. The ruling is not final (appeal at ÎCCJ, first hearing reportedly 4 Feb 2027), and the portal keeps running — [retea-afaceri.ro](https://retea-afaceri.ro/oportunitati-parteneriat/reges-online-in-2026-termene-sanctiuni-si-ce-inseamna-anularea-hg-295-2025-in-prima-instanta/)
- Integration API: employers with interoperable HR software can send contract data through the REGES-ONLINE integration API and configure API keys — [REGES employer guide](https://reges.inspectiamuncii.ro/en/help/application-user-guide-employer); [API module help](https://reges.inspectiamuncii.ro/en/help/application-user-guide-employer/helpbapi-modulehome)
- Existing integrations: Wizrom WizOne HR is certified with REGES Online through the API. Papervee has a direct integration — [revistabiz Wizrom](https://www.revistabiz.ro/wizrom-software-obtine-integrarea-cu-sistemul-reges-online-noul-portal-de-resurse-umane/); [StartupCafe Papervee](https://startupcafe.ro/tranzitia-de-la-revisal-la-reges-online-devine-mult-mai-simplacu-integrarea-dezvoltata-de-papervee-88458)
- ITM states that REGES-ONLINE never corrects data automatically. Users make all corrections themselves, based on supporting documents. This supports a human-review step — [ITM Q&A REGES ONLINE](https://www.inspectiamuncii.ro/documents/66402/85254633/Întrebări+și+răspunsuri+REGES+ONLINE.pdf/690a056b-bcec-49ff-85e5-8d264e7301bc)
- Login is with a qualified electronic signature or the account procedure — [ITM signature guide](https://www.inspectiamuncii.ro/documents/473162/474681/Autentificare+cu+semnatura+digitala+in+Reges+v2.pdf/5dc2ab50-debd-4465-8df5-c1821b8d6820)

### Inferences
- **Already well solved:** sending the data itself (API plus certified HR and payroll suites such as WizOne and Papervee). Do NOT build "another REGES client".
- **Remaining gap:** the capture step. A new hire, often a blue-collar or seasonal worker, sends a WhatsApp photo of their ID, diploma and bank card. The operator types CNP, name, address, ID series and number, studies and COR code. A phone app could photograph the documents, extract JSON with a small vision LLM, and apply rule checks:
  - the CNP checksum matches birth date and sex
  - the ID card has not expired
  - the start date leaves at least one day before the REGES deadline
  - the COR code is suggested from the job title
- The output would be a pre-filled "REGES draft" (CSV/JSON) plus a deadline countdown. No API access is needed for the demo. Exporting to the API is a stretch goal and needs a certification process.
- Users: small and micro employers (HoReCa, construction, agriculture) and outsourced HR/payroll offices doing many small clients. The accounting angle is excluded, but payroll offices also do REGES.

### Gaps
- Exact fine amounts and article numbers could not be verified against the primary HG 295/2025 text (fetch blocked).
- No public data found on time spent per REGES entry or on how many employers still use the manual web portal.
- Public API documentation and the certification process for third parties were not retrieved.

## Q2. Non-EU worker hiring: OUG 32/2026 and the WorkinRomania platform

### Takeaway
This is the strongest pain area. About 150k non-EU workers held work residence permits at end-2025 (+47% year on year), most from Nepal and Sri Lanka. In April 2026 OUG 32/2026 moved all procedures to WorkinRomania.gov.ro and added per-worker obligations with per-worker fines of 5,000–40,000 lei. Recruiting agencies and employers handle stacks of passport scans, visas, permits, contracts and course attendance for dozens or hundreds of workers. Their tools are spreadsheets plus manual portal entry.

### Cited Findings
- Volumes:
  - Over 148,000 foreigners held work residence permits at end-2025 — [Economica.net](https://www.economica.net/?p=912033)
  - Nearly 150,000 (+47% vs 2024): Nepal 52,363, Sri Lanka 26,461 — [Economedia](https://economedia.ro/?p=319144)
  - About 136,000 in August 2025 per a CES report — [Playtech](https://playtech.ro/2025/tara-din-care-vin-cei-mai-multi-muncitori-straini-in-romania-locurile-de-munca-pe-care-le-ocupa/); [Digi24](https://www.digi24.ro/stiri/economie/peste-136-000-de-muncitori-non-ue-lucreaza-legal-in-romania-ce-inseamna-fenomenul-pentru-economie-3520711)
  - Nepal, Sri Lanka and India are the top 3 origin countries — [Romania Insider](https://www.romania-insider.com/report-non-eu-immigrants-romania-nov-2025)
- Quotas:
  - 2025 contingent 100,000 (HG 10/2025) — [CES fundamentation note](https://www.ces.ro/newlib/PDF/proiecte/2025/NF-HG-contingent-straini-2026.pdf)
  - 2026 contingent 90,000 — [Europa Liberă](https://romania.europalibera.org/a/guvernul-a-aprobat-ca-romania-sa-primeasca-90-000-de-lucratori-extracomunitari-in-2026-cu-10-000-mai-putin-fata-de-2025/33636689.html)
  - IMM România asked for 150,000 — [Agerpres](https://agerpres.ro/economic/2025/10/24/imm-romania-sustine-necesitatea-majorarii-contingentului-de-lucratori-straini-pentru-2026-la-150-000--1496888)
- Work-permit flow, per search summaries citing IGI figures (secondary, numbers vary by source):
  - 83,914 work or secondment permits (avize) were issued by 30 Sep 2025
  - Over 230,000 permit applications were filed in 2025 by October
  - 36,925 permits were issued in Q1 2026
  — [Crowe IGI news](https://www.crowe.com/ro/news/igi); [Digi24](https://www.digi24.ro/stiri/economie/90-000-de-noi-lucratori-straini-vor-fi-admisi-anul-viitor-pe-piata-fortei-de-munca-din-romania-domeniile-in-care-vor-activa-acestia-3566807)
- OUG 32/2026 was published in MO no. 335 of 27 Apr 2026. It moves all foreigner-hiring procedures to WorkinRomania.gov.ro, run by the Interior Ministry. Employers must be registered, or authorised where required, before hiring — [StartupCafe](https://startupcafe.ro/guvern-bolojan-restrictioneaza-angajare-muncitori-straini-romania-oug-32-2026-monitorul-oficial-amenzi-firme-romanesti-98635); [BirișGoran](https://birisgoran.ro/legal-tax-alerts/oug-32-2026-privind-accesul-strainilor-pe-piata-muncii-din-ro/); [EY alert 30 Apr 2026](https://www.ey.com/en_ro/technical/tax-alerts/ey-tax-alert-30-april-2026)
- Placement agencies must post a 75,000 EUR financial guarantee covering at most 250 placed workers. Visa types are D/AM1 (highly skilled, special categories, Moldova/Ukraine/Serbia, infrastructure) and D/AM2 (permanent and seasonal workers). Applications already filed in the IGI portal are processed under the old law. Notifications already issued give 180 days to apply for a D visa — [Crowe](https://www.crowe.com/ro/news/se-schimba-cu-totul-cadrul-legal-pentru-angajarea-si-plasarea-lucratorilor-din-afara-ue-in-romania); [EY](https://www.ey.com/en_ro/technical/tax-alerts/ey-tax-alert-30-april-2026)
- New per-worker obligations (from summaries):
  - Contract in Romanian plus the worker's language or an international language they understand. One source cites 6,000 lei per contract written only in Romanian.
  - Romanian language and integration courses for at least 6 months, at least 6 h/week. Breach: 5,000–10,000 lei per worker.
  - 1,000 EUR guarantee per recruited person for certain authorised employers, to be rebuilt within 30 days.
  — [Agerpres](https://agerpres.ro/ots/cursuri-de-romana-pentru-angajati-straini-in-2026-ce-schimba-oug-32-2026-pentru-angajatori--660716); [workasia.ro](https://workasia.ro/legal/oug-32-din-2026-noile-reguli-pentru-angajarea-muncitorilor-non-ue); [ih.ro](https://ih.ro/blog/blog-oug-32-2026-angajare-lucratori-straini-romania/)
- Fines are in arts. 42–43, mostly 5,000–30,000 lei and often per worker:
  - hiring without WorkinRomania registration: 15,000–20,000 lei
  - charging fees to workers: 25,000–40,000 lei
  — [StartupCafe](https://startupcafe.ro/guvern-bolojan-restrictioneaza-angajare-muncitori-straini-romania-oug-32-2026-monitorul-oficial-amenzi-firme-romanesti-98635); [actualitateaprahoveana](https://actualitateaprahoveana.ro/economic/72954-angajarea-muncitorilor-straini-in-romania-restrictionata-de-oug-32-2026-amenzi-de-pana-la-40-000-lei-pentru-firmele-contraveniente)
- Operational friction: in April 2026 the employers' association PIFM said the IGI permit portal had been blocked. A later report says WorkinRomania became operational after 4 months of blockage — [Antena 3](https://www.antena3.ro/economic/companii-din-romania-acuza-ca-sunt-lasate-fara-forta-de-munca-patronat-guvernul-a-inchis-abuziv-portalul-igi-pentru-muncitori-straini-784630); [undelucram.ro](https://www.undelucram.ro/ro/cumlucram/portalul-workinromania-operational-dupa-4-luni-de-blocaj-2425)
- Many agencies and consultancies sell end-to-end hiring for Asian workers (airo-recrutare, workasia, nestlersgroup). This suggests the paperwork is outsourced as a paid service — [airo-recrutare](https://airo-recrutare.ro/stiri/ce-schimba-oug-ul-din-aprilie-2026/); [nestlersgroup](https://nestlersgroup.com/blogs/angajare-cetateni-straini-non-ue-romania-ghid-complet-2026)

### Inferences
- **Best fit for the template.** Each worker generates a passport MRZ, a D visa sticker, a residence permit card, a contract, a medical certificate and course attendance, each with its own expiry or deadline. Agencies manage hundreds of workers at once.
- Vision LLM job: extract passport and visa fields to JSON. Deterministic rules then check:
  - the MRZ checksum
  - passport validity versus permit end date
  - visa type (D/AM1 vs D/AM2) versus job category
  - that the contract is bilingual (detect languages in the contract photo)
  - "course hours this month ≥ 24" from photographed attendance sheets
- Output: a per-worker compliance dashboard ("12 workers' permits expire in 60 days; 3 missing bilingual contract → potential 18,000 lei exposure") plus a prefilled WorkinRomania data sheet.
- I found no dedicated Romanian SaaS for foreign-worker compliance tracking. Mainstream HR or payroll software (WizOne, Charisma, Papervee) does not appear to model visa, permit or OUG 32 obligations, though this is not verified. Gap appears open.
- Risk: the law is new and has changed twice in 12 months. The rules engine must be data-driven and carry a "not legal advice" disclaimer.

### Gaps
- The primary OUG 32/2026 text was not read (fetch blocked). Verify exact fine articles, any contract-conclusion deadline (a 15-working-day rule from the old regime, per Deloitte 2024, was not confirmed under OUG 32) and any duty to notify the end of a contract.
- WorkinRomania has no public API documentation, so direct submission is not feasible in a hackathon.
- No hard data on agency staff time per worker file.

## Q3. Medical fitness certificates (fișa de aptitudine) and SSM training records: expiry tracking

### Takeaway
Every employee needs a medical fitness certificate (fișa de aptitudine) from an occupational-medicine doctor at hiring and periodically (HG 355/2007, Legea 319/2006). A copy must sit in the individual SSM training sheet, and labour inspectors check this. Clinics (e.g. MedLife) digitise issuance, but tracking expiry across employees and clinics is typically manual (Excel or paper). This is a simple, demo-friendly OCR plus reminders use case, but the fines are lower and less certain.

### Cited Findings
- HG 355/2007 governs workers' health surveillance. The fitness certificate is completed only by the occupational-medicine doctor, in two copies (employer and employee) — [HG 355/2007 PDF](https://www.bns.ro/images/documente/legislatie/HG355.pdf); [avocatnet](https://www.avocatnet.ro/articol_8477/Hotarare-nr-355-2007-privind-supravegherea-sanatatii-lucratorilor.html)
- HG 355/2007 itself sets no fine for expired certificates. The duty comes from Legea 319/2006. Cited fines (sources disagree):
  - 1,500–3,000 lei for hiring without a prior medical exam
  - 4,000–8,000 lei under Legea 319/2006 art. 39(4)
  — [avocatnet 60263](https://www.avocatnet.ro/articol_60263); [avocatnet 68935](https://www.avocatnet.ro/articol_68935)
- Legea 319/2006 art. 39(4): 4,000–8,000 lei for breaches including art. 20 (ensuring SSM training) and for missing in-house SSM instructions — [rubinian art. 39](https://www.rubinian.com/legea-319-2006-a-securitatii-si-sanatatii-in-munca-capitolul-9-articolul-39_54_184_945.php); [e-juridic](https://e-juridic.manager.ro/articole/toti-angajatorii-obligati-sa-aiba-instructiuni-proprii-ssm-amenda-ajunge-la-8000-lei-27729.html)
- Training results must be recorded in the individual training sheet, kept from hiring until the contract ends — [rubinian NM HG 1425/2006](https://www.rubinian.com/nm-la-hg-1425-2006-capitolul-5-sectiunea-1)
- ITM inspections flagged training sheets without a copy of the latest fitness certificate kept at the workplace — [ITM communication via search](https://www.inspectiamuncii.ro/documents/547298/82715837/comunicat-examen+medical.doc/eeaa2a89-0633-4c02-b070-c7901ad81a43)
- The employer must pay for the exam; charging the employee is illegal — [alba24](https://alba24.ro/firmele-sunt-obligate-de-lege-sa-plateasca-unele-servicii-medicale-pentru-angajati-care-sunt-regulile-din-legislatia-in-vigoare-446858)
- Existing tools: MedLife "Medicina Muncii Express" issues certificates within 24 h with app access, i.e. clinic-side digitisation only — [MedLife](https://www.medlife.ro/medicina-muncii-express)
- There are digital SSM sheet services (paid content) and academic SSM platforms. No dominant cross-clinic expiry tracker was found — [Antena3 paid content](https://www.antena3.ro/continut-platit/digitalizarea-fisei-ssm-si-su-683675.html); [UNITBV thesis](https://unitbv.ro/documente/cercetare/doctorat-postdoctorat/sustinere-teza/2024/Petru-Iulian_MURE%C8%98AN/REZUMAT-_RO.pdf)
- A 2025 proposal to amend Legea 319 is debated, including digital signatures for training records — [ARSSM response, Senate](https://www.senat.ro/PAGINI/OPINII/2025/10/20/fbae8a33-f2db-4f79-b03e-b62ddddd425d/Raspuns%20ARSSM%20la%20propunerea%20de%20modificarea%20L-319%20depusa%20la%20SENAT.pdf)

### Inferences
- Flow: photograph a paper fișa de aptitudine. Extract worker name, CNP or ID, verdict (apt / apt condiționat / inapt temporar / inapt), restrictions, exam date and next exam date. Link it to the employee's SSM training sheet and schedule reminders 30 days before expiry.
- Strong "zero-friction" demo but weaker pain: it is a reminder app, and SSM consultancies and big clinics partly cover it. Best used as a module of Q2 (foreign workers also need certificates) rather than a standalone idea.
- Health data is GDPR special-category (art. 9). The certificate carries only the fitness verdict, not the diagnosis, which helps, but the data must stay on-device or on a local server. A local LLM is a selling point here.

### Gaps
- The standard validity period of periodic exams (often annual, set by the doctor per risk) was not confirmed from the primary text.
- Updated 2025 fine amounts for Legea 319 art. 39 were not verified.

## Q4. Day labourers (zilieri) electronic register

### Takeaway
Beneficiaries of zilieri (agriculture, construction, events) must record each day labourer in the ITM electronic register through the free "Inspecția Muncii" app before work starts each day (Legea 52/2011, Ordin 1140/2020). The official app already exists and supports CSV import, so the remaining gap is small. The useful piece would be turning ID photos into that CSV on a field day with 30 new labourers.

### Cited Findings
- Legal basis: Legea 52/2011 art. 4^1. Methodology: Ordin MMPS 1.140/2020. Reporting is daily, before the labourers start work — [contabilul.manager.ro](https://contabilul.manager.ro/a/24605/inspectia-muncii-a-infiintat-registrul-electronic-de-evidenta-al-zilierilor-cum-trebuie-folosita-aplicatia.html); [revistabiz](https://www.revistabiz.ro/aplicatiainspectia-muncii-pentru-evidenta-zilierilor-devine-obligatorie-din-25-iulie/)
- The free "Inspecția Muncii" mobile and web app is used, with multiple authorised users per beneficiary. Day labourer data can be imported from CSV — [infotva](https://infotva.manager.ro/articole/infotva/registrul-electronic-de-evidenta-a-zilierilor-disponibil-prin-aplicatia-siquotinspectia-munciisiquot-utilizarea-lui-este-obligatorie-20773.html); [fiscalitatea](https://www.fiscalitatea.ro/precizari-itm-cu-privire-la-accesarea-registrului-electronic-de-evidenta-a-zilierilor-utilizatorii-au-nevoie-de-o-cerere-de-autorizare-20525/)
- A 2025 rule change: zilieri are paid only for the hours after the work is received or handed over — [infotva 2025](https://infotva.manager.ro/articole/infotva/registru-zilieri-in-2025-zilierii-sunt-platiti-doar-pentru-orele-de-dupa-receptia-lucrarii-24341.html)

### Inferences
- **Mostly solved by the state app.** The "photo of ID → CSV for zilieri import" helper is a niche add-on. Not recommended as the main idea.

### Gaps
- Fine amounts for zilieri register breaches were not found in this round.

## Q5. Cross-cutting: ranking, demo scenario, technical approach, risks

### Takeaway
Ranking for a 2-day hackathon:
1. **Foreign-worker document and compliance tracker (OUG 32/2026)**: biggest, newest pain, per-worker fines, no clear incumbent.
2. **REGES new-hire capture**: universal but the API side is already served by HR suites. Position it as a pre-fill helper for small employers and payroll offices.
3. **Medical fitness and SSM expiry tracker**: easy demo, lower pain, best as a module of 1 or 2.
4. **Zilieri**: mostly solved by the ITM app.

### Cited Findings
- Volume and growth of non-EU workers (~150k, +47%) — [Economedia](https://economedia.ro/?p=319144)
- New per-worker obligations and fines of up to 40,000 lei — [StartupCafe](https://startupcafe.ro/guvern-bolojan-restrictioneaza-angajare-muncitori-straini-romania-oug-32-2026-monitorul-oficial-amenzi-firme-romanesti-98635)
- REGES requires human-made corrections based on supporting documents — [ITM Q&A](https://www.inspectiamuncii.ro/documents/66402/85254633/Întrebări+și+răspunsuri+REGES+ONLINE.pdf/690a056b-bcec-49ff-85e5-8d264e7301bc)
- GDPR in Romania is implemented by Legea 190/2018, which also restricts processing of the national ID number (CNP). ANSPDCP has fined employers for inadequate technical and organisational measures — [Legea 190/2018 PDF](https://www.dataprotection.ro/servlet/ViewDocument?id=1520); [DLA Piper](https://www.dlapiperdataprotection.com/index.html?t=law&c=RO)

### Inferences
- **2-minute demo (idea 1):**
  1. An HR operator at a construction firm opens the Android app and taps "New foreign worker".
  2. They photograph the worker's Nepali passport. The local vision LLM returns JSON (name, passport no., nationality, DOB, expiry) and the MRZ checksum is validated. A rule flags that the passport expires before the requested permit end date.
  3. They photograph the D/AM2 visa and the fișa de aptitudine. The dates are extracted and reminders created.
  4. They photograph the signed contract. The app detects that it is Romanian-only and warns: "OUG 32/2026 requires a bilingual contract; potential fine per contract".
  5. A dashboard lists 40 workers with traffic-light status, upcoming expiries and a "language course hours this month" counter.
  6. Export a prefilled sheet for WorkinRomania and REGES.
- **Architecture fit:**
  - Expo camera → Fastify upload → local small VLM with a strict zod JSON schema per document type
  - deterministic validators: CNP checksum, MRZ check digits, date logic, enumerations for visa type and COR
  - SQLite tables: workers, documents and deadlines
  - human-review screen showing the confidence and source crop for each field before saving. This mirrors the AGENTS.md convention of one AI task per document type.
- **Risks:**
  - **Legal volatility:** HG 295/2025 was annulled at first instance and OUG 32/2026 is brand new. Keep rules in config with source citations.
  - **No public API for WorkinRomania.** REGES needs API keys plus certification, so the demo exports files only.
  - **GDPR:** ID, passport and CNP data, plus health-adjacent data on fitness certificates, mean a DPIA, data minimisation (don't keep full ID images after extraction), on-device or local inference, retention limits and role-based access.
  - **Accuracy:** a small VLM may misread diacritics and Nepali or Sinhala names. MRZ, which is Latin-only with check digits, is a reliable anchor.
  - **Liability:** any compliance warning should carry a "not legal advice" disclaimer.

### Gaps
- No user interviews or time-per-file statistics for HR operators or agencies were found.
- Pricing and market size for foreign-worker compliance tooling are unknown.
- The primary legal texts (HG 295/2025, OUG 32/2026, Legea 52/2011 fines) could not be fetched because legislatie.just.ro and several law-firm domains are outside the session's allowed network. Allowing those domains would let the fine amounts be verified.
