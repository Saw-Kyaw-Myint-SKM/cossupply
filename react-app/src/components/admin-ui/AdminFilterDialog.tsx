import { useEffect, useRef } from 'react';
import { FiFilter, FiX } from 'react-icons/fi';
import { useI18n } from '../../lib/i18n-context';

/**
 * Shared admin filter pieces.
 *
 * Desktop keeps each page's original inline filter panel. Below `lg` that same
 * panel is hidden behind a "Filters" button and shown as a bottom sheet, so the
 * fields stay live and the footer action is "Done" rather than a second Apply
 * step.
 */
export function AdminFilterButton({
  activeCount,
  onClick,
}: {
  activeCount: number;
  onClick: () => void;
}) {
  const { t } = useI18n();

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-10 flex-none items-center gap-2 rounded-xl border border-white/80 bg-white/85 px-3.5 text-sm font-semibold text-ink shadow-sm backdrop-blur-sm hover:border-primary/40 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-safe:transition-colors"
      aria-haspopup="dialog"
    >
      <FiFilter aria-hidden="true" className="h-4 w-4 text-primary" />
      {t('adminFilters')}
      {activeCount > 0 ? (
        <span className="inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
          {activeCount}
        </span>
      ) : null}
    </button>
  );
}

/**
 * Mobile-only filter sheet helpers.
 *
 * The admin pages keep their original filter panel on desktop. Below `lg` the
 * same panel is hidden behind a "Filters" button and shown as a bottom sheet,
 * so the markup (and the live-updating fields) stays in one place.
 */
export function useAdminFilterSheet(open: boolean, onClose: () => void) {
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

/**
 * Adds the bottom-sheet classes on phones while leaving the desktop panel untouched.
 *
 * `desktopDisplay` restores the panel's own display at `lg`. The default suits
 * block panels; pass `lg:flex` (or another display utility) when the original
 * panel is itself a flex/grid container, otherwise the desktop layout collapses
 * back to stacked blocks.
 */
export function adminFilterSheetClass(
  open: boolean,
  base: string,
  desktopDisplay = 'lg:block',
) {
  return `${base} max-lg:flex-col max-lg:items-stretch ${
    open
      ? 'fixed inset-x-0 bottom-0 z-[70] max-h-[86dvh] overflow-y-auto overscroll-contain'
      : 'hidden'
  } lg:static lg:z-auto ${desktopDisplay} lg:max-h-none lg:w-auto lg:overflow-visible`;
}

export function AdminFilterBackdrop({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[65] bg-slate-950/40 backdrop-blur-sm lg:hidden"
      onMouseDown={onClose}
    />
  );
}

export function AdminFilterSheetHandle() {
  return (
    <div aria-hidden="true" className="mb-3 flex w-full basis-full justify-center lg:hidden">
      <span className="h-1 w-10 rounded-full bg-line" />
    </div>
  );
}

export function AdminFilterSheetFooter({
  onClose,
  onClear,
  activeCount,
}: {
  onClose: () => void;
  onClear: () => void;
  activeCount: number;
}) {
  const { t } = useI18n();

  return (
    <div className="sticky bottom-0 -mx-4 -mb-4 mt-4 flex w-full basis-full items-center justify-between gap-3 border-t border-line/70 bg-plate/95 px-4 py-3 backdrop-blur-sm lg:hidden">
      <button
        type="button"
        onClick={onClear}
        disabled={activeCount === 0}
        className="rounded-lg px-2.5 py-2 text-sm font-semibold text-muted hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40"
      >
        {t('adminClearFilters')}
      </button>
      <button
        type="button"
        onClick={onClose}
        className="inline-flex items-center rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-[0_10px_20px_-12px_rgba(0,142,204,0.9)] hover:bg-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        {t('adminFiltersDone')}
      </button>
    </div>
  );
}

export function AdminFilterChip({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary-light/60 py-1 pl-2.5 pr-1 text-[11px] font-medium text-primary">
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label} filter`}
        className="grid h-4 w-4 place-items-center rounded-full hover:bg-white/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <FiX aria-hidden="true" className="h-3 w-3" />
      </button>
    </span>
  );
}

