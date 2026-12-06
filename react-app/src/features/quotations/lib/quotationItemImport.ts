/**
 * Excel/CSV item-list parser for the customer Excel request page.
 *
 * The file never leaves the browser: we parse it into rows, validate them,
 * and only the mapped values are sent with the quotation request. Rows with
 * a missing name or invalid quantity are kept as `skipped` reference data so
 * an Admin can review what was in the customer's file.
 */

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_PARSED_ROWS = 500;
export const MAX_ACCEPTED_ROWS = 100;

export type ImportFileType = 'xlsx' | 'csv';
export type ImportRowStatus = 'accepted' | 'skipped';

export interface ImportedFileRow {
  rowNumber: number;
  productName: string;
  sku: string;
  quantity: number | null;
  unit: string;
  status: ImportRowStatus;
  errorMessage: string | null;
}

export interface ParsedImport {
  fileName: string;
  fileType: ImportFileType;
  rows: ImportedFileRow[];
  parsedRowCount: number;
  acceptedRowCount: number;
  skippedRowCount: number;
  acceptedRows: ImportedFileRow[];
}

export type ImportFileErrorCode =
  | 'unsupported_type'
  | 'too_large'
  | 'too_many_rows'
  | 'too_many_accepted'
  | 'no_valid_rows'
  | 'read_failed';

export class ImportFileError extends Error {
  readonly code: ImportFileErrorCode;

  constructor(code: ImportFileErrorCode, message: string) {
    super(message);
    this.name = 'ImportFileError';
    this.code = code;
  }
}

const HEADER_WORDS = {
  name: new Set([
    'name',
    'product',
    'product name',
    'item',
    'item name',
    'description',
    'ပစ္စည်း',
    'ပစ္စည်းအမည်',
    'အမည်',
  ]),
  quantity: new Set([
    'quantity',
    'qty',
    'amount',
    'count',
    'အရေအတွက်',
    'အရေအတွက်',
  ]),
  unit: new Set(['unit', 'uom', 'ယူနစ်', 'ယူနစ်']),
  sku: new Set(['sku', 'code', 'product code', 'item code', 'product sku']),
};

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .replace(/\uFEFF/g, '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';

  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  return String(value).trim();
}

/**
 * Read a delimited text file. Supports quoted cells, commas, tabs and
 * semicolons, plus newlines inside quoted values.
 */
export function parseDelimitedText(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (char === '"') {
      if (quoted && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }

    if (!quoted && char === delimiter) {
      row.push(cell.trim());
      cell = '';
      continue;
    }

    if (!quoted && (char === '\n' || char === '\r')) {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
      continue;
    }

    cell += char;
  }

  row.push(cell.trim());
  rows.push(row);

  // A trailing newline should not produce an extra empty record.
  while (rows.length > 0 && rows[rows.length - 1].every((value) => value === '')) {
    rows.pop();
  }

  return rows;
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const counts: Record<string, number> = { ',': 0, '\t': 0, ';': 0 };
  let quoted = false;

  for (const char of firstLine) {
    if (char === '"') {
      quoted = !quoted;
      continue;
    }

    if (!quoted && char in counts) {
      counts[char] += 1;
    }
  }

  if (counts[','] > 0) return ',';
  if (counts['\t'] > 0) return '\t';
  if (counts[';'] > 0) return ';';

  return ',';
}

/**
 * Parse a CSV export from Excel. A UTF-8 BOM is accepted.
 */
export function parseCsvText(text: string): unknown[][] {
  const clean = text.replace(/^\uFEFF/, '');
  return parseDelimitedText(clean, detectDelimiter(clean));
}

function findColumn(header: unknown[], words: Set<string>): number {
  return header.findIndex((cell) => words.has(normalizeHeader(cell)));
}

function isBlankRow(row: unknown[]): boolean {
  return row.every((cell) => cellText(cell) === '');
}

/**
 * Normalize a 2D array from an .xlsx sheet or CSV file.
 *
 * Header row is optional. When recognized, columns are mapped by name;
 * otherwise column A is the name, B is quantity and C is the unit.
 */
export function normalizeImportRows(rows: unknown[][]): {
  rows: ImportedFileRow[];
  acceptedRows: ImportedFileRow[];
} {
  const nonEmpty = rows.filter((row) => !isBlankRow(row));

  if (nonEmpty.length === 0) {
    throw new ImportFileError('no_valid_rows', 'The file does not contain any item rows.');
  }

  const first = nonEmpty[0];
  const nameColumn = findColumn(first, HEADER_WORDS.name);
  const quantityColumn = findColumn(first, HEADER_WORDS.quantity);
  const unitColumn = findColumn(first, HEADER_WORDS.unit);
  const skuColumn = findColumn(first, HEADER_WORDS.sku);

  const hasHeader = nameColumn !== -1 && quantityColumn !== -1;
  const body = hasHeader ? nonEmpty.slice(1) : nonEmpty;

  if (body.length > MAX_PARSED_ROWS) {
    throw new ImportFileError(
      'too_many_rows',
      `The file has more than ${MAX_PARSED_ROWS} item rows.`,
    );
  }

  const parsed: ImportedFileRow[] = body.map((cells, index) => {
    const nameIndex = hasHeader ? nameColumn : 0;
    const quantityIndex = hasHeader ? quantityColumn : 1;
    const unitIndex = hasHeader ? unitColumn : 2;
    const skuIndex = hasHeader ? skuColumn : -1;

    const productName = cellText(cells[nameIndex]);
    const sku = skuIndex >= 0 ? cellText(cells[skuIndex]).slice(0, 100) : '';
    const unit = unitIndex >= 0 ? cellText(cells[unitIndex]) : '';
    const rawQuantity = cellText(cells[quantityIndex]).replace(/[,\s]/g, '');
    const quantityNumber = Number(rawQuantity);
    const quantity =
      rawQuantity !== '' && Number.isFinite(quantityNumber) && Number.isInteger(quantityNumber)
        ? quantityNumber
        : null;

    let errorMessage: string | null = null;

    if (productName === '') {
      errorMessage = 'Item name is required.';
    } else if (productName.length > 255) {
      errorMessage = 'Item name must be 255 characters or fewer.';
    } else if (quantity === null || quantity < 1) {
      errorMessage = 'Quantity must be a whole number of at least 1.';
    } else if (unit.length > 50) {
      errorMessage = 'Unit must be 50 characters or fewer.';
    }

    return {
      rowNumber: hasHeader ? index + 2 : index + 1,
      productName,
      sku,
      quantity,
      unit,
      status: errorMessage === null ? 'accepted' : 'skipped',
      errorMessage,
    };
  });

  const acceptedRows = parsed.filter((row) => row.status === 'accepted');

  if (acceptedRows.length === 0) {
    throw new ImportFileError(
      'no_valid_rows',
      'The file does not contain any valid item rows.',
    );
  }

  if (acceptedRows.length > MAX_ACCEPTED_ROWS) {
    throw new ImportFileError(
      'too_many_accepted',
      `The file has more than ${MAX_ACCEPTED_ROWS} valid item rows.`,
    );
  }

  return { rows: parsed, acceptedRows };
}

function fileTypeFor(fileName: string): ImportFileType | null {
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.xlsx')) return 'xlsx';
  if (lower.endsWith('.csv')) return 'csv';

  return null;
}

/**
 * Parse a selected .xlsx or .csv file. The .xlsx parser is loaded on demand
 * so it stays out of the initial storefront bundle.
 */
export async function parseImportFile(file: File): Promise<ParsedImport> {
  const fileType = fileTypeFor(file.name);

  if (fileType === null) {
    throw new ImportFileError('unsupported_type', 'Choose an .xlsx or .csv file.');
  }

  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new ImportFileError('too_large', 'The file must be 5 MB or smaller.');
  }

  let rows: unknown[][];

  try {
    if (fileType === 'csv') {
      rows = parseCsvText(await file.text());
    } else {
      const { readSheet } = await import('read-excel-file/browser');
      rows = (await readSheet(file)) as unknown[][];
    }
  } catch (error) {
    if (error instanceof ImportFileError) throw error;

    throw new ImportFileError(
      'read_failed',
      'The file could not be read. Check the format and try again.',
    );
  }

  const normalized = normalizeImportRows(rows);

  return {
    fileName: file.name,
    fileType,
    rows: normalized.rows,
    acceptedRows: normalized.acceptedRows,
    parsedRowCount: normalized.rows.length,
    acceptedRowCount: normalized.acceptedRows.length,
    skippedRowCount: normalized.rows.length - normalized.acceptedRows.length,
  };
}

export function buildImportTemplateCsv(): string {
  return '\uFEFFItem name,Quantity,Unit,SKU\r\nSteel bar 12mm,10,pcs,\r\n';
}

/** Download a small CSV template that opens directly in Excel. */
export function downloadImportTemplate(): void {
  if (typeof document === 'undefined') return;

  const blob = new Blob([buildImportTemplateCsv()], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'cosupply-items-template.csv';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
