/**
 * Product image with a deterministic text fallback.
 *
 * The storefront no longer uses a generic stock photo when a product has no
 * photo. By default it shows the first letter of the product's English name
 * inside the same image box, so cards and rows stay visually aligned. Card
 * and gallery callers can opt into showing the full product name instead
 * (`fallback="name"`), wrapped to fill the available plate.
 */
import type { ImgHTMLAttributes } from 'react';

export interface ProductThumbProps {
  /** Product photo URL; null/empty renders the text fallback. */
  src: string | null | undefined;
  /** Product name used by the fallback text. */
  name: string | null | undefined;
  /** Accessible label; defaults to the product name. */
  alt?: string;
  /** Classes shared by the image and the text fallback (sizing/rounding). */
  className?: string;
  /** Typography class for the single-letter fallback. */
  initialClassName?: string;
  /**
   * Fallback content when there is no photo:
   * - `initial` (default): the first letter of the name.
   * - `name`: the whole name, wrapped to fill the plate.
   */
  fallback?: 'initial' | 'name';
  /** Typography class for the full-name fallback. */
  fallbackTextClassName?: string;
  loading?: ImgHTMLAttributes<HTMLImageElement>['loading'];
  decoding?: ImgHTMLAttributes<HTMLImageElement>['decoding'];
}

function initialLetter(name: string | null | undefined): string {
  const trimmed = (name ?? '').trim();
  return trimmed === '' ? '?' : Array.from(trimmed)[0].toUpperCase();
}

export function ProductThumb({
  src,
  name,
  alt,
  className = '',
  initialClassName = 'text-lg',
  fallback = 'initial',
  fallbackTextClassName = 'text-sm',
  loading = 'lazy',
  decoding = 'async',
}: ProductThumbProps) {
  const label = alt ?? name ?? 'Product';
  const trimmedName = (name ?? '').trim();

  if (src) {
    return (
      <img
        src={src}
        alt={label}
        loading={loading}
        decoding={decoding}
        className={className}
      />
    );
  }

  if (fallback === 'name') {
    return (
      <span
        role="img"
        aria-label={label}
        className={`${className} flex select-none items-center justify-center overflow-hidden bg-gradient-to-br from-primary/15 via-accent/10 to-primary/5 p-3 text-center`}
      >
        <span
          aria-hidden="true"
          className={`line-clamp-3 max-w-full break-words text-balance font-semibold leading-snug tracking-tight text-primary/85 ${fallbackTextClassName}`}
        >
          {trimmedName === '' ? '?' : trimmedName}
        </span>
      </span>
    );
  }

  return (
    <span
      role="img"
      aria-label={label}
      className={`${className} flex select-none items-center justify-center bg-gradient-to-br from-primary/15 via-accent/10 to-primary/5 font-semibold text-primary`}
    >
      <span aria-hidden="true" className={initialClassName}>
        {initialLetter(name)}
      </span>
    </span>
  );
}

export default ProductThumb;
