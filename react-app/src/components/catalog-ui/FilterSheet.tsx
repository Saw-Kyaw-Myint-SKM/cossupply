/**
 * Shared customer-side filter chrome.
 *
 * The order and quotation lists both filter server-side with the same three
 * controls (status + a `created_at` date range). Desktop shows them inline in
 * a sticky bar under the app header; phones collapse them into one button that
 * opens a bottom sheet, so a long list never pushes the controls off screen.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { FiFilter, FiX } from 'react-icons/fi';
import { useI18n } from '../../lib/i18n-context';

export const FILTER_LABEL_CLASS =
  'text-[11px] font-semibold uppercase tracking-[0.08em] text-subtle';

export const FILTER_FIELD_CLASS =
  'h-9 w-full rounded-lg border border-line/70 bg-white px-2.5 text-sm font-medium text-ink shadow-sm outline-none transition-colors hover:border-primary/40 focus:border-primary focus:ring-2 focus:ring-primary/25 sm:w-auto';

export const FILTER_CLEAR_CLASS =
  'inline-flex h-9 flex-none items-center gap-1.5 rounded-full bg-error-soft px-3 text-xs font-semibold text-error ring-1 ring-inset ring-error/20 hover:bg-error/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-error/40 motion-safe:transition-colors';

/** Sticky wrapper that keeps the controls visible while the list scrolls. */
export function FilterBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky top-16 z-20 rounded-xl border border-white/70 bg-white/85 px-2.5 py-1.5 shadow-sm backdrop-blur-lg">
      {children}
    </div>
  );
}

/** The phone-only button that opens the filter sheet, with an active count. */
export function FilterTriggerButton({
  activeCount,
  isOpen,
  onClick,
}: {
  activeCount: number;
  isOpen: boolean;
  onClick: () => void;
}) {
  const { t } = useI18n();

  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      className="inline-flex h-9 items-center gap-2 rounded-lg border border-line/70 bg-white px-3 text-sm font-semibold text-ink shadow-sm hover:border-primary/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-safe:transition-colors"
    >
      <FiFilter aria-hidden="true" className="h-4 w-4 text-primary" />
      {t('filters')}
      {activeCount > 0 ? (
        <span className="inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
          {activeCount}
        </span>
      ) : null}
    </button>
  );
}

/**
 * Locks body scroll and closes on Escape while the sheet is open. The sheet
 * renders in a portal, so it escapes the page's stacking context and covers
 * the fixed mobile navigation.
 */
export function useFilterSheet(open: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      }
    };

    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);
}

export function FilterSheet({
  open,
  onClose,
  onClear,
  clearDisabled = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  onClear: () => void;
  clearDisabled?: boolean;
  children: ReactNode;
}) {
  const { t } = useI18n();
  useFilterSheet(open, onClose);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[70] sm:hidden">
      <button
        type="button"
        aria-label={t('close')}
        onClick={onClose}
        className="absolute inset-0 bg-ink/40 backdrop-blur-[1px]"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-filter-title"
        className="absolute inset-x-0 bottom-0 max-h-[86dvh] overflow-y-auto overscroll-contain rounded-t-2xl bg-white p-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] shadow-xl motion-safe:animate-sheet-in"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="customer-filter-title" className="text-base font-semibold text-ink">
            {t('filters')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-paper hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <FiX aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-2.5 flex flex-col gap-2.5">{children}</div>

        <div className="mt-3 flex items-center justify-between gap-3 border-t border-rule/70 pt-2.5">
          <button
            type="button"
            onClick={onClear}
            disabled={clearDisabled}
            className={`${FILTER_CLEAR_CLASS} rounded-lg text-sm disabled:cursor-not-allowed disabled:opacity-40`}
          >
            <FiX aria-hidden="true" className="h-3.5 w-3.5" />
            {t('clearFilters')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-lg border border-transparent bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t('done')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
