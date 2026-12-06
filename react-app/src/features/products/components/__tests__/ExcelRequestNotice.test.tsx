import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import {
  DEFAULT_LOCALE,
  I18nProvider,
  translate,
} from '../../../../lib/i18n-context';
import { ExcelRequestNotice } from '../ExcelRequestNotice';

function render(): string {
  return renderToString(
    <I18nProvider>
      <MemoryRouter>
        <ExcelRequestNotice />
      </MemoryRouter>
    </I18nProvider>,
  );
}

const t = (key: Parameters<typeof translate>[1]) => translate(DEFAULT_LOCALE, key);

describe('ExcelRequestNotice', () => {
  it('tells customers they can request a quotation with an Excel file', () => {
    const html = render();

    expect(html).toContain(t('excelProductsPromoTitle'));
    expect(html).toContain(t('excelProductsPromoBody'));
    expect(html).toContain(t('excelProductsPromoCta'));
    expect(html).toContain('href="/quotations/new/excel"');
  });
});
