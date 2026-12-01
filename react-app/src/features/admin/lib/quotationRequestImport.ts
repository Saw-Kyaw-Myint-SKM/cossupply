/**
 * Paste / CSV parser for the Admin "create request on behalf" item list.
 *
 * Accepted row shapes (comma, tab or semicolon separated):
 *   name
 *   name, quantity
 *   name, quantity, indicative unit price
 *
 * The first column may be a product name or a SKU. Quoted values and numbers
 * with thousands separators are supported. Matching against the catalog is
 * done by the caller so suggestions stay explicit.
 */

export interface ImportRow {
  raw: string;
  name: string;
  quantity: number;
  unitPrice: number | null;
}

const HEADER_WORDS = new Set([
  'name',
  'product',
  'product name',
  'item',
  'item name',
  'sku',
  'ပစ္စည်း',
  'အမည်',
]);

function splitCells(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];

    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }

    if (!quoted && (char === ',' || char === '\t' || char === ';')) {
      cells.push(current.trim());
      current = '';
      continue;
    }

    current += char;
  }

  cells.push(current.trim());

  return cells;
}

function parseQuantity(value: string | undefined): number {
  const normalized = (value ?? '').replace(/[,\s]/g, '');
  const parsed = Number(normalized);

  return Number.isFinite(parsed) && parsed >= 1 ? Math.trunc(parsed) : 1;
}

function parsePrice(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null;

  const normalized = value.replace(/[,\s]/g, '');
  const parsed = Number(normalized);

  return Number.isFinite(parsed) && parsed >= 0 ? Math.trunc(parsed) : null;
}

export function parseImportText(text: string): ImportRow[] {
  const rows: ImportRow[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (line === '') continue;

    const cells = splitCells(line);
    const name = (cells[0] ?? '').trim();

    if (name === '') continue;

    // Skip a typical header row ("Name, Qty, Price").
    if (HEADER_WORDS.has(name.toLowerCase()) && cells.length > 1) continue;

    rows.push({
      raw: line,
      name,
      quantity: parseQuantity(cells[1]),
      unitPrice: parsePrice(cells[2]),
    });
  }

  return rows;
}

export async function readFileAsText(file: File): Promise<string> {
  return file.text();
}
