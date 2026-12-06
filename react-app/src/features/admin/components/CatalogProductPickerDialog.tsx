/**
 * Catalog product picker for the quotation version form.
 *
 * The "Add catalog item" button opens this dialog. It loads the first page of
 * products immediately, then filters as the admin types (300 ms debounce).
 * Choosing a product is delegated to the parent, which adds the line, closes
 * the dialog, and returns focus to the trigger.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FiLoader, FiSearch, FiX } from 'react-icons/fi';
import { inputClass } from '../../../components/catalog-ui/CatalogUi';
import { ProductThumb } from '../../../components/catalog-ui/ProductThumb';
import { useI18n } from '../../../lib/i18n-context';
import { formatMMK } from '../../../lib/money';
import { listProducts, type Product } from '../api/productsApi';

interface CatalogProductPickerDialogProps {
  open: boolean;
  onClose: () => void;
  onSelect: (product: Product) => void;
}

const RESULT_LIMIT = 8;
const SEARCH_DEBOUNCE_MS = 300;

function displayPrice(product: Product): number {
  const retail = product.price?.retail_price ?? 0;
  const discount = product.price?.discount_price ?? null;

  return discount !== null && discount > 0 && discount < retail ? discount : retail;
}

export function CatalogProductPickerDialog({
  open,
  onClose,
  onSelect,
}: CatalogProductPickerDialogProps) {
  const { t } = useI18n();
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const requestIdRef = useRef(0);
  const onCloseRef = useRef(onClose);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Product[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Every open starts from a clean search.
  useEffect(() => {
    if (!open) return;

    setQuery('');
    setResults(null);
    setSearchError(null);
  }, [open]);

  // Load the first products on open, then debounce keystrokes.
  useEffect(() => {
    if (!open) return;

    const requestId = ++requestIdRef.current;
    const term = query.trim().slice(0, 100);

    setBusy(true);
    setSearchError(null);

    const timer = window.setTimeout(() => {
      void listProducts({
        search: term || undefined,
        per_page: RESULT_LIMIT,
      }).then((response) => {
        if (requestId !== requestIdRef.current) return;

        setBusy(false);

        if (!response.success || !response.data) {
          setResults([]);
          setSearchError(response.message ?? t('versionCatalogSearchFailed'));
          return;
        }

        setResults(response.data.products);
      });
    }, term ? SEARCH_DEBOUNCE_MS : 0);

    return () => {
      requestIdRef.current += 1;
      window.clearTimeout(timer);
    };
  }, [open, query, t]);

  // Focus trap, Escape to close, and page-scroll lock while open.
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const frame = window.requestAnimationFrame(() => searchRef.current?.focus());

    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;

      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ),
      );

      if (focusable.length === 0) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);

    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!open) return null;

  const trimmedQuery = query.trim();

  const content = (
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-ink/45 p-0 sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-line bg-white shadow-2xl outline-none sm:max-h-[85vh] sm:rounded-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-rule px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold text-ink">
              {t('versionAddCatalogItem')}
            </h2>
            <p id={descriptionId} className="mt-1 text-sm text-gray-600">
              {t('versionCatalogDialogHint')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('versionCloseCatalogSearch')}
            className="inline-flex h-8 w-8 flex-none items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 motion-safe:transition-colors"
          >
            <FiX aria-hidden="true" className="h-5 w-5" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-5">
          <div className="sticky top-0 z-10 bg-white pb-2">
            <label htmlFor="version-catalog-search" className="sr-only">
              {t('versionFindCatalogProduct')}
            </label>
            <div className="relative">
              <FiSearch
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
              />
              <input
                ref={searchRef}
                id="version-catalog-search"
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('versionCatalogSearchPlaceholder')}
                autoComplete="off"
                className={`${inputClass(false)} pl-9 pr-9`}
              />
              {busy ? (
                <FiLoader
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-gray-400"
                />
              ) : null}
            </div>
          </div>

          {searchError ? (
            <p role="alert" className="mt-2 text-sm text-red-600">
              {searchError}
            </p>
          ) : null}

          {busy && results === null ? (
            <p className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500">
              <FiLoader aria-hidden="true" className="h-4 w-4 animate-spin" />
              {t('versionCatalogLoading')}
            </p>
          ) : results !== null && results.length === 0 && !searchError ? (
            <p className="py-10 text-center text-sm text-gray-500">
              {trimmedQuery
                ? t('versionNoCatalogProductMatches')
                : t('versionCatalogInitialEmpty')}
            </p>
          ) : results !== null ? (
            <ul className="divide-y divide-rule">
              {results.map((product) => (
                <li key={product.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(product)}
                    className="flex w-full items-center gap-3 px-1 py-2.5 text-left text-sm hover:bg-gray-50 focus:outline-none focus-visible:bg-gray-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                  >
                    <ProductThumb
                      src={product.photo_url}
                      name={product.name_en || product.name_mm}
                      alt={product.name_en || product.name_mm}
                      initialClassName="text-sm"
                      className="h-10 w-10 flex-none rounded border border-rule object-cover"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-ink">
                        {product.name_en ?? product.name_mm}
                      </span>
                      <span className="block text-xs text-gray-500">
                        {[product.sku, product.unit, product.supplier?.shop_name]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                    {product.price ? (
                      <span className="flex-none text-xs font-semibold text-gray-700">
                        {formatMMK(displayPrice(product))}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );

  return typeof document === 'undefined' ? content : createPortal(content, document.body);
}
