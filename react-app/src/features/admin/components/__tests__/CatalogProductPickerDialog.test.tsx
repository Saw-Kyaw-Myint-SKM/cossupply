import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../../../lib/i18n-context';
import { CatalogProductPickerDialog } from '../CatalogProductPickerDialog';

const noop = () => undefined;

function render(open: boolean): string {
  return renderToString(
    <I18nProvider>
      <CatalogProductPickerDialog open={open} onClose={noop} onSelect={noop} />
    </I18nProvider>,
  );
}

describe('CatalogProductPickerDialog', () => {
  it('renders nothing while closed', () => {
    expect(render(false)).toBe('');
  });

  it('renders an accessible search dialog when open', () => {
    const html = render(true);

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('Add catalog item');
    expect(html).toContain('Search the catalog by name, SKU, brand or model.');
    expect(html).toContain('placeholder="Name, SKU, brand or model"');
    expect(html).toContain('aria-label="Close catalog search"');
  });
});
