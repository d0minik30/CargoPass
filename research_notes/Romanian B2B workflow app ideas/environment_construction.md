# Romanian environmental, waste, packaging and construction compliance workflows as B2B app ideas (2025-2026)

Research method note: web search only. Page fetches were blocked by the session network policy for legislatie.just.ro, rubinian.com, infocons.ro, startupcafe.ro and financiarul.ro, so most findings come from search-result summaries of those pages, not from full-text reads. Fine amounts in particular should be re-checked against the consolidated laws on legislatie.just.ro before being used in a pitch. Date of research: 4 Dec 2026.

## Q1. Waste management records and waste transport forms (evidența gestiunii deșeurilor, formular de încărcare-descărcare, SIATD) — strongest candidate

### Takeaway
Every company that generates waste must keep a monthly record per waste type (HG 856/2002) and report it yearly to the county environmental agency (APM) by 15 March (OUG 92/2021); each hand-over to a collector produces a paper "formular de încărcare-descărcare" (HG 1061/2008) that someone later re-types into an Excel or a reporting app. The input is messy (paper forms in 3 copies, weighing tickets, collector invoices), the deadlines are fixed, and the Garda de Mediu fines run to tens of thousands of lei. That makes it the best fit for photo → JSON extraction. Existing tools (Registrul Deșeurilor) cover the register and report, but no source I found shows them reading data off the paper forms.

### Cited Findings
**Legal basis and workflow**
- HG 856/2002: all economic operators that generate waste must keep a record of how it is managed ("toți agenţii economici care generează deşeuri au obligaţia să ţină o evidenţă a gestiunii"). Annex 1 holds the record template, and Annex 2 is the waste list with 6-digit codes. — [legeaz.net HG 856/2002 Anexa 1](https://legeaz.net/hg-856-2002-evidenta-gestiunii-deseurilor/anexa-nr-1); [Anexa 2](https://legeaz.net/hg-856-2002-evidenta-gestiunii-deseurilor/anexa-nr-2); [FAOLEX summary](https://leap.unep.org/en/countries/ro/national-legislation/government-decision-no-856-regarding-record-waste-management-and)
- Legea 211/2011 art. 49 (now replaced by OUG 92/2021) required the record to be kept under HG 856/2002 and sent yearly to the county APM. — [legeaz.net art. 49](https://legeaz.net/legea-211-2011-regimul-deseurilor/art-49-pastrarea-evidentei)
- OUG 92/2021 (waste regime, approved by Legea 17/2023) is the current framework. The annual waste record must reach the environmental agency by 15 March of the following year, alongside monthly records under HG 856/2002. — [OUG 92/2021 on legislatie.just.ro](https://legislatie.just.ro/Public/DetaliiDocumentAfis/263478); [Capital, 2026](https://www.capital.ro/noi-reguli-la-gunoi-s-a-dat-termen-pana-la-15-martie-se-aplica-amenda-de-pana-la-40-000-de-lei-pentru-depasirea-timpului.html)
- HG 1061/2008 (waste transport within Romania): non-hazardous waste travels with a "formular de încărcare-descărcare deșeuri nepericuloase" drawn up in 3 copies and signed by the sender, the carrier and the consignee. Hazardous waste additionally needs a transport approval form (Annex 1). Consolidated text was updated up to 17 July 2026. — [avocatnet.ro](https://www.avocatnet.ro/articol_13263/Transportul-deseurilor-periculoase-si-nepericuloase-pe-teritoriul-Romaniei.html); [Rubinian HG 1061/2008](https://www.rubinian.com/hg-1061-2008-transportul-deseurilor-periculoase-si-nepericuloase)
- In practice, company waste plans instruct staff to request and keep the confirmation slip or the loading-unloading form at every hand-over. The record is kept under HG 856/2002 and sent annually to the APM. — [Innobyte waste-reduction plan](https://innobyte.ro/wp-content/uploads/sites/5/2018/11/Plan-reducere-deseuri-Innobyte-Solutions.pdf); [Dacia waste plan 2025](https://cdn.group.renault.com/dac/ro/plan-de-gestionare-a-deseurilor/Plan-gestionare-deseuri-Dacia-2025.pdf)
- Construction and demolition: under OUG 92/2021 art. 17(7), holders of construction and demolition permits must keep records of each waste category under HG 856/2002. The same OUG sets a 70% recovery target for non-hazardous C&D waste. — [Primăria Poiana Mărului notice, 2025](https://primariapoianamarului.ro/documente/salubritate/2025-05-25-Informatii-privind-gestionare-deseuri-provenite-constructii-demolari.pdf)
- Records are kept for at least 3 years, and companies report the type and quantity of waste to ANPM. — [fiscalitatea.ro](https://www.fiscalitatea.ro/obligatiile-producatorilor-de-deseuri-24741/)

**SIATD (national waste traceability system)**
- Instructions for using SIATD were approved by MMAP Order 701/2024. — [legislatie.just.ro search result](https://legislatie.just.ro/Public/DetaliiDocument/298709)
- From 1 Jan 2023, OUG 125/2022 extended SIATD use to authorised operators of used tyres, portable batteries and accumulators, and electrical and electronic equipment (EEE). Quantities missing from SIATD do not count towards waste-management targets. — [energynomics.ro](https://energynomics.ro/en/?p=141634); [Senat file 22L595](https://www.senat.ro/Legis/PDF\2022\22L595OG.pdf)
- A June 2026 draft government decision would create SIATD-PF, run by AFM, for recyclable municipal waste that individuals hand to authorised operators. It cites illegal collection and trafficking of recyclables, adds quantity thresholds that trigger extra document checks, and builds on art. 19(4) of OUG 92/2021. Status: draft, adoption not confirmed. — [CES draft note 16.06.2026](https://www.ces.ro/newlib/PDF/proiecte/2026/16_06_2026-NF-MJ-FARA-track-modificata-17.06.pdf)
- A separate 2026 consultation covers a draft decree for the mandatory EU digital waste shipment system (cross-border shipments, the DIWASS platform under the new EU Waste Shipment Regulation). — [stiripesurse.ro](https://www.stiripesurse.ro/environment-ministry-launches-consultation-on-draft-decree-for-mandatory-eu-digital-waste-shipment-system_3908680)
- SIATD is used by waste operators such as collectors and recyclers, not by ordinary waste generators like shops or offices. I found no source saying small generators must enter data in SIATD.

**Pain evidence (fines)**
- Missing the 15 March annual report: fines of 20,000–40,000 lei, per Capital (2026). The article is partly promotional for Registrul Deșeurilor. — [Capital](https://www.capital.ro/noi-reguli-la-gunoi-s-a-dat-termen-pana-la-15-martie-se-aplica-amenda-de-pana-la-40-000-de-lei-pentru-depasirea-timpului.html). An older Manager.ro article cites 15,000–30,000 lei for late annual reporting (headline: "up to 20,000 lei"). The sources conflict. — [infotva.manager.ro](https://infotva.manager.ro/articole/studii-de-caz/firmele-care-nu-isi-indeplinesc-obligatiile-de-raportare-catre-anpm-risca-amenzi-de-pana-la-20000-de-lei-21539.html)
- Older specialist sources give: 3,000–7,500 lei for a missing or incorrect record, and 15,000–30,000 lei for failing to keep a chronological record per waste type. These figures may predate OUG 92/2021. — [fiscalitatea.ro, Garda de Mediu control](https://www.fiscalitatea.ro/control-garda-de-mediu-documente-verificate-si-contraventii-pentru-nerespectarea-legislatiei-in-vigoare-19822/); [e-juridic.manager.ro](https://e-juridic.manager.ro/articole/garda-de-mediu-si-managementul-deseurilor-25394.html)
- Enforcement example: Garda de Mediu Giurgiu applied 12 sanctions worth 82,500 lei in total, based on HG 856/2002. — [colectaredeseuri.ro](https://www.colectaredeseuri.ro/?p=70727)

**Existing tools and the gap**
- Registrul Deșeurilor (registrul-deseurilor.ro) launched in June 2023. It was built by waste-management entrepreneurs together with the NGO Let's Do It, Romania!, and Capital reports more than 1,100 companies using it for monthly records and ANPM reporting. — [financiarul.ro](https://financiarul.ro/actualitate/in-romania-a-fost-lansata-aplicatia-registrul-deseurilor/); [Capital](https://www.capital.ro/noi-reguli-la-gunoi-s-a-dat-termen-pana-la-15-martie-se-aplica-amenda-de-pana-la-40-000-de-lei-pentru-depasirea-timpului.html)
- Green Environment Support offers a waste-management app for Romanian companies. — [ZF IT Generation](https://www.zf.ro/zf-it-generation/zf-it-generation-daniela-dobre-ceo-green-environment-support-care-a-22944483)
- A 2017 academic paper argued that no Romanian software covered all the waste-record needs of companies. The finding is old. — [IDEAS/RePEc](https://ideas.repec.org/a/agr/journl/vxxivy2017i2(611)p291-302.html)

### Inferences
- **Who does the work today:** an office manager, an HSE/environmental officer or an outsourced environmental consultant. They gather the paper forms (the generator keeps one of the 3 copies), the weighing tickets and the collector invoices, then each month type the waste code, quantity (t/kg), date, collector, transport and recovery/disposal operation codes into an Excel version of the HG 856/2002 Annex 1 table. Once a year they aggregate everything for the APM. The re-typing step is exactly what photo → JSON automates.
- **Gap:** Registrul Deșeurilor appears to digitise the register and the report but still expects manual entry. Snapping the form → extracting fields → mapping them to the register is a plausible differentiator. Validate this against the product before pitching; I could not confirm whether it offers OCR.
- **Extraction schema:** `{form_type: nepericulos|periculos, serie_nr, date, sender{name,CUI,address}, carrier{name,CUI,auth_no,vehicle_plate}, consignee{name,CUI,auth_no}, waste[{code:"15 01 01", description, quantity, unit, physical_state, operation:"R3|D1|..."}], signatures_present:{sender,carrier,consignee}}`.
- **Rule validation that is cheap to build:**
  - The waste code must match the 6-digit pattern and appear in the HG 856/2002 / EU List of Waste. Codes ending in `*` are hazardous, which requires the periculos form and the Annex 1 transport approval.
  - Quantity must be > 0 and in a plausible unit.
  - The CUI checksum must be valid.
  - The operation code must be R1–R13 or D1–D15.
  - All 3 signatures must be present.
  - The date must fall in the month being recorded.
  - A running monthly total per waste code then produces the HG 856 Annex 1 row and the annual 15 March summary.
- **Human review:** low-confidence fields are highlighted, and the user confirms each record before it enters the register.
- **2-minute demo:** a restaurant or auto-service manager photographs a crumpled collector form for "15 01 01 hârtie și carton, 120 kg" and a hazardous-oil form "13 02 05*". The app extracts both and flags the second as hazardous needing an approval form, catching a missing consignee signature. It appends both to the December register and shows a "15 March report readiness" dashboard plus an export of the Annex 1 table.
- **Fit with the theme:** this is "zero-friction" paperwork for small businesses (HoReCa, auto service, small manufacturers, construction sites).

### Gaps
- Exact current fine amounts under OUG 92/2021 art. 71 could not be read (legislatie.just.ro was blocked). Sources conflict (15–30k vs 20–40k lei).
- Whether the HG 856/2002 monthly record template was replaced or amended after OUG 92/2021. "HG 1132/2025" from the brief could not be confirmed; the number may be a confusion with HG 1132/2008 on batteries.
- Whether Registrul Deșeurilor or Green Environment Support already offer photo/OCR import. Pricing is also unknown.
- I found no source quantifying how long the monthly or annual record takes.

## Q2. SGR deposit-return reporting for beverage retailers and HoReCa (HG 1074/2021, RetuRO)

### Takeaway
Retailers and HoReCa must send RetuRO a monthly report on SGR packaging and deposits by the 1st of the following month. Small shops doing manual collection count containers and handle pickup documents by hand. The deadline is real, but the data are mostly counts, and RetuRO's own app and portal already cover much of the flow, so the gap is narrower than in Q1.

### Cited Findings
- Under HG 1074/2021 and the service contract with RetuRO, beverage merchants must send the SGR administrator monthly records of SGR packaging and the related deposits. The reports go by email to raportare_comercianti@returosgr.ro, due on the 1st of the month for the previous month. — [RetuRO merchant manual](https://returosgr.ro/sites/default/files/2023-11/Manualul%20SGR%20pentru%20comercianti.pdf)
- Merchants may not sell SGR products bought from producers not registered on the RetuRO platform. Non-SGR stock could be sold only until 30 June 2025. — [startupcafe.ro](https://startupcafe.ro/garantie-sticla-2025-obligatii-comercianti-produse-ambalaje-sgr-htm-30002)
- Consumers may return SGR packaging at any return point, wherever they bought the product. Merchants without reverse vending machines collect manually. — [fanatik.ro](https://www.fanatik.ro/ce-trebuie-sa-faci-daca-aparatul-sgr-la-care-te-ai-dus-sa-reciclezi-ambalajele-e-stricat-comerciantii-sunt-obligati-sa-accepte-asta-21158894)
- RetuRO publishes separate guides for manual collection, automatic collection, and its app for traditional trade and HoReCa (Oct–Nov 2025), plus a portal guide for registering merchants and return points (17 Dec 2025). — [Ghid colectare manuală](https://returosgr.ro/sites/default/files/2025-10/Ghid%20Colectare%20manuala%20SGR.pdf); [Ghid aplicație RetuRO TT & HoReCa](https://returosgr.ro/sites/default/files/2025-11/Ghid%20aplicatie%20RetuRO%20-%20Comercianti%20Colectare%20Manuala%20TT%20si%20HoReCa_0.pdf); [Portal guide](https://returosgr.ro/sites/default/files/2025-12/Ghid%20pentru%20inregistrarea%20editarea%20validarea%20in%20portal%20a%20comerciantilor%20si%20punctelor%20de%20returnare%20SGR_17.12.2025.pdf)
- RetuRO introduced a mobile RVM programme for rural trade (Annex 7, valid 1 Aug 2026 – 31 Jan 2027). — [RetuRO Anexa 7](https://returosgr.ro/sites/default/files/2026-07/Anexa_nr_7_Program_RVM_Mobil_valabila%201.08.2026-31.01.2027.pdf)
- RetuRO retroactively reduced the handling fees paid to merchants for 2025. — [Adevărul](https://adevarul.ro/economie/returo-reduce-retroactiv-tarifele-platite-2428615)
- Scale: about 5 billion lei has flowed through the SGR system since launch. — [economica.net](https://www.economica.net/ce-s-a-intamplat-cu-cele-5-miliarde-de-lei-rulate-in-sistemul-garantie-returnare-de-la-debutul-proiectului-in-romania_947852.html/amp)
- The accounting treatment of deposit refunds is covered by accounting press (out of scope here). — [contabilul.manager.ro](https://contabilul.manager.ro/a/29350/restituirea-contravalorii-ambalajelor-in-sistemul-returo-obligatii-fluxul-operatiilor-si-exemplu-practic.html)

### Inferences
- **Possible niche:** a small shop photographs supplier delivery notes and invoices. The app extracts the SGR lines (product, quantity, SGR deposit of 0.50 lei) and checks each supplier against the RetuRO producer registry, which helps with the "don't buy from unregistered producers" rule. It also reconciles deposits charged against containers returned for the monthly report.
- **Weaknesses:** it overlaps with accounting and invoicing, which the brief excludes. RetuRO already offers an app. The data are low-complexity counts. I rate this lower than Q1.

### Gaps
- No sanction amounts for merchants under HG 1074/2021 found.
- The current reporting channel (email vs. portal/app) may have changed with the 2025 app. Unverified.

## Q3. Packaging reporting to AFM (OUG 196/2005, Legea 249/2015) and EU PPWR 2025/40

### Takeaway
Packaging placed on the Romanian market is declared monthly online to AFM, with the contribution settled annually by 25 January. PPWR (Reg. (EU) 2025/40) has applied since 12 August 2026 and adds an EU declaration of conformity plus a technical file per packaging type, with national penalties due by 12 Feb 2027. Data entry comes from product master data and invoices rather than photos, and EPR organisations (OIREP) plus consultancies already serve it. The PPWR technical-file assembly is a fresher gap.

### Cited Findings
- AFM packaging declarations are filed monthly online through a user account. Contributions under OUG 196/2005 art. 9(1)(d), (w) and (x) are declared and paid annually by 25 January of the next year. "Zero" declarations are required even with no activity. — [infotva.manager.ro](https://infotva.manager.ro/articole/formulare-si-declaratii/situatii-in-care-formularul-declaratie-privind-obligatiile-la-fondul-pentru-mediu-trebuie-sa-fie-depus-pe-zero-21671.html)
- OUG 196/2005 sets a contribution of 2 lei/kg for the difference between the targets and the packaging actually collected or recycled. AFM says this is a contribution, not a sanction. — [financiarul.ro](https://financiarul.ro/actualitate/afm-operatorii-economici-platesc-la-fondul-de-mediu-taxe-sub-forma-de-contributii-nu-sanctiuni-pentru-nerealizarea-obiectivelor/)
- Romanian companies paid more than €10 million to AFM for unmet targets ("costul nereciclării"). — [euronews.ro](https://euronews.ro/articole/costul-nereciclarii-companiile-din-romania-au-platit-peste-10-milioane-de-euro-la)
- 2.56 million tonnes of packaging were placed on the Romanian market in 2025. — [revistabiz.ro](https://www.revistabiz.ro/256-milioane-de-tone-de-ambalaje-introduse-pe-piata-din-romania-in-2025/)
- Deloitte: Romania faces close to €1 billion in EU plastic-own-resource payments for non-recycled plastic. — [Deloitte RO](https://www.deloitte.com/ro/ro/our-thinking/articles/inca-o-nota-de-plata-pentru-romania-aproape-miliard-de-euro-pentru-plasticul-nereciclat.html)
- PPWR applies from 12 Aug 2026 on a phased basis. — [European Commission](https://environment.ec.europa.eu/news/new-eu-rules-packaging-enter-application-2026-08-11_en); [Regulation (EU) 2025/40, EUR-Lex RO](https://eur-lex.europa.eu/eli/reg/2025/40/oj/ron)
- First-phase obligations are the EU declaration of conformity, a technical file for each packaging type, EPR registration, and PFAS limits for food-contact packaging. Harmonised labels follow from 12 Aug 2028. — [startupcafe.ro analysis](https://startupcafe.ro/schimbare-majora-din-2026-pentru-firmele-romanesti-prin-regulamentul-privind-ambalajele-ppwr-fazele-aplicarii-si-impactul-pentru-producatori-importatori-si-comercianti-analiza-102466); [Deloitte RO, risk of product withdrawal](https://www.deloitte.com/ro/ro/our-thinking/articles/producatorii-si-comerciantii-care-nu-se-supun-noilor-reglementari-ue-privind-ambalajele-pot-risca-retragerea-produselor-din-piata.html)
- Member states must lay down penalties by 12 Feb 2027. In the meantime, market surveillance can block non-compliant goods. — [Faegre Drinker](https://www.faegredrinker.com/zh/insights/publications/2026/7/significant-new-obligations-for-manufacturers-placing-packaging-on-the-eu-market)
- Romanian producers shipping to other member states take on EPR obligations in those states. — [Deloitte RO](https://www.deloitte.com/ro/ro/our-thinking/articles/noile-reguli-ue-pentru-ambalaje-producatorii-romani-care-livreaza-in-ue-au-obligatii-in-acele-state-membre.html)
- The employers' confederation CONAF asked for an SME guide and 12 months without direct sanctions. This is a request, not a rule. — [startupcafe.ro](https://startupcafe.ro/noile-reguli-ue-pentru-ambalaje-se-aplica-deja-firmelor-din-romania-conaf-cere-ghid-pentru-imm-uri-si-12-luni-fara-sanctiuni-directe-107104)
- OIREPs (EPR organisations) market compliance services under Legea 249/2015. — [antena3.ro (advertorial)](https://www.antena3.ro/continut-platit/consultanta-pentru-conformarea-cu-legea-249-2015-privind-ambalajele-in-2025-de-ce-sa-apelezi-la-oirep-767987.html)

### Inferences
- **Possible photo use case:** an importer or own-brand SME photographs a product and its packaging (labels, material marks such as "PAP 20" or "PET 1", weights from supplier specs). The app extracts packaging components into a per-SKU material/weight table. That table feeds both the monthly AFM kg-per-material declaration and a PPWR technical-file skeleton. Vision helps with material-code recognition; the rules check recyclability-class fields and PFAS declarations for food-contact items.
- **Caveat:** the monthly declaration is computed from sales volumes × SKU packaging weights, which ERP and accounting tools handle. The vision value lies only in building the SKU packaging master data once. This sits close to accounting, so the risk of overlap with the excluded area is medium.

### Gaps
- AFM declaration fine amounts were not found.
- The Romanian PPWR implementing act and the designated authority are not found or confirmed.

## Q4. EUDR (Reg. (EU) 2023/1115) due diligence for importers of wood, furniture, coffee and cocoa

### Takeaway
EUDR has been postponed again by Reg. (EU) 2025/2650. Large and medium operators apply from 30 Dec 2026 (weeks from now). Micro and small enterprises apply from 30 June 2027, and micro/small primary operators file only a one-off simplified declaration. The workflow means collecting geolocation and supplier documents (often PDFs or photos from overseas suppliers) and filing a DDS in TRACES. Timing is good, but the domain is complex, Romania is low-risk for timber, and many SaaS vendors and certifiers already target it.

### Cited Findings
- Reg. (EU) 2025/2650 postpones application to 30 Dec 2026 for large and medium operators and to 30 June 2027 for micro and small enterprises. — [EC Access2Markets](https://trade.ec.europa.eu/access-to-markets/en/news/delay-until-december-2026-and-other-developments-implementation-eudr-regulation); [SGS](https://ecustoms.sgs.com/2025/11/27/eudr-officially-postponed-new-deadlines-set-for-2026-and-2027/); [EY](https://taxnews.ey.com/news/2026-0237-eu-deforestation-regulation-application-postponed-to-30-december-2026)
- The June 2027 date for small and micro enterprises applies only to products not already covered by the EU Timber Regulation. — [EY](https://globaltaxnews.ey.com/news/2026-0237)
- Micro and small primary operators submit a one-off simplified declaration instead of DDS. The Commission had to run a simplification review by 30 April 2026. — [Baker McKenzie](https://www.bakermckenzie.com/en/insight/publications/alerts/2025/12/european-union-provisional-agreement-on-eudr-one-year-postponement); [Linklaters](https://sustainablefutures.linklaters.com/post/102ly55/eu-changes-to-deforestation-regulation-reach-the-finish-line)
- A DDS is filed in TRACES NT before placing goods on the market. Records are kept for 5 years. TRACES does not perform the due diligence itself. — [SGS practical guide, Jul 2026](https://www.sgs.com/en-ro/news/2026/07/a-practical-guide-to-traces-and-dds-for-eudr-companies)
- Romania is classed as low-risk, which does not remove due diligence. Downstream buyers typically receive only a DDS reference number. — [EFI timber case study, 2026](https://efi.int/sites/default/files/2026-08/eudr_cop_timber_case_studyv2.pdf)
- A Romanian source reports that a Sept 2026 delegated regulation changed the product scope (adding and removing products, with exemptions). Details are unverified. — [financiarul.ro](https://financiarul.ro/companii/ce-trebuie-sa-pregateasca-firmele-pentru-regulile-privind-defrisarile/)
- The Commission's COM(2026) 191 is a further EUDR-related proposal. Content not reviewed. — [cdep.ro](https://www.cdep.ro/afaceri_europene/CE/2026/COM_2026_191_1_EN_ACT_part1_v2.pdf)

### Inferences
- **Photo use case:** an SME importer of coffee or furniture photographs or uploads supplier invoices, certificates of origin and phytosanitary documents. The app extracts HS code, quantity, country, supplier, plot geolocation (if present), harvest date, and upstream DDS reference numbers. It validates the HS code against EUDR Annex I and checks that geolocation is present (polygon required for plots >4 ha). It then produces a DDS draft or checklist for TRACES.
- **Risks:** shifting scope (delegated act, COM 2026/191), possible further postponement, and a crowded competitor field (SGS, many EUDR SaaS products; Romanian timber already has SUMAL traceability for domestic wood). It is also hard to demo credibly in 2 days. Rated medium-low.

### Gaps
- No Romania-specific counts of affected SMEs.
- Status of COM(2026) 191 and the Sept 2026 scope change is unverified.
- How SUMAL interacts with EUDR was not researched.

## Q5. Construction site documentation (Legea 10/1995, cartea tehnică, ISC) and ISCIR equipment checks

### Takeaway
Legea 10/1995 requires a "cartea tehnică a construcției" (the technical dossier) assembled by the investor, including material quality documents, and ISC inspects against it. C&D waste records under OUG 92/2021 art. 17(7) are the most concrete link to Q1. I found no current fine amounts, 2025-2026 rule changes or digitisation-gap evidence for construction logs, declarations of performance or ISCIR, so these are weak candidates on current evidence.

### Cited Findings
- The cartea tehnică gathers all documents from a construction's execution. Its basis is Legea 10/1995 and the 2017 reception regulation. The investor assembles it and the owner keeps it up to date, including an event log. — [storia.ro](https://www.storia.ro/blog/ghid-imobiliar/cartea-tehnica-a-constructiei-ce-este-ce-rol-are); [Legea 10/1995 PDF](https://oar.archi/wp-content/uploads/2024/06/Legea-10_1995-privind-calitatea-in-constructii.pdf)
- Fine limits under Legea 10/1995 art. 33 were updated by HG 498/2001. Current amounts were not found. — [legeaz.net Legea 10/1995 republicată](https://legeaz.net/monitorul-oficial-765-2016/legea-10-1995-calitate-constructii)
- The construction reception regulation (HG on recepția construcțiilor) is published. — [agendaconstructiilor.ro](https://www.agendaconstructiilor.ro/files/files/HG-regulament-receptie-constructii.pdf)
- Permit holders must keep C&D waste records (OUG 92/2021 art. 17(7)), with a 70% recovery target. — [Primăria Poiana Mărului](https://primariapoianamarului.ro/documente/salubritate/2025-05-25-Informatii-privind-gestionare-deseuri-provenite-constructii-demolari.pdf)
- ISCIR: holders of regulated equipment (boilers, lifts, pressure vessels, cranes) must appoint an ISCIR-authorised RSVTI. New technical prescriptions were issued in 2025-2026 (e.g., PT CR 4-2025; Order 1171/2026 on PT CR 5-2025). — [Rubinian Ordinul 1171/2026](https://www.rubinian.com/ordinul-1171-2026-prescriptia-tehnica-pt-cr-5-2025-atestare-formatori-iscir); [tender spec (older)](https://ps2.ro/attachments/article/631/Caiet%20de%20sarcini.doc)

### Inferences
- **Best construction angle:** a site manager photographs delivery notes, declarations of performance (DoP, under CPR 305/2011, from my own knowledge, not sourced here) and waste transport forms. The app files them into a cartea tehnică index and the C&D waste register. This can be pitched as the "construction mode" of the Q1 app rather than a separate idea.
- ISCIR is mostly an expiry-date tracker (next verification date per equipment). Photo → JSON of the equipment plate or verification certificate is easy, but the problem is mostly solved by calendars and RSVTI firms.

### Gaps
- No current fine amounts for Legea 10/1995, ISC or ISCIR were found.
- No evidence of 2025-2026 digitisation obligations, such as an electronic site log.
- Declarations of performance were not researched due to the tool-call budget.

## Q6. Ranking and recommendation for a 2-day hackathon

### Takeaway
Rank: (1) waste record and transport form scanner (HG 856/2002 + HG 1061/2008 + OUG 92/2021) with an optional construction-site mode; (2) PPWR packaging SKU and technical-file builder; (3) SGR merchant monthly reconciliation; (4) EUDR document pack. Option 1 has messy paper input, a clear fixed schema, an official code list for rule validation, a hard deadline (15 March), sizeable fines (thousands to tens of thousands of lei), and a large small-business audience. It also fits the template (Expo camera → Fastify → local vision LLM → zod schema → SQLite register).

### Cited Findings
- Deadline 15 March, fines 20–40k lei (contested). — [Capital](https://www.capital.ro/noi-reguli-la-gunoi-s-a-dat-termen-pana-la-15-martie-se-aplica-amenda-de-pana-la-40-000-de-lei-pentru-depasirea-timpului.html)
- Fines of 3,000–30,000 lei for record-keeping failures (older source). — [fiscalitatea.ro](https://www.fiscalitatea.ro/control-garda-de-mediu-documente-verificate-si-contraventii-pentru-nerespectarea-legislatiei-in-vigoare-19822/)
- The loading-unloading form is in 3 copies and needs 3 signatures. — [avocatnet.ro](https://www.avocatnet.ro/articol_13263/Transportul-deseurilor-periculoase-si-nepericuloase-pe-teritoriul-Romaniei.html)
- An incumbent register app exists with more than 1,100 companies. — [Capital](https://www.capital.ro/noi-reguli-la-gunoi-s-a-dat-termen-pana-la-15-martie-se-aplica-amenda-de-pana-la-40-000-de-lei-pentru-depasirea-timpului.html)

### Inferences
- **Risks for option 1:**
  - Registrul Deșeurilor is an incumbent, so position the product as "capture" that can export to it or to Excel.
  - Handwritten forms will challenge a small vision LLM, so human review is mandatory.
  - The app must not claim to file to authorities. It prepares records only, and SIATD or APM submission stays manual.
  - Waste codes must come from a bundled code list, not be generated by the LLM. Validate every code against the list.
  - Hazardous-waste rules are stricter (Annex 1 approval) and need a rules table.
- **Demo data:** fabricate 3–4 realistic sample forms (paper/cardboard, plastic packaging 15 01 02, used oil 13 02 05*, C&D mixed 17 09 04). No real company data.

### Gaps
- No user interviews or time-cost data. The pitch would benefit from asking one local HSE consultant how many hours the monthly record takes.
- Fine amounts need verification in OUG 92/2021 art. 71 (site blocked in this session).
