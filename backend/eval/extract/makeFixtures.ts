/**
 * eval/extract/makeFixtures.ts
 *
 * What: writes the fictitious PDF invoices the accuracy harness and the tests read:
 *         invoice-lumiere.pdf  a French-style invoice with a text layer: NC keys + a footer
 *                              legend, a freight line, "1 104,32", one total weight
 *         scan-blank.pdf       a page with no text, as a scanned PDF looks to the text reader
 *       Every name, number and address is made up (WORKFLOW.md: no real case data in the repo).
 * Run:  npx tsx eval/extract/makeFixtures.ts   (from backend/)
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";

/** WinAnsi text for a PDF string: escapes, and é / è / ° as octal codes. */
const pdfString = (text: string): string =>
  text.replace(/[\\()]/g, (c) => `\\${c}`).replace(/[^\x20-\x7e]/g, (c) => `\\${(c.charCodeAt(0) & 0xff).toString(8).padStart(3, "0")}`);

/** One A4 page; `lines` = [x, y, size, text]. */
function pdf(lines: Array<[number, number, number, string]>): Buffer {
  const content = lines.map(([x, y, size, t]) => `BT /F1 ${size} Tf ${x} ${y} Td (${pdfString(t)}) Tj ET`).join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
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
