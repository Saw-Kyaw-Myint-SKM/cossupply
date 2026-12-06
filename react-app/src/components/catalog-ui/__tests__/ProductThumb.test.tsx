import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { ProductThumb } from '../ProductThumb';

describe('ProductThumb', () => {
  it('renders the photo when a source exists', () => {
    const html = renderToString(
      <ProductThumb src="/storage/products/chair.jpg" name="Office Chair" alt="Office Chair" />,
    );

    expect(html).toContain('src="/storage/products/chair.jpg"');
    expect(html).toContain('alt="Office Chair"');
  });

  it('renders the English-name initial when no photo exists', () => {
    const html = renderToString(
      <ProductThumb src={null} name="Bluetooth Earbuds Pro" alt="Bluetooth Earbuds Pro" />,
    );

    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Bluetooth Earbuds Pro"');
    expect(html).toContain('>B</span>');
  });

  it('renders the whole name when the name fallback is requested', () => {
    const html = renderToString(
      <ProductThumb
        src={null}
        name="Bluetooth Earbuds Pro"
        alt="Bluetooth Earbuds Pro"
        fallback="name"
      />,
    );

    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Bluetooth Earbuds Pro"');
    expect(html).toContain('Bluetooth Earbuds Pro');
    expect(html).toContain('line-clamp-3');
  });

  it('falls back to a question mark for a blank name', () => {
    const html = renderToString(<ProductThumb src="" name="  " alt="Product" />);

    expect(html).toContain('>?</span>');
  });
});
