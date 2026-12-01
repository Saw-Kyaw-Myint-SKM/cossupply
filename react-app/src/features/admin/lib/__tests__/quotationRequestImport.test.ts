import { describe, expect, it } from 'vitest';
import { parseImportText } from '../quotationRequestImport';

describe('parseImportText', () => {
  it('parses comma, tab and semicolon separated rows', () => {
    expect(
      parseImportText('Cement, 50, 12000\nSteel bar\t20\nPaint; 4; 35000'),
    ).toEqual([
      { raw: 'Cement, 50, 12000', name: 'Cement', quantity: 50, unitPrice: 12000 },
      { raw: 'Steel bar\t20', name: 'Steel bar', quantity: 20, unitPrice: null },
      { raw: 'Paint; 4; 35000', name: 'Paint', quantity: 4, unitPrice: 35000 },
    ]);
  });

  it('defaults a missing quantity to one and supports quoted money', () => {
    expect(parseImportText('Cement\nCement, 3, "12,500"')).toEqual([
      { raw: 'Cement', name: 'Cement', quantity: 1, unitPrice: null },
      { raw: 'Cement, 3, "12,500"', name: 'Cement', quantity: 3, unitPrice: 12500 },
    ]);
  });

  it('supports quoted names and prices', () => {
    expect(parseImportText('"Steel bar, 12mm", 20, 12500')).toEqual([
      {
        raw: '"Steel bar, 12mm", 20, 12500',
        name: 'Steel bar, 12mm',
        quantity: 20,
        unitPrice: 12500,
      },
    ]);
  });

  it('skips blank lines and a typical header row', () => {
    expect(parseImportText('\nName, Qty, Price\nCement, 10\n\n')).toEqual([
      { raw: 'Cement, 10', name: 'Cement', quantity: 10, unitPrice: null },
    ]);
  });
});
