import { describe, expect, it } from 'vitest';
import {
  buildImportTemplateCsv,
  ImportFileError,
  normalizeImportRows,
  parseCsvText,
} from '../quotationItemImport';

describe('parseCsvText', () => {
  it('reads quoted cells, a BOM and comma-separated columns', () => {
    const rows = parseCsvText(
      '\uFEFFItem name,Quantity,Unit\r\n"Cement, 50kg bag",10,bag\r\nSteel bar,5,pcs\r\n',
    );

    expect(rows).toEqual([
      ['Item name', 'Quantity', 'Unit'],
      ['Cement, 50kg bag', '10', 'bag'],
      ['Steel bar', '5', 'pcs'],
    ]);
  });

  it('supports tab- and semicolon-separated exports', () => {
    expect(parseCsvText('Item name\tQty\tUnit\nCement\t10\tbag')).toEqual([
      ['Item name', 'Qty', 'Unit'],
      ['Cement', '10', 'bag'],
    ]);

    expect(parseCsvText('Item name;Qty;Unit\nCement;10;bag')).toEqual([
      ['Item name', 'Qty', 'Unit'],
      ['Cement', '10', 'bag'],
    ]);
  });
});

describe('normalizeImportRows', () => {
  it('maps a header row and keeps invalid rows as skipped reference data', () => {
    const result = normalizeImportRows([
      ['Item name', 'Quantity', 'Unit'],
      ['Cement', 10, 'bag'],
      ['', 2, 'pcs'],
      ['Steel', 0, 'pcs'],
      ['Paint', '2.5', 'tin'],
    ]);

    expect(result.acceptedRows).toHaveLength(1);
    expect(result.acceptedRows[0]).toMatchObject({
      rowNumber: 2,
      productName: 'Cement',
      quantity: 10,
      unit: 'bag',
      status: 'accepted',
    });
    expect(result.rows).toHaveLength(4);
    expect(result.rows.filter((row) => row.status === 'skipped')).toHaveLength(3);
    expect(result.rows[1].errorMessage).toContain('Item name');
    expect(result.rows[2].errorMessage).toContain('Quantity');
    expect(result.rows[3].errorMessage).toContain('Quantity');
  });

  it('accepts Burmese headers and falls back to name/quantity/unit columns', () => {
    const withHeader = normalizeImportRows([
      ['ပစ္စည်းအမည်', 'အရေအတွက်', 'ယူနစ်'],
      ['သံချောင်း', 4, 'ချောင်း'],
    ]);

    expect(withHeader.acceptedRows[0]).toMatchObject({
      productName: 'သံချောင်း',
      quantity: 4,
      unit: 'ချောင်း',
    });

    const withoutHeader = normalizeImportRows([
      ['Cement', 10, 'bag'],
      ['Steel', 2, 'pcs'],
    ]);

    expect(withoutHeader.acceptedRows).toHaveLength(2);
    expect(withoutHeader.acceptedRows[1]).toMatchObject({
      rowNumber: 2,
      productName: 'Steel',
      quantity: 2,
      unit: 'pcs',
    });
  });

  it('reads an optional SKU column when present', () => {
    const result = normalizeImportRows([
      ['Item name', 'Quantity', 'Unit', 'SKU'],
      ['Cement', 10, 'bag', 'CEM-001'],
      ['Steel', 2, 'pcs', ''],
    ]);

    expect(result.acceptedRows[0]).toMatchObject({
      productName: 'Cement',
      sku: 'CEM-001',
    });
    expect(result.acceptedRows[1]).toMatchObject({
      productName: 'Steel',
      sku: '',
    });
  });

  it('skips blank rows without counting them as parsed rows', () => {
    const result = normalizeImportRows([
      ['Cement', 10, 'bag'],
      ['', '', ''],
      ['Steel', 2, 'pcs'],
    ]);

    expect(result.rows).toHaveLength(2);
  });

  it('throws when there are no valid rows', () => {
    expect(() => normalizeImportRows([['', 0, '']])).toThrow(ImportFileError);
  });

  it('throws when more than 100 rows are accepted', () => {
    const rows = Array.from({ length: 101 }, (_, index) => [
      `Item ${index + 1}`,
      1,
      'pcs',
    ]);

    expect(() => normalizeImportRows(rows)).toThrow(ImportFileError);
  });
});

describe('buildImportTemplateCsv', () => {
  it('ships the documented header row and an example', () => {
    const csv = buildImportTemplateCsv();

    expect(csv).toContain('Item name,Quantity,Unit');
    expect(csv).toContain('Steel bar 12mm,10,pcs');
  });
});
