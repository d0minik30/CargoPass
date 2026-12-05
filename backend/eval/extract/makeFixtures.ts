/**
 * eval/extract/makeFixtures.ts
 *
 * What: writes the fictitious PDF invoices the accuracy harness and the tests read:
 *         invoice-lumiere.pdf  a French-style invoice with a text layer: NC keys + a footer
 *                              legend, a freight line, "1 104,32", one total weight
 *         scan-blank.pdf       a page with no text, as a scanned PDF looks to the text reader
 *         invoice-mock-*.pdf  French invoices with fictitious commercial data and packing notes
 * Run:  npx tsx eval/extract/makeFixtures.ts   (from backend/)
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";

/** WinAnsi text for a PDF string: escapes, and é / è / ° as octal codes. */
const pdfString = (text: string): string =>
  text.replace(/[\\()]/g, (c) => `\\${c}`).replace(/[^\x20-\x7e]/g, (c) => `\\${(c.charCodeAt(0) & 0xff).toString(8).padStart(3, "0")}`);

type Line = [x: number, y: number, size: number, text: string];

/** A4 pages with a selectable text layer. */
function pdf(...pages: Line[][]): Buffer {
  const fontId = pages.length + 3;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${i + 3} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    ...pages.map((_, i) => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${fontId + i + 1} 0 R >>`),
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    ...pages.map((lines) => {
      const content = lines.map(([x, y, size, t]) => `BT /F1 ${size} Tf ${x} ${y} Td (${pdfString(t)}) Tj ET`).join("\n");
      return `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`;
    }),
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, "latin1"));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

const row = (y: number, cells: string[]): Array<[number, number, number, string]> =>
  cells.map((t, i) => [[40, 100, 280, 320, 370, 440][i]!, y, 9, t]);

const invoice = pdf([
  [40, 800, 14, "Atelier Lumière Demo SARL"],
  [40, 785, 9, "12 rue des Lampes, 69000 Lyon, France - TVA intracom. FR00999999999"],
  [360, 800, 12, "FACTURE N° FA-2026-1187"],
  [360, 785, 9, "Date : 01/12/2026"],
  [360, 760, 9, "Client : Demo Import SRL"],
  [360, 748, 9, "Str. Exemplu 1, Cluj-Napoca, Roumanie"],
  [360, 736, 9, "TVA client : RO00000000"],
  ...row(700, ["Réf.", "Désignation", "NC", "Qté", "PU HT", "Montant HT"]),
  ...row(684, ["LUN-40", "Suspension LUNA laiton", "A", "40", "27,608", "1 104,32"]),
  ...row(670, ["SOL-25", "Applique murale SOL", "A", "25", "32,50", "812,50"]),
  ...row(656, ["DRV-24", "Driver LED 24V 100W", "B", "60", "9,00", "540,00"]),
  ...row(642, ["PORT", "Frais de port", "", "1", "150,00", "150,00"]),
  [300, 610, 9, "Total marchandises HT : 2 456,82 EUR"],
  [300, 598, 9, "Port HT : 150,00 EUR"],
  [300, 586, 9, "Total HT : 2 606,82 EUR"],
  [300, 574, 9, "TVA 0 % - Autoliquidation, art. 138 directive 2006/112/CE"],
  [300, 562, 9, "Total TTC : 2 606,82 EUR"],
  [40, 530, 9, "Poids total : 640,00 Kg"],
  [40, 515, 9, "Nomenclature douanière : A -> 9405 11 40 90 ; B -> 8504 40 83 00"],
  [40, 500, 9, "Conditions : paiement à 30 jours. IBAN FR76 0000 0000 0000 0000 0000 000"],
]);
const blank = pdf([]);

const dir = __dirname;
writeFileSync(join(dir, "invoice-lumiere.pdf"), invoice);
writeFileSync(join(dir, "scan-blank.pdf"), blank);
console.log("wrote invoice-lumiere.pdf, scan-blank.pdf");

type MockItem = [ref: string, label: string, detail: string, quantity: number, unitPriceCents: number];
const mockInvoices: Array<{
  number: string;
  delivery: string;
  grossKg: number;
  items: MockItem[];
  service?: boolean;
  continuation?: boolean;
}> = [
  {
    number: "M26-301", delivery: "Str. Felinarului 12, 410900 Oradea", grossKg: 43,
    items: [["DM-T1", "ALPINE TREE", "WARM WHITE LED DECORATION", 3, 48125]], service: true,
  },
  {
    number: "M26-302", delivery: "Str. Felinarului 12, 410901 Oradea", grossKg: 713,
    items: [
      ["DM-L1", "NORTH STAR", "POLE MOUNTED LED DECORATION", 7, 11175],
      ["DM-L2", "HALO", "HANGING LED RING", 4, 5215],
      ["DM-L3", "COMET", "POLE MOUNTED LED DECORATION", 6, 6470],
      ["DM-L4", "AURORA", "WARM WHITE LED BANNER", 5, 15180],
      ["DM-L5", "FROST", "BLUE LED SNOWFLAKE", 3, 22240],
      ["DM-L6", "WINTER ARCH", "CROSS-STREET LED DECORATION", 8, 33465],
      ["DM-L7", "TWILIGHT", "WARM WHITE LED BANNER", 2, 14535],
    ],
    continuation: true,
  },
  {
    number: "M26-303", delivery: "Str. Ghirlandei 8, 550900 Sibiu", grossKg: 148,
    items: [
      ["DM-B1", "GLOW BALL", "WARM WHITE LED DECORATION", 2, 42235],
      ["DM-T2", "WINTER PINE", "WARM WHITE LED TREE", 3, 51645],
      ["DM-B2", "POLAR BEAR", "CRYSTAL LED FIGURE", 1, 296780],
    ],
    service: true, continuation: true,
  },
  {
    number: "M26-304", delivery: "Str. Ghirlandei 8, 550900 Sibiu", grossKg: 61,
    items: [["DM-B3", "LITTLE FOX", "REFURBISHED WARM WHITE LED FIGURE", 2, 118625]],
  },
];

const euros = (cents: number): string => (cents / 100).toLocaleString("fr-FR", {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
}).replace(/\u202f/g, " ");
const mockRow = (y: number, cells: string[]): Line[] =>
  cells.map((cell, i) => [[40, 100, 177, 386, 426, 494][i]!, y, 9, cell]);

for (const { number, delivery, grossKg, items, service, continuation } of mockInvoices) {
  const header = (page: number): Line[] => [
    [40, 805, 13, "DOCUMENT FICTIF - SPECIMEN"],
    [335, 805, 12, `INVOICE N° ${number}`],
    [335, 787, 9, "DIJON, le 02/12/2026"],
    [335, 770, 9, "Acheteur : Lumini de Proba SRL"],
    [335, 755, 9, "TVA client : RO00000000XX"],
    [500, 733, 9, `Page N° ${page}`],
    [40, 725, 9, `Adresse Livraison : ${delivery}, Roumanie`],
    ...mockRow(695, ["NC / Origine", "REF", "DESIGNATION / ITEM", "QTY", "UNIT PRICE", "TOTAL PRICE"]),
    [40, 74, 10, "Atelier des Lanternes Demo SAS"],
    [40, 58, 9, "17 rue des Lanternes, 21000 Dijon, France"],
    [40, 42, 9, "Intracom FR 00 012 345 678"],
  ];
  const summary: Line[] = [
    [40, 315, 9, `Colisage BL N° BL-${number}`],
    [40, 299, 9, `Poids total : ${euros(grossKg * 100)} Kg`],
    [40, 270, 9, "TOTAL PRICE EX WORKS DIJON IN EUR"],
    [494, 270, 9, euros(items.reduce((total, [, , , qty, cents]) => total + qty * cents, 0))],
    [40, 235, 9, "Légende Code Douanier : A -> 94 05 42 39 90 / X ->"],
    [40, 218, 9, "Légende Origine : FR -> FRANCE"],
  ];
  const first: Line[] = [
    ...header(1),
    ...items.flatMap(([ref, label, detail, qty, cents], i): Line[] => {
      const y = 670 - i * 36;
      return [
        ...mockRow(y, ["A FR", ref, label, String(qty), euros(cents), euros(qty * cents)]),
        [177, y - 13, 9, detail],
      ];
    }),
    ...(service ? mockRow(670 - items.length * 36, ["A FR", "DM-SVC", "Préparation des décors en atelier", "2"]) : []),
    ...mockRow(390, ["X", "PORT", "TRANSPORT BY ROAD - CARRIAGE FORWARD"]),
  ];
  const closing = mockRow(370, ["X", "REGL90", "PAYMENT BY BANK TRANSFER AT 90 DAYS"]);
  const terms: Line[] = [
    [40, 800, 13, "CONDITIONS GENERALES - DOCUMENT FICTIF"],
    [40, 773, 9, "Les conditions de vente figurent sur la confirmation de commande."],
    [40, 757, 9, "Les frais de transport sont traités séparément des marchandises."],
  ];
  const pages = continuation ? [first, [...header(2), ...closing, ...summary]] : [[...first, ...closing, ...summary]];
  writeFileSync(join(dir, `invoice-mock-${number.toLowerCase()}.pdf`), pdf(...pages, terms));
}
console.log(`wrote ${mockInvoices.length} mock invoices`);
