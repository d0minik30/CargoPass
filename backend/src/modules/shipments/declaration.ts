/**
 * modules/shipments/declaration.ts
 *
 * What: turns a Shipment into the ANAF e-Transport v2 XML (operation 10, intra-EU
 *       acquisition), plus the lookups it needs: unit codes, county codes, EU countries.
 * Why:  deterministic code builds the XML; ANAF's own XSD and Schematron (modules/anaf)
 *       then check it. Field map: docs/PROJECT.md §2.5; target example:
 *       docs/etransport/demo-shipment/expected-declaration.xml.
 */
import { cuiDigits } from "../companies/cui";
import type { DocumentKind, Shipment } from "./shipments.types";

/** Our company (the declarant). shortcut: one company per installation; 90000650 is ANAF's own test CUI. */
export const DECLARANT_CUI = "90000650";

/** Our company's name, shown to the driver as the client the goods go to. shortcut: one company per installation. */
export const COMPANY_NAME = "DEMO INDUSTRIE SRL"; // the buyer on the demo papers (docs/etransport/test-cases)

/** ANAF border crossing codes (codPtf) → names (docs/etransport/reference-data/border-crossings.json). */
export const BORDER_CROSSINGS: Record<number, string> = {
  1: "Petea", 2: "Borș", 3: "Vărșand", 4: "Nădlac", 5: "Calafat", 6: "Bechet", 7: "Turnu Măgurele", 8: "Zimnicea", 9: "Giurgiu", 10: "Ostrov",
  11: "Negru Vodă", 12: "Vama Veche", 13: "Călărași", 14: "Corabia", 15: "Oltenița", 16: "Carei", 17: "Cenad", 18: "Episcopia Bihor", 19: "Salonta",
  20: "Săcuieni", 21: "Turnu", 22: "Urziceni", 23: "Valea lui Mihai", 24: "Vladimirescu", 25: "Porțile de Fier 1", 26: "Naidăș", 27: "Stamora Moravița",
  28: "Jimbolia", 29: "Halmeu", 30: "Stânca Costești", 31: "Sculeni", 32: "Albița", 33: "Oancea", 34: "Galați Giurgiulești", 35: "Constanța Sud Agigea",
  36: "Siret", 37: "Nădlac 2 - A1", 38: "Borș 2 - A3",
};

/** A Romanian carrier's CUI goes to ANAF as digits only ("RO 14399840" → "14399840"). */
const carrierCode = (s: Shipment): string | null | undefined =>
  s.transport.carrierCountry === "RO" && s.transport.carrierCode ? (cuiDigits(s.transport.carrierCode) ?? s.transport.carrierCode) : s.transport.carrierCode;

/** codScopOperatiune 101 = Comercializare (resale), the default for op 10 (PROJECT.md §2.1b). */
const PURPOSE_CODE = "101";

const DOCUMENT_TYPE: Record<DocumentKind, string> = { cmr: "10", invoice: "20", aviz: "30" };

/** ANAF partner countries for op 10: the EU without Romania (Greece is EL; XI = Northern Ireland). */
export const EU_PARTNER_COUNTRIES = new Set(["AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "EL", "ES", "FI", "FR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "SE", "SI", "SK", "XI"]);

/** Invoice/CMR unit text → UN/ECE code (docs/etransport/reference-data/units.json). */
const UNIT_ALIASES: Record<string, string> = {
  kg: "KGM", kilo: "KGM", kilogramm: "KGM", t: "TNE", to: "TNE", "tonă": "TNE", tonne: "TNE", g: "GRM", gr: "GRM",
  buc: "H87", "bucăți": "H87", pcs: "H87", pc: "H87", stk: "H87", "stück": "H87", "st.": "H87", db: "H87", szt: "H87",
  unit: "C62", ea: "C62", set: "SET", satz: "SET", pereche: "PR", paar: "PR", pair: "PR",
  pak: "XPK", paket: "XPK",
  pièce: "H87", pièces: "H87", unité: "C62", unités: "C62",
  l: "LTR", ltr: "LTR", litru: "LTR", liter: "LTR", m3: "MTQ", "m³": "MTQ", cbm: "MTQ", mc: "MTQ",
  m2: "MTK", "m²": "MTK", qm: "MTK", mp: "MTK", m: "MTR", ml: "MTR", metru: "MTR", meter: "MTR", lfm: "MTR",
  palet: "XPX", palette: "XPX", pallet: "XPX", pal: "XPX", carton: "XCT", karton: "XCT", ktn: "XCT", cutie: "XCT",
  box: "XBX", kiste: "XBX", sac: "XBG", sack: "XBG", bag: "XBG", beutel: "XBG", "găleată": "XBJ", eimer: "XBJ",
  bucket: "XBJ", "rolă": "XRO", rolle: "XRO", roll: "XRO", butoi: "XDR", fass: "XDR", drum: "XDR",
};

/** A unit code ANAF accepts (XSD pattern), from a code or a known alias; null when unknown. */
/** Units invoices really use (the aliases above and their codes). A rarer UN/ECE code read off an
 *  invoice is more often the end of a product name ("CELESTE/FL" read as unit FL). */
const COMMON_UNITS = new Set([...Object.values(UNIT_ALIASES), "PCE", "NAR", "NPR", "KGM", "H87", "C62"]);
export const isCommonUnit = (unit: string): boolean =>
  !!UNIT_ALIASES[unit.trim().toLowerCase()] || COMMON_UNITS.has(unit.trim().toUpperCase());

export function unitCode(unit: string | null): string | null {
  if (!unit) return null;
  const alias = UNIT_ALIASES[unit.trim().toLowerCase()];
  if (alias) return alias;
  return /^[0-9A-Z]{2,3}$/.test(unit.trim()) ? unit.trim() : null;
}

const plain = (text: string): string =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

// shortcut: only county seats are recognised; a town elsewhere needs its county picked (not in the UI yet).
const COUNTY_BY_SEAT: Record<string, string> = Object.fromEntries(
  Object.entries({
    "Alba Iulia": "1", Arad: "2", "Pitești": "3", "Bacău": "4", Oradea: "5", "Bistrița": "6", "Botoșani": "7",
    "Brașov": "8", "Brăila": "9", "Buzău": "10", "Reșița": "11", "Călărași": "51", "Cluj-Napoca": "12",
    "Constanța": "13", "Sfântu Gheorghe": "14", "Târgoviște": "15", Craiova: "16", "Galați": "17", Giurgiu: "52",
    "Târgu Jiu": "18", "Miercurea Ciuc": "19", Deva: "20", Slobozia: "21", "Iași": "22", Buftea: "23",
    "Baia Mare": "24", "Drobeta-Turnu Severin": "25", "Târgu Mureș": "26", "Piatra Neamț": "27", Slatina: "28",
    "Ploiești": "29", "Satu Mare": "30", "Zalău": "31", Sibiu: "32", Suceava: "33", Alexandria: "34",
    "Timișoara": "35", Tulcea: "36", Vaslui: "37", "Râmnicu Vâlcea": "38", "Focșani": "39", "București": "40",
  }).map(([town, code]) => [plain(town), code]),
);

/** "Str. Fabricii 12, Cluj-Napoca" → street, town and ANAF county code (null when unknown). */
export function splitAddress(endAddress: string): { street: string; town: string; county: string | null } {
  const parts = endAddress.split(",").map((p) => p.trim()).filter(Boolean);
  const extra = /^(?:(?:RO|ROU|Rom[aâ]nia|Roumanie|Rumänien)\b.*|jud(?:e[țt]ul)?\.?\s+.+)$/i;
  while (parts.length > 2 && extra.test(parts.at(-1)!)) parts.pop();
  // "1100 CRAIOVA", "200111 Craiova": a postcode (even a short, wrong one) before the town.
  const bare = (p: string) => p.replace(/^\d{4,6}\s+/, "");
  const known = parts.map(bare).filter((p) => COUNTY_BY_SEAT[plain(p)]);
  if (known.length === 1) {
    const town = known[0]!;
    const street = parts.filter((p) => bare(p) !== town && !extra.test(p)).join(", ");
    if (street) return { street, town, county: COUNTY_BY_SEAT[plain(town)]! };
  }
  const town = parts.length > 1 ? parts.pop()! : "";
  return { street: parts.join(", "), town, county: COUNTY_BY_SEAT[plain(town)] ?? null };
}

const esc = (value: string | number): string =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);

/** Numbers with at most 2 decimals, as the XSD's Dec_12_2 types want. */
const dec = (n: number): string => String(Math.round(n * 100) / 100);

/** One XML attribute, or nothing when the value is empty (the XSD then reports a missing one). */
function attr(name: string, value: string | number | null | undefined): string {
  return value === null || value === undefined || value === "" ? "" : ` ${name}="${esc(value)}"`;
}

const num = (name: string, value: number | null): string => attr(name, value === null ? null : dec(value));

export function buildXml(s: Shipment): string {
  const end = splitAddress(s.route.endAddress);
  const goods = s.goods.map(
    (g) =>
      `    <bunuriTransportate${attr("codScopOperatiune", PURPOSE_CODE)}${attr("codTarifar", g.ncCode)}${attr("denumireMarfa", g.description)}` +
      `${num("cantitate", g.quantity)}${attr("codUnitateMasura", unitCode(g.unit) ?? g.unit)}${num("greutateNeta", g.netKg)}` +
      `${num("greutateBruta", g.grossKg)}${num("valoareLeiFaraTva", g.valueLei)}/>`,
  );
  // Photos the driver sends from the road are evidence for the office, not declared documents.
  // (Older rows have no fromRoad: every driver photo was a road photo then.)
  const documents = s.documents.filter((d) => !(d.fromRoad ?? d.byDriver)).map(
    (d) =>
      `    <documenteTransport${attr("tipDocument", DOCUMENT_TYPE[d.kind])}${attr("numarDocument", d.number)}` +
      `${attr("dataDocument", d.date ?? s.transport.date)}/>`,
  );
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<eTransport xmlns="mfp:anaf:dgti:eTransport:declaratie:v2"${attr("codDeclarant", DECLARANT_CUI)}${attr("refDeclarant", s.id)}>`,
    `  <notificare${attr("codTipOperatiune", s.operationType)}>`,
    ...goods,
    `    <partenerComercial${attr("codTara", s.partner.country)}${attr("cod", s.partner.taxId)}${attr("denumire", s.partner.name)}/>`,
    `    <dateTransport${attr("nrVehicul", s.transport.plate)}${attr("nrRemorca1", s.transport.trailerPlate)}${attr("codTaraOrgTransport", s.transport.carrierCountry)}` +
      `${attr("codOrgTransport", carrierCode(s))}${attr("denumireOrgTransport", s.transport.carrierName)}${attr("dataTransport", s.transport.date)}/>`,
    `    <locStartTraseuRutier${attr("codPtf", s.route.borderCrossing)}/>`,
    `    <locFinalTraseuRutier>`,
    `      <locatie${attr("codJudet", end.county)}${attr("denumireLocalitate", end.town)}${attr("denumireStrada", end.street)}/>`,
    `    </locFinalTraseuRutier>`,
    ...documents,
    `  </notificare>`,
    `</eTransport>`,
    ``,
  ].join("\n");
}

/** tipConfirmare: 10 confirmed, 20 partly confirmed, 30 rejected (ANAF's listTipConfirmare). */
export const CONFIRMATION_CODE = { full: "10", partial: "20", rejected: "30" } as const;
export type ConfirmationKind = keyof typeof CONFIRMATION_CODE;

/** ANAF's `confirmare` message for a declared UIT (example: anaf-reference/examples/aic_01_confirmare_v2.xml). */
export function buildConfirmationXml(uit: string, kind: ConfirmationKind, note?: string | null): string {
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<eTransport xmlns="mfp:anaf:dgti:eTransport:declaratie:v2"${attr("codDeclarant", DECLARANT_CUI)}>`,
    `  <confirmare${attr("uit", uit)}${attr("tipConfirmare", CONFIRMATION_CODE[kind])}${attr("observatii", note)}/>`,
    `</eTransport>`,
    ``,
  ].join("\n");
}

/** "2026-12-05T14:30:00" in Romanian time: ANAF's dataModificare has no zone (BR-203). */
export function romanianDateTime(at: Date): string {
  return at.toLocaleString("sv-SE", { timeZone: "Europe/Bucharest" }).replace(" ", "T");
}

/** Today's date in Romania ("2026-12-05"): at 00:30 Romanian time UTC still says yesterday. */
export const romanianDate = (at: Date = new Date()): string => romanianDateTime(at).slice(0, 10);

/** ANAF's `modifVehicul` message: the truck of a declared UIT changed (example: aic_01_modifVehicul_v2.xml). */
export function buildVehicleChangeXml(uit: string, plate: string, at: Date, note?: string | null): string {
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<eTransport xmlns="mfp:anaf:dgti:eTransport:declaratie:v2"${attr("codDeclarant", DECLARANT_CUI)}>`,
    `  <modifVehicul${attr("uit", uit)}${attr("dataModificare", romanianDateTime(at))}${attr("nrVehicul", plate)}${attr("observatii", note)}/>`,
    `</eTransport>`,
    ``,
  ].join("\n");
}
