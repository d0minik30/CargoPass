import { parseAmount } from "./pdfText";

const aliases = {
  position: /^(?:pos|position|poz|pozitie|line no|nr crt)$/,
  article: /^(?:art|art nr|art nr\.|artikel|article|article no|item no|sku|cod articol)$/,
  description: /^(?:bezeichnung|bezeic[a-z0-9 ]{3,15}|beschreibung|description|descriere|denumire|produkt)$/,
  ncCode: /^(?:zolltarif\w*|zolttuif|warennr|warennummer|cn code|nc code|hs code|cod nc|cod tarifar|tariff code)$/,
  quantity: /^(?:menge|anzahl|qty|quantity|cantitate|cant)$/,
  unit: /^(?:me|einheit|unit|um|u m|unitate)$/,
  netKg: /^(?:netto|nettogewicht|net kg|net weight|greutate neta|masa neta)$/,
  grossKg: /^(?:brutto|bruttogewicht|gross kg|gross weight|greutate bruta|masa bruta)$/,
  unitPrice: /^(?:einzelpreis|preis|unit price|price each|pret unitar)$/,
  lineTotal: /^(?:betrag|gesamtpreis|wert|total|amount|line total|value|value (?:lei|ron|eur|huf)|valoare|valoare (?:lei|ron|eur)|val neta)$/,
};

type Field = keyof typeof aliases;
const fields = Object.keys(aliases) as Field[];
const numbers = ["quantity", "netKg", "grossKg", "unitPrice", "lineTotal"] as const;
type NumericField = typeof numbers[number];
const isNumeric = (field: Field): field is NumericField => numbers.some(key => key === field);
export interface InvoiceOcrPass {
  width: number;
  height: number;
  headerOnly?: boolean;
  lines: { words: { text: string; x: number; y: number; height: number }[] }[];
}
type Word = InvoiceOcrPass["lines"][number]["words"][number];
type Row = { y: number; words: Word[] };
type Column = { key: Field; x: number; y: number; label: string };
type Cells = Partial<Record<Field, string>>;
type Item = Record<NumericField, number | null> & Record<Exclude<Field, NumericField>, string | null> & { warnings: string[] };

const clean = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const join = (words: Word[]) => words.map(word => word.text).join(" ").trim();
const unique = <T>(items: T[]) => [...new Set(items)];
const isFooter = (words: Word[]) => /^(?:warenwert|summe|rechnungsbetrag|subtotal|sub total|invoice total|total general|total de plata|total net|gesamtgewicht|nettogewicht gesamt|ust)\b/.test(clean(join(words)));

function toRows(pass: InvoiceOcrPass): Row[] {
  const words = pass.lines.flatMap(line => line.words).filter(word => word.text.trim() && word.height > 0).map(word => ({
    text: word.text.replace(/[\x00-\x1f]/g, " ").trim(),
    x: word.x / pass.width,
    y: (word.y + word.height / 2) / pass.height,
    height: word.height / pass.height,
  })).sort((a, b) => a.y - b.y);
  const rows: Word[][] = [];
  for (const word of words) {
    const row = rows.at(-1);
    if (row && word.y - row[0]!.y <= Math.max(row[0]!.height, word.height) * 0.6) row.push(word);
    else rows.push([word]);
  }
  return rows.map(row => ({ y: row[0]!.y, words: row.sort((a, b) => a.x - b.x) }));
}

function findHeaders(rowsByPass: Row[][]) {
  let best: { columns: Column[]; labelCount: number; y: number } | null = null;
  for (const rows of rowsByPass) {
    const labels: Column[] = [];
    for (const row of rows) {
      for (let i = 0; i < row.words.length; i++) {
        for (const size of [3, 2, 1]) {
          const group = row.words.slice(i, i + size);
          if (group.length !== size) continue;
          const name = clean(join(group));
          const key = fields.find(field => aliases[field].test(name));
          if (!key || (key === "description" && size > 1 && name.startsWith("bezeic"))) continue;
          labels.push({ key, x: group[0]!.x, y: row.y, label: join(group) });
          i += size - 1;
          break;
        }
      }
    }
    for (const anchor of labels) {
      const nearby = labels.filter(item => Math.abs(item.y - anchor.y) <= 0.014)
        .sort((a, b) => Math.abs(a.y - anchor.y) - Math.abs(b.y - anchor.y));
      const columns = [...new Map(nearby.reverse().map(item => [item.key, item])).values()].sort((a, b) => a.x - b.x);
      if (columns.length < 4 || !columns.some(col => col.key === "position" || col.key === "description")) continue;
      if (columns.filter(col => isNumeric(col.key)).length < 2) continue;
      if (!best || columns.length > best.labelCount) {
        const article = columns.find(col => col.key === "article");
        const description = columns.find(col => col.key === "description");
        const combined = article && description && /^(?:artikel|article)$/.test(clean(article.label)) &&
          rows.some(row => row.y === article.y && row.words.some(word => word.x > article.x && word.x < description.x && /^[I|/]$/.test(word.text)));
        best = {
          columns: combined ? columns.filter(col => col !== article).map(col => col === description ? { ...col, x: article.x } : col) : columns,
          labelCount: columns.length,
          y: Math.max(...columns.map(col => col.y)),
        };
      }
    }
  }
  return best;
}

function readNumber(raw: string): number | null {
  const text = raw.replace(/\s+/g, " ").trim();
  return /^(?:\d+(?:[.,]\d+)?|\d{1,3}(?:[. ]\d{3})+(?:,\d+)?|\d{1,3}(?:,\d{3})+\.\d+)$/.test(text)
    ? parseAmount(text)
    : null;
}

function cellsFor(row: Row, columns: Column[]): Cells {
  const cells: Partial<Record<Field, Word[]>> = {};
  const fromRight = [...columns].reverse();
  for (const word of row.words) {
    // Headers are usually left-aligned while amounts are often right-aligned.
    // Leave room for OCR boxes starting a little before their headline.
    const column = fromRight.find(item => word.x >= item.x - 0.009);
    if (column) (cells[column.key] ??= []).push(word);
  }
  return Object.fromEntries(Object.entries(cells).map(([field, words]) => [field, join(words)]));
}

/** "9,800" or "1.240" is a thousands group or three decimals: both stay candidates, a price check may pick one. */
function readNumbers(raw: string): number[] {
  const text = raw.replace(/\s+/g, " ").trim();
  const split = /^(\d{1,3})[.,](\d{3})$/.exec(text);
  if (split) return [Number(split[1]! + "." + split[2]!), Number(split[1]! + split[2]!)];
  const value = readNumber(text);
  return value === null ? [] : [value];
}

function numericCandidates(samples: Cells[], field: NumericField) {
  return unique(samples.flatMap(sample => readNumbers(sample[field] ?? "")));
}

function outputRow(samples: Cells[], position: string | null): Item {
  const warnings: string[] = [];
  const result: Item = {
    position, article: null, description: null, ncCode: null, quantity: null, unit: null,
    netKg: null, grossKg: null, unitPrice: null, lineTotal: null, warnings,
  };
  const textChoice = (field: Field) => samples.map(sample => sample[field]).find(value => value && value.trim()) ?? null;
  for (const field of ["article", "description", "unit"] as const) {
    result[field] = textChoice(field);
    if (unique(samples.map(sample => clean(sample[field] ?? "")).filter(Boolean)).length > 1) warnings.push("Check " + field + ".");
  }

  const codes = unique(samples.map(sample => (sample.ncCode ?? "").replace(/\s/g, "")).filter(code => /^\d{8}(?:\d{2})?$/.test(code)));
  if (codes.length === 1) result.ncCode = codes[0]!;
  else if (samples.some(sample => sample.ncCode)) warnings.push("NC code requires review.");

  const options = Object.fromEntries(numbers.map(field => [field, numericCandidates(samples, field)])) as Record<NumericField, number[]>;
  for (const field of numbers) if (options[field].length === 1) result[field] = options[field][0]!;

  const matches: [number, number, number][] = [];
  for (const quantity of options.quantity) {
    for (const price of options.unitPrice) {
      for (const total of options.lineTotal) {
        if (Math.abs(quantity * price - total) <= 0.011) matches.push([quantity, price, total]);
      }
    }
  }
  if (matches.length === 1) [result.quantity, result.unitPrice, result.lineTotal] = matches[0]!;
  else if (!matches.length && (["quantity", "unitPrice", "lineTotal"] as const).every(field => options[field].length)) {
    warnings.push("Quantity × unit price does not reconcile with the line total.");
  }

  for (const field of numbers) {
    if (result[field] === null && samples.some(sample => sample[field])) warnings.push("Check " + field + ".");
  }
  return result;
}

/** Group OCR words from one photographed invoice into source rows and columns. */
export function readInvoiceColumns(passes: InvoiceOcrPass[]) {
  const rowsByPass = passes.filter(pass => !pass.headerOnly).map(toRows);
  const header = findHeaders([...rowsByPass, ...passes.filter(pass => pass.headerOnly).map(toRows)]);
  if (!header) return null;

  const { columns, y } = header;
  const hasPosition = columns.some(column => column.key === "position");
  const groups: { y: number; position: string | null }[] = [];
  const footers = rowsByPass.flatMap(rows => rows.filter(row => row.y > y && isFooter(row.words)).map(row => row.y));
  const stop = footers.length ? Math.min(...footers) : 1;
  for (const rows of rowsByPass) {
    for (const row of rows) {
      if (row.y <= y + 0.012 || row.y >= stop - 0.003) continue;
      const cells = cellsFor(row, columns);
      const position = cells.position && /^\d{1,4}$/.test(cells.position) ? cells.position : null;
      const evidence = numbers.filter(field => readNumber(cells[field] ?? "") !== null).length;
      if (hasPosition ? !position || evidence < 1 : evidence < 2) continue;
      if (!groups.some(group => Math.abs(group.y - row.y) < 0.006)) groups.push({ y: row.y, position });
    }
  }
  groups.sort((a, b) => a.y - b.y);
  if (!groups.length) return null;

  const items = groups.map((group, i) => {
    const nextY = groups[i + 1]?.y ?? stop;
    const samples = rowsByPass.flatMap(rows => {
      const row = rows.find(row => Math.abs(row.y - group.y) < 0.006);
      if (!row) return [];
      const cells = cellsFor(row, columns);
      for (const tail of rows.filter(row => row.y > group.y + 0.008 && row.y < Math.min(nextY - 0.006, group.y + 0.029, stop))) {
        const continuation = cellsFor(tail, columns);
        for (const field of ["description", "article"] as const) {
          if (continuation[field]) cells[field] = ((cells[field] ?? "") + " " + continuation[field]).trim();
        }
      }
      return [cells];
    });
    return outputRow(samples, group.position);
  });
  const undetected = ["ncCode", "quantity", "netKg", "unitPrice", "lineTotal"]
    .filter(field => !columns.some(column => column.key === field));
  return {
    columns: columns.map(({ key, label }) => ({ key, label })),
    items,
    warnings: undetected.map(field => "Column not identified: " + field),
  };
}
