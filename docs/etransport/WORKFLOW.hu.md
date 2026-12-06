# Az e-Transport munkafolyamat, egy valós eseten keresztül

Csapatnak szóló magyarázó. A cél az, hogy mindannyian **ugyanúgy lássuk az egészet**, nem
a részletek. A szabályok pontos leírása a `docs/PROJECT.md` 4. fejezetében van, az AI-oknak
szóló angol változat a `docs/etransport/WORKFLOW.md`.

A történet Robi anyagán alapul (2026. november 25-i valós ügy: 2 számla-PDF, 2 ANAF-értesítő,
egy e-mail, egy képernyőkép az ANAF-űrlapról és egy Excel-sablon). Az embereket és a cégeket
szerepük szerint nevezem meg; a nevek az eredeti zipben vannak, a dokumentációba nem tesszük be őket.
**Kivétel (csapatdöntés, 2026-12-05):** a négy számla (számlánként külön fájlban) és az UIT-kérő
e-mail a `backend/eval/extract/real/` mappában van pontossági tesztnek, a demóig. A repó nyilvános:
ha később töröljük, a git-történetben akkor is megmaradnak.

---

## 1. Egy mondatban

Ha egy kamion árut hoz Romániába (vagy visz ki, vagy bizonyos kockázatos árut visz az
országon belül), akkor **indulás előtt** be kell jelenteni az ANAF-nak. Az ANAF erre ad egy
**UIT kódot**, és a kamion csak ezzel a kóddal mehet. Ha nincs kód, vagy rossz az adat:
legalább 20 000 lej bírság.

## 2. Kik vesznek részt benne (Robi esete)

| Szerep | Ki ez a valós esetben | Mit csinál |
|---|---|---|
| **Eladó (külföldi)** | egy francia karácsonyi díszvilágítás-gyártó (Apt, Franciaország) | kiállítja a számlát, felrakja az árut |
| **Vevő = bejelentő** | a gyártó román leányvállalata (Kolozs megye) | ő az áru román tulajdonosa, **neki kell bejelentenie** |
| **Végső címzettek** | egy villanyszerelő cég Craiovában és a târgoviștei polgármesteri hivatal | ide megy ténylegesen az áru |
| **Fuvarozó** | egy kolozsvári fuvarcég (CJ-s rendszámok) | viszi a kamiont, megkapja az UIT-ot |
| **Könyvelő (meghatalmazott)** | külső könyvelő, „Declarant transporturi” szereppel az ANAF-nál | ő tölti ki az űrlapot a vevő helyett |
| **ANAF** | román adóhatóság, RO e-Transport rendszer | elfogadja a bejelentést, kiadja az UIT-ot |

Fontos felismerés: **nem a fuvarozó jelent be, hanem az áru tulajdonosa** (itt a román vevő),
és ő is gyakran továbbadja a munkát egy könyvelőnek. A fuvarozó csak megkapja a kódot.

## 3. Az egész út, lépésről lépésre

```
 Franciaország                                                    Románia
 ─────────────                                                    ───────
 1. Rendelés ──▶ 2. Számla (PDF, francia/angol)
                        │
                        ▼
 3. Fuvar megszervezése: melyik cég, melyik kamion, melyik határ, melyik nap
                        │
                        ▼
 4. E-mail a könyvelőnek: „Szia, szükségem lenne egy UIT kódra”
    + fuvarozó neve, adószáma, rendszámok, belépési határ (Borș 2), dátum
                        │
                        ▼
 5. Könyvelő: PDF-ek kiolvasása ──▶ Excel ──▶ átváltás lejre ──▶ összesítés
                        │
                        ▼
 6. ANAF webes űrlap kézi kitöltése (címzettenként egy bejelentés)
                        │
                        ▼
 7. ANAF kiadja az UIT-ot (pl. 6A1C-2J4C-9707-6297, 15 napig érvényes)
                        │
                        ▼
 8. UIT vissza e-mailben ──▶ fuvarozó ──▶ sofőr
                        │
                        ▼
 9. Kamion belép Borș 2-nél ──▶ lerakodás Craiovában, aztán Târgoviștén
                        │
                        ▼
10. Átvétel megerősítése (ha nem jön válasz, az ANAF elfogadottnak veszi)
```

### Mi történik az 5. lépésben (itt van a valódi munka)

Ez a legnehezebb rész, és ezt automatizálja az appunk. Robi esetében a könyvelő ezt csinálta:

1. **Kiolvassa a számlákat.** Minden számlából: szám, dátum, tételek (cikkszám, megnevezés,
   darab, egységár), összeg euróban, össztömeg („Poids total”), szállítási cím.
2. **Kikeresi a vámtarifaszámot (NC kód).** A francia számlán ez nincs a tételnél; egy betű
   van mellette (pl. „A”), és a lap alján egy jelmagyarázat mondja meg, hogy az „A” jelentése
   `94 05 42 39 90`. Az ANAF-nak ebből csak az első 8 számjegy kell: `9405.42.39`.
3. **Átváltja lejre.** Az ANAF lejben kéri az értéket ÁFA nélkül. A könyvelő megnézi a BNR
   (román nemzeti bank) euró-árfolyamát (itt 5,3428), és átszámol. A képernyőképen látszik,
   hogy a BNR oldala nyitva van az ANAF mellett.
4. **Szétosztja a tömeget.** A számla csak egy össztömeget ad, tételenként nem. A könyvelő
   érték szerint arányosan osztja szét. A nettó tömeg nem ismert, ezért nettó = bruttó.
5. **Csoportosít.** Az ANAF-nak nem kell minden számlatétel. **Ugyanazzal az NC kóddal
   rendelkező tételek egy sorba kerülnek** (darab, tömeg, érték összeadva). Robinál 12
   számlatételből címzettenként 1 ANAF-sor lett.
6. **Címzettenként szétválaszt.** Egy kamion, de két lerakodási hely, ezért **két külön
   bejelentés és két UIT** kell (az ANAF-űrlapon csak egy végcél lehet).
7. **Ellenőriz.** Robi Excelje sok ellenőrzősort tartalmaz: a tételek összege = a számla
   összege, a szétosztott tömeg = az össztömeg, a bejelentések összege = minden tétel. Minden
   ellenőrzés 0 kell legyen.

Robi ehhez már egy saját AI-segédet (Claude-skillt) is használ, ami a PDF-ekből megcsinálja
az Excelt. **Az utolsó lépés viszont kézi maradt:** az adatokat át kell másolni az ANAF
webes űrlapjába, mezőről mezőre.

### A 6. lépés: az ANAF-űrlap

Az űrlapnak (app.anaf.ro/RO-eTransport) négy fő része van:

| Rész | Mi kerül bele (Robi esetében) |
|---|---|
| **Általános adatok** | Művelet: AIC (EU-n belüli beszerzés). Partner: a francia cég, francia ÁFA-számmal. Fuvarozó: román cég + adószám. Rendszám: vontató + pótkocsi. Dátum. |
| **Indulás / érkezés helye** | Indulás: határpont, „PTF Borș 2 - A3” (pontosan az ANAF listájából). Érkezés: a címzett címe. |
| **Áruk** | Soronként: cél („Comercializare” = kereskedelem), NC kód, megnevezés, darab, mértékegység, nettó és bruttó tömeg, érték lejben ÁFA nélkül. |
| **Szállítási dokumentumok** | A számlák száma és dátuma (vagy CMR). |

Utána: „Salvare finală și generare UIT” (végleges mentés és UIT-generálás).

## 4. A valós eset számokban

| | Craiova | Târgoviște | Összesen |
|---|---|---|---|
| Számlák | 2 | 2 | 4 |
| Számlatételek | 8 | 4 | 12 |
| Darab | 48 | 5 | 53 |
| Bruttó tömeg | 676 kg | 180 kg | 856 kg |
| Érték | 8 492,77 EUR | 6 391,62 EUR | 14 884,39 EUR |
| Érték lejben (5,3428) | 45 375,16 | 34 149,14 | 79 524,30 |
| ANAF-sorok | 1 | 1 | 2 |
| UIT | 6A1C-2J4C-9707-6297 | 2V2T-2V4K-9707-6252 | 2 kód |

**Idő:** az UIT-kérő e-mail 18:00-kor jött, az első bejelentés 18:36-kor, a második 18:39-kor
ment be. Kb. **35-40 perc két UIT-ra**, pedig a könyvelőnek már van AI-segédje is. Ez **egyetlen
eset**, nem átlag; a pitchben így mondjuk.

**Érvényesség:** szállítás 25.11., lejár 10.12. = 15 nap (EU-n belüli beszerzésnél ennyi).

## 5. Hol lehet hibázni (a valós esetben ezeket mind meg kellett nézni)

| Csapda | Mi volt Robinál |
|---|---|
| Rossz adószám a számlán | A számlán `RO<CUI>XX` áll (két betű a végén), a valódi CUI csak a számjegyek. |
| Két különböző cím ugyanarra a helyre | Ugyanaz a craiovai utca két irányítószámmal (1100 és 200111). |
| A számla szerinti cél ≠ a tényleges cél | A számlán „Apt → Suatu” fuvar szerepel, de az áru Craiovába és Târgoviștére megy. |
| Furcsa rendelésszám | „55-2025” rendelés 2026-os dátummal. |
| Határpont pontos neve | Az e-mailben „BORS 2” áll, az ANAF-listában „PTF Borș 2 - A3”. |
| Árfolyam | Melyik nap BNR-árfolyama kell? (lásd nyitott kérdések) |
| Tömeg | Csak össztömeg van, tételenkénti tömeg nincs; a nettó ismeretlen. |
| Egy kamion, több cél | Könnyű elfelejteni, hogy ez két bejelentés. |
| Dátum | Az e-mail 27.11-i UIT-ot kér, a bejelentésben 25.11. szerepel. |

Egyetlen hiba = legalább 20 000 lej bírság, és a bejelentést indulás után már nem lehet
mindenben javítani. Ezért ilyen óvatos a könyvelő.

## 6. Hova illeszkedik az appunk

| Lépés | Ma | Az appunkkal |
|---|---|---|
| 4. UIT-kérés | e-mail a könyvelőnek | a dokumentum fotója / PDF bekerül az appba |
| 5. Kiolvasás, NC, árfolyam, összesítés | kézzel vagy Excel + AI-segéd | az app kiolvassa, átváltja, összevonja, ellenőrzi; **csak a kétes mezőket kell megnézni** |
| 5. Csapdák | a könyvelő tapasztalata | az app jelzi őket (rossz CUI, két irányítószám, eltérő cél) |
| 6. Űrlap kitöltése | mezőről mezőre átmásolás | az app XML-t generál és elküldi (a demóban szimulátorral) |
| 7-8. UIT a sofőrnek | e-mail → fuvarozó → WhatsApp | az UIT és a QR-kód rögtön a sofőr telefonján van, visszaszámlálóval |
| 10. Lejárat | fejben vagy naptárban | a 15 napos határidő látszik az appban |

**Az üzenet a zsűrinek:** Robi esetében az adatok már megvannak, de **valakinek ki kell
olvasnia, át kell váltania, össze kell vonnia, és kézzel be kell gépelnie** egy állami
űrlapba. Mi ezt a munkát vesszük át.

## 6b. Mit csinál ma az app (1. fázis: egy számla = egy szállítmány)

Döntés 2026-12-05 (Dominik): először az **egy számla → egy szállítmány → egy bejelentés → egy UIT**
út működjön végig, utána jön a többi. Kód: `5d88e80`, és a kiolvasó befejezése (2026-12-05).

- **Bemenet:** **egy** számla fotói **vagy PDF-je** (több oldal is lehet), plusz CMR / aviz. A PDF-ből
  a **szövegét** olvassuk (pontos, nincs fotó); a szkennelt PDF-nek nincs szövege → figyelmeztetés:
  „tölts fel róla fotót". Ha egy fotón **másik számlaszám** van, azt nem használjuk, és
  figyelmeztetünk: „indíts neki külön szállítmányt".
- **A vevő fuvar e-mailje:** a kezelő bemásolja; a modell kiolvassa a fuvarozót, a CUI-t, a vontató
  és a **pótkocsi** rendszámát, a rakodás dátumát és a határátkelőt. Sorrend: **CMR > e-mail >
  számla** (a sofőr vagy a kezelő által megadott rendszám az e-mailnél és a számlánál erősebb).
  Ha az e-mail és a CMR rendszáma vagy dátuma eltér → figyelmeztetés.
- **Határátkelő szövegből:** a kód keresi ki az ANAF-listából: `Borș 2 (A3)` → 38. Ha a név egy
  másik elejére is illik (`Borș` = 2 vagy 38, `Nădlac` = 4 vagy 37) vagy két átkelőt nevez meg →
  figyelmeztetés, a kezelő választ. A kezelő által választottat megtartjuk.
- **Pótkocsi:** `nrRemorca1` az XML-ben, ugyanaz a formátum-ellenőrzés, mint a vontatónál.
- **Árunév:** a modell soronként **általános román nevet** ír, a kód nagybetűsre teszi ékezetek
  nélkül („ellenőrizd" megjegyzéssel); ha nincs, a számla saját szövege marad.
- **Nem áru sorok** (szállítás / PORT, fizetési feltételek, bankadatok, ÁSZF oldal): a modell kihagyja.
- **NC kód jelmagyarázatból:** a modell kimásolja a sor kulcsát (`A`) és a lábléc jelmagyarázatát,
  a **kód** keresi ki. Ismeretlen kulcs → üres mező + figyelmeztetés, soha nem találgatunk.
- **Számok:** `1 104,32` → 1104.32.
- **Súly:** ha soronként meg van adva, azt használjuk; ha csak összsúly van (számla, vagy a CMR
  11. rovata) és **egy sor** marad, az kapja; több sornál a maradékot **a nettó súlyok arányában**
  osztjuk szét, centre pontosan, figyelmeztetéssel (ellenőrizd a CMR-rel; csapatszabály, 2026-12-06).
  Ha egy sornak nincs nettó súlya, a kezelő írja be a bruttókat. Nincs nettó súly
  → **nettó = bruttó, figyelmeztetéssel**.
- **Teljesség:** a sorok összege vs a számla végösszege (ugyanazon BNR árfolyammal) → figyelmeztetés.
- **Összevonás:** azonos NC kód + mértékegység + pénznem → egy sor; a 10 jegyű kódot 8-ra vágjuk.
- **Még nincs:** több számla egy szállítmányban, szétbontás lerakodási címenként, szkennelt PDF
  szövegfelismerése (OCR), második pótkocsi.
- **Mennyire jól olvas?** `cd backend && npm run ai:accuracy`: a beállított modell a
  `backend/eval/extract/` mintáin fut (demo számla és CMR fotó, kitalált francia PDF számla,
  kitalált fuvar e-mail), és mezőnként kiírja: **jó / üres / rossz**.

## 7. Szótár

| Szó | Jelentés |
|---|---|
| **UIT** | az ANAF által adott fuvarazonosító kód; a sofőrnél kell legyen |
| **AIC** | Achiziție intracomunitară: EU-n belüli beszerzés (EU-ból Romániába) |
| **PTF** | punct de trecere a frontierei: határátkelő, pl. Borș 2 (Nagyvárad mellett) |
| **NC kód** | vámtarifaszám (Kombinált Nómenklatúra); az ANAF 8 számjegyet kér |
| **CUI** | román cégadószám |
| **BNR** | Román Nemzeti Bank; innen jön az euró-lej árfolyam |
| **SPV** | az ANAF online fiókja, itt érhető el az e-Transport űrlap |
| **CMR** | nemzetközi fuvarlevél |
| **Declarant / împuternicit** | a bejelentő, vagy aki a nevében, meghatalmazással bejelent (pl. könyvelő) |

## 8. Nyitott kérdések Robinak

1. **Árfolyam:** a BNR-árfolyamot melyik napra kell venni: a számla napjára, az előző napra
   vagy a szállítás napjára? Az Excelben „általában az előző nap” szerepel, a mi demónk a
   számla napjával számol.
2. **Mértékegység:** az Excel „Bucăți (H87)”-et ír, az ANAF-értesítőn viszont „Bucăți (XPP)”
   áll. Melyiket választotta az űrlapon, és miért?
3. **Dátum:** az e-mail 27.11-i UIT-ot kért, a bejelentés 25.11-re szól. Miért?
4. **Gyakoriság:** hány ilyen UIT-ot csinál a könyvelő egy héten, és mennyi ideig tart egy?
5. **Fizetési hajlandóság:** fizetne-e érte, és mennyit?
