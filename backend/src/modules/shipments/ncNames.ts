/**
 * modules/shipments/ncNames.ts
 *
 * What: the Romanian goods name ANAF wants (denumireMarfa), made without the model:
 *         the generic name of the row's NC code (Nomenclatura Combinata, longest prefix wins:
 *         8, then 6, then 4 digits) + the sizes and standards printed on the invoice line
 *         ("6205-2RS", "25X52X15", "DIN 933", "1,0 MM"), those shared by every line of the row.
 *       "Rillenkugellager 6205-2RS, 25x52x15" + 84821010 → "RULMENTI CU BILE 6205-2RS 25X52X15".
 *       An NC code not in the table gives null: the caller keeps the invoice's text and warns.
 * Why:  the small local model writes wrong Romanian ("Rulote de roluri" for ball bearings); a
 *       name tied to the declared NC code is right by construction and matches codTarifar.
 *       Capitals without diacritics, as accountants write it (WORKFLOW.md stage 4.6).
 */

// shortcut: a hand-picked list of common headings, not the whole nomenclature; a code missing here
// keeps the invoice's text and the operator writes the name (a warning on Review).
const NAMES: Record<string, string> = {
  "0201": "CARNE DE BOVINE", "0203": "CARNE DE PORCINE", "0207": "CARNE DE PASARE",
  "0401": "LAPTE SI SMANTANA", "0406": "BRANZETURI", "0702": "TOMATE", "0803": "BANANE",
  "0805": "CITRICE", "0808": "MERE, PERE SI GUTUI", "1001": "GRAU", "1005": "PORUMB",
  "1101": "FAINA DE GRAU", "1701": "ZAHAR", "1905": "PRODUSE DE PANIFICATIE SI PATISERIE",
  "2106": "PREPARATE ALIMENTARE", "2201": "APA MINERALA", "2202": "BAUTURI NEALCOOLICE",
  "2203": "BERE", "2204": "VIN", "2208": "BAUTURI SPIRTOASE", "2309": "HRANA PENTRU ANIMALE",
  "2520": "IPSOS", "2523": "CIMENT", "2710": "ULEIURI DIN PETROL", "3004": "MEDICAMENTE",
  "3208": "VOPSELE SI LACURI", "3209": "VOPSELE SI LACURI",
  "3214": "CHITURI SI PREPARATE PENTRU ACOPERIREA SUPRAFETELOR", "3304": "PRODUSE COSMETICE",
  "3305": "PREPARATE PENTRU INGRIJIREA PARULUI", "3401": "SAPUNURI", "3402": "DETERGENTI",
  "3403": "LUBRIFIANTI", "3506": "ADEZIVI", "3808": "INSECTICIDE, FUNGICIDE SI ERBICIDE",
  "3824": "PRODUSE CHIMICE", "382450": "MORTARE SI BETOANE NEREFRACTARE",
  "3917": "TUBURI SI TEVI DIN MATERIALE PLASTICE", "3920": "FOLII DIN MATERIALE PLASTICE",
  "392010": "FOLIE DIN POLIETILENA", "3921": "PLACI SI FOLII DIN MATERIALE PLASTICE",
  "392111": "PLACI DIN POLISTIREN EXPANDAT", "3923": "AMBALAJE DIN MATERIALE PLASTICE",
  "3924": "ARTICOLE DE MENAJ DIN MATERIALE PLASTICE", "3925": "ARTICOLE DIN MATERIALE PLASTICE PENTRU CONSTRUCTII",
  "3926": "ARTICOLE DIN MATERIALE PLASTICE", "4011": "ANVELOPE NOI DIN CAUCIUC",
  "4016": "ARTICOLE DIN CAUCIUC", "401693": "GARNITURI DIN CAUCIUC", "4407": "CHERESTEA",
  "4410": "PLACI DIN PARTICULE DE LEMN", "4411": "PLACI DIN FIBRE DE LEMN", "4412": "PLACAJ",
  "4418": "TAMPLARIE DIN LEMN PENTRU CONSTRUCTII", "4818": "HARTIE IGIENICA SI PROSOAPE DIN HARTIE",
  "4819": "CUTII SI AMBALAJE DIN HARTIE SAU CARTON", "481910": "CUTII DIN CARTON ONDULAT",
  "4821": "ETICHETE DIN HARTIE", "6109": "TRICOURI", "6110": "PULOVERE SI JACHETE TRICOTATE",
  "6203": "IMBRACAMINTE PENTRU BARBATI", "6204": "IMBRACAMINTE PENTRU FEMEI",
  "6302": "LENJERIE DE PAT, DE MASA SI DE TOALETA", "6403": "INCALTAMINTE CU FETE DIN PIELE",
  "6404": "INCALTAMINTE CU FETE DIN MATERIALE TEXTILE", "6806": "VATA MINERALA",
  "6809": "ARTICOLE DIN IPSOS", "680911": "PLACI DIN GIPS CARTON", "6810": "ARTICOLE DIN CIMENT SAU BETON",
  "6907": "PLACI CERAMICE", "6910": "OBIECTE SANITARE DIN CERAMICA", "7005": "GEAM FLOTAT",
  "7009": "OGLINZI DIN STICLA", "7010": "AMBALAJE DIN STICLA",
  "7208": "PRODUSE LAMINATE PLATE DIN OTEL, LAMINATE LA CALD",
  "7209": "PRODUSE LAMINATE PLATE DIN OTEL, LAMINATE LA RECE",
  "7210": "PRODUSE LAMINATE PLATE DIN OTEL, PLACATE SAU ACOPERITE",
  "721041": "TABLA DE OTEL ZINCATA ONDULATA", "721049": "TABLA DE OTEL ZINCATA",
  "7213": "BARE SI TIJE DIN OTEL, IN COLACI", "7214": "BARE SI TIJE DIN OTEL",
  "7216": "PROFILE DIN FIER SAU DIN OTEL", "721661": "PROFILE DIN OTEL FORMATE LA RECE",
  "7217": "SARMA DIN OTEL", "7304": "TEVI FARA SUDURA DIN OTEL", "7306": "TEVI SI PROFILE TUBULARE DIN OTEL",
  "7308": "CONSTRUCTII SI PARTI DE CONSTRUCTII DIN OTEL", "7310": "RECIPIENTE DIN OTEL",
  "7314": "PLASE SI GRILAJE DIN SARMA DE OTEL", "7317": "CUIE DIN OTEL",
  "7318": "SURUBURI, BULOANE, PIULITE SI SAIBE", "731814": "SURUBURI AUTOFILETANTE",
  "731815": "SURUBURI SI BULOANE", "73181575": "SURUBURI CU CAP HEXAGONAL",
  "73181582": "SURUBURI CU CAP HEXAGONAL", "73181588": "SURUBURI CU CAP HEXAGONAL",
  "731816": "PIULITE", "731822": "SAIBE", "7320": "ARCURI DIN OTEL",
  "7323": "ARTICOLE DE MENAJ DIN OTEL", "7324": "ARTICOLE SANITARE DIN OTEL",
  "7326": "ARTICOLE DIN FIER SAU DIN OTEL", "7408": "SARMA DIN CUPRU", "7411": "TEVI DIN CUPRU",
  "7601": "ALUMINIU BRUT", "7604": "BARE SI PROFILE DIN ALUMINIU", "7606": "TABLE SI BENZI DIN ALUMINIU",
  "7610": "CONSTRUCTII SI PARTI DE CONSTRUCTII DIN ALUMINIU", "7616": "ARTICOLE DIN ALUMINIU",
  "8202": "FIERASTRAIE MANUALE SI PANZE DE FIERASTRAU", "8204": "CHEI DE PIULITE MANUALE",
  "8205": "SCULE MANUALE", "8207": "SCULE INTERSCHIMBABILE PENTRU UNELTE", "8301": "LACATE SI INCUIETORI",
  "8302": "FERONERIE DIN METALE COMUNE", "8413": "POMPE PENTRU LICHIDE",
  "8414": "POMPE DE AER, COMPRESOARE SI VENTILATOARE", "8415": "APARATE DE AER CONDITIONAT",
  "8418": "FRIGIDERE SI CONGELATOARE", "8421": "APARATE DE FILTRARE",
  "842123": "FILTRE DE ULEI SAU DE COMBUSTIBIL PENTRU MOTOARE", "842131": "FILTRE DE AER PENTRU MOTOARE",
  "8427": "STIVUITOARE", "8429": "BULDOZERE, EXCAVATOARE SI INCARCATOARE",
  "8433": "MASINI DE RECOLTAT SI COSITOARE", "8443": "IMPRIMANTE", "8450": "MASINI DE SPALAT RUFE",
  "8467": "UNELTE DE MANA PNEUMATICE SAU CU MOTOR", "8471": "CALCULATOARE",
  "8481": "ROBINETI SI VANE", "8482": "RULMENTI", "848210": "RULMENTI CU BILE",
  "848220": "RULMENTI CU ROLE CONICE", "848230": "RULMENTI CU ROLE BUTOI", "848240": "RULMENTI CU ACE",
  "848250": "RULMENTI CU ROLE CILINDRICE", "848299": "PARTI DE RULMENTI",
  "8483": "ARBORI DE TRANSMISIE, LAGARE SI ROTI DINTATE", "8501": "MOTOARE SI GENERATOARE ELECTRICE",
  "8504": "TRANSFORMATOARE SI CONVERTIZOARE ELECTRICE", "8506": "PILE ELECTRICE",
  "8507": "ACUMULATORI ELECTRICI", "8508": "ASPIRATOARE", "8516": "APARATE ELECTROTERMICE",
  "8517": "TELEFOANE SI APARATE DE COMUNICATII", "8518": "MICROFOANE, DIFUZOARE SI CASTI",
  "8528": "MONITOARE SI TELEVIZOARE", "8536": "APARATAJ ELECTRIC DE JOASA TENSIUNE",
  "8537": "TABLOURI ELECTRICE DE COMANDA", "8539": "LAMPI SI BECURI ELECTRICE",
  "854143": "PANOURI FOTOVOLTAICE", "8544": "CABLURI SI CONDUCTORI ELECTRICI IZOLATI",
  "8701": "TRACTOARE", "8703": "AUTOTURISME", "8704": "AUTOVEHICULE PENTRU TRANSPORTUL MARFURILOR",
  "8708": "PARTI SI ACCESORII PENTRU AUTOVEHICULE", "8711": "MOTOCICLETE", "8712": "BICICLETE",
  "8716": "REMORCI SI SEMIREMORCI", "9018": "INSTRUMENTE SI APARATE MEDICALE", "9401": "SCAUNE",
  "9403": "MOBILIER", "940310": "MOBILIER DIN METAL PENTRU BIROU", "940320": "MOBILIER DIN METAL",
  "940330": "MOBILIER DIN LEMN PENTRU BIROU", "940340": "MOBILIER DIN LEMN PENTRU BUCATARIE",
  "940350": "MOBILIER DIN LEMN PENTRU DORMITOR", "940360": "MOBILIER DIN LEMN",
  "940370": "MOBILIER DIN MATERIALE PLASTICE", "9404": "SALTELE SI ARTICOLE DE PAT",
  "9405": "CORPURI DE ILUMINAT", "940531": "GHIRLANDE LUMINOASE CU LED PENTRU POMUL DE CRACIUN",
  "940542": "CORPURI DE ILUMINAT ELECTRICE CU LED", "9406": "CONSTRUCTII PREFABRICATE",
  "9503": "JUCARII", "9506": "ARTICOLE DE SPORT", "9603": "PERII SI MATURI",
};

const STANDARD = /^(?:DIN|ISO|EN)$/;
const MEASURE = /^(?:MM|CM|M|KG|G|L|ML|V|W|KW)$/;
const MAX_SPECS = 4;

/** "Rillenkugellager 6205-2RS" → "RILLENKUGELLAGER 6205-2RS": capitals, no diacritics, one space. */
export const plain = (text: string): string =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

/** The NC code's generic Romanian name, or null when the table does not know it. */
export function nomenclatureName(code: string | null): string | null {
  if (!code || !/^\d{4,8}$/.test(code)) return null;
  for (let n = Math.min(code.length, 8); n >= 4; n -= 2) {
    const name = NAMES[code.slice(0, n)];
    if (name) return name;
  }
  return null;
}

/** The sizes, models and standards printed on a line, in order: "DIN 933", "M12X60", "1,0 MM". */
export function specs(text: string): string[] {
  const words = plain(text).split(/\s+|,(?=\s|$)|[;()]/).map((w) => w.replace(/[.:]+$/, "")).filter(Boolean);
  const found: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    const next = words[i + 1] ?? "";
    if (STANDARD.test(word) && /^\d+(?:-\d+)?$/.test(next)) {
      found.push(`${word} ${next}`);
      i++;
    } else if (/^\d+(?:[.,]\d+)?$/.test(word) && MEASURE.test(next)) {
      found.push(`${word} ${next}`);
      i++;
    } else if (/^[A-Z0-9][A-Z0-9.,\-/+]*$/.test(word) && /\d/.test(word) && /[A-Z\-/]/.test(word)) {
      found.push(word); // a model or size code: 6205-2RS, 25X52X15, C2TE (not a bare number such as 8.8)
    }
  }
  return [...new Set(found)];
}

/** The row's Romanian name: the NC code's name + the specs every line of the row shares; null if the code is unknown. */
export function goodsName(code: string | null, descriptions: string[]): string | null {
  const base = nomenclatureName(code);
  if (!base) return null;
  const [first = [], ...rest] = descriptions.map(specs);
  const shared = first.filter((s) => rest.every((other) => other.includes(s))).slice(0, MAX_SPECS);
  return [base, ...shared].join(" ").slice(0, 200); // ANAF: Str200
}
