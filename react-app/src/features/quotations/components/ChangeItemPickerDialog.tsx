/**
 * Popup product picker for the customer's "Request a change" panel.
 *
 * The change panel stays short: this dialog owns the search, results and
 * quantity inputs. Clicking Add stages a line in the parent, so the customer
 * can add several products before pressing Done.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FiMinus, FiPlus, FiSearch, FiX } from 'react-icons/fi';
import {
  inputClass,
  primaryButtonClass,
} from '../../../components/catalog-ui/CatalogUi';
import { ProductThumb } from '../../../components/catalog-ui/ProductThumb';
import { listProducts, type PublicProduct } from '../../../api/catalog';
import { useI18n } from '../../../lib/i18n-context';
import { formatQuotationAmount } from '../lib/quotationView';

/** One catalogue line staged in the request-change panel. */
export interface ChangeItemDraft {
  productId: number;
  name: string;
  quantity: number;
  existingQuantity: number;
}

interface ChangeItemPickerDialogProps {
  open: boolean;
  staged: ChangeItemDraft[];
  requestQuantityFor: (productId: number) => number;
  onAdd: (product: PublicProduct, quantity: number) => void;
  onClose: () => void;
}

export function ChangeItemPickerDialog({
  open,
  staged,
  requestQuantityFor,
  onAdd,
  onClose,
}: ChangeItemPickerDialogProps) {
  const { t, displayName } = useI18n();
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const requestIdRef = useRef(0);
  const onCloseRef = useRef(onClose);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PublicProduct[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [lineError, setLineError] = useState<string | null>(null);
  const [quantities, setQuantities] = useState<Record<number, string>>({});

  const displayPriceFor = (product: PublicProduct): number | null => {
    const price = product.price;
    if (!price) return null;

    const discount = price.discount_price;
    if (discount !== null && discount > 0 && discount < price.retail_price) {
      return discount;
    }

    return price.retail_price;
  };

  const minimumOrderFor = (product: PublicProduct): number =>
    Math.max(1, Math.trunc(product.price?.minimum_order_quantity ?? 1));

  const lineMinimumFor = (product: PublicProduct): number =>
    requestQuantityFor(product.id) > 0 ? 1 : minimumOrderFor(product);

  const stagedQuantityFor = (productId: number): number =>
    staged.find((item) => item.productId === productId)?.quantity ?? 0;

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Reset the search when the dialog opens.
  useEffect(() => {
    if (!open) return;

    setQuery('');
    setResults(null);
    setSearchError(null);
    setLineError(null);
    setQuantities({});
  }, [open]);

  // Search as the customer types (and once on open).
  useEffect(() => {
    if (!open) return;

    const requestId = ++requestIdRef.current;
    setBusy(true);
    setSearchError(null);

    const timer = window.setTimeout(() => {
      void listProducts({
        search: query.trim() || undefined,
        per_page: 12,
      }).then((response) => {
        if (requestId !== requestIdRef.current) return;

        setBusy(false);

        if (!response.success || !response.data) {
          setResults([]);
          setSearchError(response.message ?? t('productSearchFailed'));
          return;
        }

        setResults(
          response.data.products.filter((product) => product.status === 'PUBLISHED'),
        );
      });
    }, 250);

    return () => {
      requestIdRef.current += 1;
      window.clearTimeout(timer);
    };
  }, [open, query, t]);

  // Focus management: trap focus, close on Escape, lock page scroll.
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

  const addSelected = (product: PublicProduct) => {
    const minimum = lineMinimumFor(product);
    const raw = quantities[product.id] ?? String(minimum);
    const quantity = Math.trunc(Number(raw));

    if (!Number.isFinite(quantity) || quantity < minimum) {
      setLineError(t('changeItemQuantityInvalid', { min: minimum }));
      return;
    }

    setLineError(null);
    onAdd(product, quantity);
    setQuantities((current) => ({ ...current, [product.id]: String(minimum) }));
  };

  const stepQuantity = (product: PublicProduct, delta: number) => {
    const minimum = lineMinimumFor(product);
    const current = Math.trunc(Number(quantities[product.id] ?? minimum)) || minimum;
    const next = Math.max(minimum, current + delta);

    setQuantities((current) => ({ ...current, [product.id]: String(next) }));
  };

  if (!open) return null;

  return createPortal(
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
            <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
              {t('addedItems')}
            </p>
            <h2 id={titleId} className="mt-0.5 text-lg font-semibold text-ink">
              {t('addItemsTitle')}
            </h2>
            <p id={descriptionId} className="mt-1 text-sm text-gray-600">
              {t('addItemsDescription')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('closeAddItems')}
            className="inline-flex h-8 w-8 flex-none items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 motion-safe:transition-colors"
          >
            <FiX aria-hidden="true" className="h-5 w-5" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-5">
          <div className="sticky top-0 z-10 -mx-1 bg-white pb-2">
            <label htmlFor="change-item-search" className="sr-only">
              {t('searchProductsPlaceholder')}
            </label>
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <FiSearch
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                />
                <input
                  ref={searchRef}
                  id="change-item-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('searchProductsPlaceholder')}
                  className={`${inputClass(false)} pl-9`}
                />
              </div>
            </div>
            {lineError ? (
              <p role="alert" className="mt-2 text-xs text-red-600">
                {lineError}
              </p>
            ) : null}
          </div>

          {searchError ? (
            <p role="alert" className="mt-2 text-sm text-red-600">
              {searchError}
            </p>
          ) : null}

          {busy && results === null ? (
            <p className="py-8 text-center text-sm text-gray-500">{t('searchingProducts')}</p>
          ) : results !== null && results.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">{t('noProductsFound')}</p>
          ) : results !== null ? (
            <ul className="divide-y divide-rule">
              {results.map((product) => {
                const minimum = minimumOrderFor(product);
                const lineMinimum = lineMinimumFor(product);
                const existingQuantity = requestQuantityFor(product.id);
                const stagedQuantity = stagedQuantityFor(product.id);
                const outOfStock = product.stock?.stock_status === 'OUT_OF_STOCK';
                const rawValue = quantities[product.id] ?? String(lineMinimum);
                const pickerValue = Math.trunc(Number(rawValue)) || lineMinimum;

                return (
                  <li key={product.id} className="flex items-start gap-3 py-3">
                    <ProductThumb
                      src={product.photo_url}
                      name={product.name_en || product.name_mm}
                      alt={displayName(product)}
                      initialClassName="text-lg"
                      className="h-12 w-12 flex-none rounded-lg border border-rule bg-gray-50 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink">{displayName(product)}</p>
                      <p className="mt-0.5 text-xs text-gray-500">
                        {product.supplier?.shop_name ?? t('supplierDefault')}
                        {product.unit ? ` · ${product.unit}` : ''}
                        {' · '}
                        {formatQuotationAmount(displayPriceFor(product), t)} {t('mmk')}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-500">
                        {t('minimumOrderShort', { count: minimum })}
                      </p>
                      {outOfStock ? (
                        <p className="mt-0.5 text-xs font-medium text-error">
                          {t('itemOutOfStockCannotAdd')}
                        </p>
                      ) : stagedQuantity > 0 ? (
                        <p className="mt-0.5 text-xs font-medium text-accent">
                          {t('addedToChange', { quantity: stagedQuantity })}
                        </p>
                      ) : existingQuantity > 0 ? (
                        <p className="mt-0.5 text-xs text-accent">
                          {t('addedItemExisting', {
                            quantity: existingQuantity,
                            total: existingQuantity + pickerValue,
                          })}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex w-28 flex-none flex-col gap-1.5">
                      <div className="flex items-center rounded-lg border border-line bg-white shadow-sm">
                        <button
                          type="button"
                          onClick={() => stepQuantity(product, -1)}
                          disabled={outOfStock || pickerValue <= lineMinimum}
                          aria-label={`${t('decreaseQuantity')} — ${displayName(product)}`}
                          className="flex h-9 w-8 flex-none items-center justify-center rounded-l-lg text-ink hover:bg-accent-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary disabled:cursor-not-allowed disabled:text-line disabled:hover:bg-transparent motion-safe:transition-colors"
                        >
                          <FiMinus aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={lineMinimum}
                          step={1}
                          value={rawValue}
                          onChange={(event) =>
                            setQuantities((current) => ({
                              ...current,
                              [product.id]: event.target.value,
                            }))
                          }
                          disabled={outOfStock}
                          aria-label={`${t('quantity')} — ${displayName(product)}`}
                          className="w-12 min-w-0 border-x border-line px-1 py-1.5 text-center text-sm font-semibold text-ink outline-none focus:ring-2 focus:ring-inset focus:ring-accent disabled:cursor-not-allowed disabled:bg-gray-50"
                        />
                        <button
                          type="button"
                          onClick={() => stepQuantity(product, 1)}
                          disabled={outOfStock}
                          aria-label={`${t('increaseQuantity')} — ${displayName(product)}`}
                          className="flex h-9 w-8 flex-none items-center justify-center rounded-r-lg text-ink hover:bg-accent-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary disabled:cursor-not-allowed disabled:text-line disabled:hover:bg-transparent motion-safe:transition-colors"
                        >
                          <FiPlus aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => addSelected(product)}
                        disabled={outOfStock}
                        className={`${primaryButtonClass} h-9 w-full px-2 text-[13px]!`}
                      >
                        {t('addProductButton')}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        <footer className="flex items-center justify-between gap-3 border-t border-rule bg-white px-4 py-3 sm:px-5">
          <p className="text-xs text-gray-500">
            {t('itemsStaged', { count: staged.length })}
          </p>
          <button type="button" onClick={onClose} className={primaryButtonClass}>
            {t('doneAddingItems')}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
