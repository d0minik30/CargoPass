# Scenariul prezentării: 5 min + 3 min întrebări

Ciornă, 2026-12-06, pentru `pitch-white.pptx` (13 slide-uri + slide-ul 14, Lean Canvas, de rezervă).
Copie în română a `SCRIPT.md`. Doi vorbitori: **A** prezintă problema și partea de business (slide-urile 1-5, 10-13),
**B** prezintă produsul și partea tehnică (slide-urile 6-9). Schimbați o singură dată, la slide-ul 6.
Cam 120 de cuvinte pe minut; timpii de mai jos însumează 5:00. Cifre și surse: `docs/research-numbers.md`.

## Slide cu slide

**1. Titlu · A · 0:15**
> „Orice camion care aduce marfă în România are nevoie de un cod de la ANAF, numit UIT. Noi suntem
> CargoPass: citim factura furnizorului și punem codul pe telefonul șoferului.”

**2. 61 de milioane de lei în amenzi · A · 0:30**
> „Greșelile costă scump. Din 2024 până în martie 2026, ANAF a dat peste 3.300 de sancțiuni și avertismente
> și 61 de milioane de lei amenzi pentru e-Transport. O firmă plătește între 20.000 și 100.000 de lei pe abatere,
> iar la o abatere repetată în 12 luni se confiscă și 15%, apoi 50%, apoi 100% din marfă. S-au confiscat mărfuri
> de peste 183 de milioane de lei.”

**3. Cine are nevoie de UIT · A · 0:25**
> „Are nevoie orice transport de peste 500 de kilograme sau peste 10.000 de lei. Doar în martie 2025, ANAF a emis
> 2,8 milioane de coduri UIT, pentru peste 37.000 de firme. Estimăm că aproximativ 700.000 pe lună sunt pentru
> transport internațional. Asta e piața noastră.”

**4. Partea lentă e tastarea · A · 0:30**
> „Software-ul e ieftin. e-Transport în SmartBill pornește de la circa 94 de euro pe an, iar în Oblio e gratuit.
> Problema e hârtia. O contabilă ne-a arătat un caz real: 4 facturi franceze, 2 coduri UIT, 36 de minute de la
> e-mail până la coduri, totul tastat de mână în SPV, apoi trimis șoferului pe WhatsApp.”

**5. Achizițiile se tastează de mână · A · 0:20**
> „La vânzări, programul de facturare face declarația din factura emisă de el. La achizițiile din străinătate,
> cineva tastează factura străină și CMR-ul. Nimeni nu le citește. Exact asta automatizăm noi.” → *predă lui B*

**6. Cum funcționează · B · 0:35**
> „Cinci pași. Biroul încarcă o poză sau un PDF cu factura și CMR-ul. Un model AI mic, care rulează pe propriul
> nostru laptop, completează câmpurile în câteva secunde. Codul nostru le verifică după schema și regulile
> oficiale ANAF. Un om aprobă, declarația pleacă, iar UIT-ul ajunge pe telefonul șoferului. Modelul nu trimite
> niciodată nimic.”

**7. Doar câmpurile marcate · B · 0:20**
> „Operatorul nu mai tastează nimic. Corectează doar ce e roșu: aici, un număr de înmatriculare cu spații și un
> cod vamal lipsă. Fiecare câmp duce înapoi la pagina din care a fost citit.”

**8. De la aprobare la șofer · B · 0:20**
> „XML-ul trece de schema ANAF, simulatorul nostru ANAF returnează un UIT, iar șoferul îl vede cu un cod QR,
> în română sau engleză, chiar și fără internet.”

**9. 98% citit corect · B · 0:35**
> „Cât de bine citește? 649 din 662 de câmpuri corecte, adică 98%, pe 26 de documente în 11 limbi, dintre care
> cinci facturi reale, pe un laptop obișnuit. Ce nu poate citi rămâne gol și e marcat, iar codul verifică fiecare
> număr. Un model mai mare ajunge la 99,7%; schimbarea e o singură setare.” → *predă înapoi lui A*

**10. Prețuri · A · 0:20**
> „Gratuit până la 30 de coduri UIT pe lună. 5 euro pe lună până la 300. Casele de expediții și firmele de
> contabilitate plătesc 19 euro pe lună pentru fiecare firmă client, pentru că declară pentru mulți clienți.”

**11. Ce urmează · A · 0:25**
> „Pasul următor: depunere reală la ANAF cu certificatul firmei, facturi preluate direct din e-mail, export în
> Saga. Mai târziu, aceeași problemă în Ungaria și Polonia, și platforma europeană eFTI, pe care autoritățile
> trebuie să o accepte din iulie 2027.”

**12. Încheiere · A · 0:15**
> „Factura furnizorului intră. Codul UIT iese pe telefonul șoferului.”

**13. Mulțumim · A · 0:10**
> „Vă mulțumim. Toate sursele noastre sunt pe acest slide. Întrebări?”

**Rămâneți în urmă?** Scurtați slide-ul 8 la o propoziție și săriți estimarea pieței de la slide-ul 3. Nu tăiați niciodată slide-urile 2 sau 9.

## Întrebări: 3 minute

Răspundeți în 2-3 propoziții, apoi opriți-vă. Întrebările de business → A, cele tehnice → B.
Slide-ul 14 (Lean Canvas) e rezerva pentru „care e modelul vostru de business”.

**Business (A)**

**„Cine ar plăti efectiv pentru asta?”**
Întâi casele de expediții și firmele de contabilitate: declară zilnic pentru mulți clienți, deci minutele se
adună. Tot contabilii sunt și calea spre clienți, pentru că o singură firmă aduce multe companii.

**„SmartBill și Oblio au deja e-Transport. De ce voi?”**
Ei declară din facturile pe care le-au emis, deci vânzările. La achizițiile din străinătate, cineva tot tastează
factura străină și CMR-ul. Noi citim hârtia aceea. Am putea chiar să le trimitem datele, de aceea exportul în
Saga e pe lista noastră.

**„Cât timp economisește de fapt?”**
Sincer, încă nu am măsurat. Cazul pe care l-am văzut a durat 36 de minute de mână; demo-ul nostru face totul în
câteva minute, cu tot cu verificare. Să măsurăm asta corect e primul nostru indicator.

**„Cum ați ajuns la aceste prețuri?”**
Sunt o propunere. Am ținut planurile mici la nivelul costului e-Transport din SmartBill sau sub el, iar casele de
expediții plătesc per client, pentru că volumul lor crește cu numărul de clienți. Încă nu am testat cât ar plăti
clienții.

**„Cât de mare e piața?”**
Aproximativ 700.000 de coduri UIT internaționale pe lună, estimarea noastră din cifrele ANAF, și 37.000 de firme
care declară.

**„Care e cel mai mare risc?”**
Ca ANAF să-și schimbe regulile sau schema. De aceea verificările sunt cod simplu, construit pe schema oficială
ANAF: când ANAF schimbă ceva, actualizăm regulile, nu AI-ul.

**Tehnic (B)**

**„Ce se întâmplă dacă AI-ul greșește?”**
El doar completează câmpuri. Codul verifică schema, regulile de business, cifra de control a CUI-ului, pragurile
și sumele. Ce nu știe rămâne gol și roșu, iar un om aprobă înainte să plece ceva.

**„Sunteți conectați la ANAF-ul real?”**
Încă nu: folosim un simulator construit pe schema și regulile ANAF. Depunerea reală cere certificatul digital
calificat al firmei. Acesta e pasul următor.

**„E real 98%, sau e ajustat pe setul vostru de test?”**
Observație corectă: am ajustat promptul și codul pe acele documente. Cinci dintre ele sunt facturi reale. Pasul
următor e un set de test nou, pe care nu l-am văzut.

**„De ce un model local?”**
Facturile rămân pe calculatorul firmei. Fără costuri de API și rulează pe un laptop de birou.

**„Ce faceți cu GDPR și datele?”**
Modelul rulează local, deci documentele nu ajung la un AI din cloud. Fiecare acțiune e în jurnalul de audit.

**„Ce ați construit la hackathon?”**
Tot traseul: aplicația web pentru birou, aplicația Android pentru șofer, backend-ul cu verificările ANAF,
simulatorul ANAF și citirea cu modelul local, cu peste 300 de teste automate.

**Nu știți răspunsul?** „Încă nu am verificat asta, dar iată cum am afla...” Nu inventați cifre.
