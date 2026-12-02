import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import {
  DEFAULT_LOCALE,
  I18nProvider,
  translate,
} from '../../../../lib/i18n-context';
import { OtherItemNotice } from '../OtherItemNotice';

function render(variant?: 'subtle' | 'prominent'): string {
  return renderToString(
    <I18nProvider>
      <MemoryRouter>
        <OtherItemNotice variant={variant} />
      </MemoryRouter>
    </I18nProvider>,
  );
}

const t = (key: Parameters<typeof translate>[1]) => translate(DEFAULT_LOCALE, key);

describe('OtherItemNotice', () => {
  it('renders the notice and links to the request quotation page', () => {
    const html = render();

    expect(html).toContain(t('otherItemNotice'));
    expect(html).toContain(t('otherItemNoticeCta'));
    expect(html).toContain('href="/quotations/new"');
  });

  it('renders the prominent empty-state variant', () => {
    const html = render('prominent');

    expect(html).toContain(t('otherItemNotice'));
    expect(html).toContain(t('otherItemNoticeCta'));
    expect(html).toContain('href="/quotations/new"');
  });
});
