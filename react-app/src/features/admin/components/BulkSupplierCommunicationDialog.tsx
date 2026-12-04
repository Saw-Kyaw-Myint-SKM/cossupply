/**
 * Modal wrapper for logging one shared contact entry across several supplier
 * groups. The form used to expand inline between the supplier cards; showing
 * it in a dialog keeps the request page readable while the admin writes.
 *
 * Mirrors the app's other dialogs: portal, focus trap, Escape/backdrop close,
 * and body scroll lock.
 */
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FiX } from 'react-icons/fi';
import { useI18n } from '../../../lib/i18n-context';
import type { SupplierGroup } from '../api/quotationAdminApi';
import BulkSupplierCommunicationForm from './BulkSupplierCommunicationForm';

interface BulkSupplierCommunicationDialogProps {
  open: boolean;
  requestId: number;
  groups: SupplierGroup[];
  onLogged: (count: number) => void;
  onClose: () => void;
}

export default function BulkSupplierCommunicationDialog({
  open,
  requestId,
  groups,
  onLogged,
  onClose,
}: BulkSupplierCommunicationDialogProps) {
  const { t } = useI18n();
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const frame = window.requestAnimationFrame(() => {
      dialogRef.current
        ?.querySelector<HTMLElement>('input:not(:disabled), select:not(:disabled), textarea:not(:disabled)')
        ?.focus();
    });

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
        className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-line bg-white shadow-2xl outline-none sm:max-h-[85vh] sm:rounded-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-rule px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
              {t('supplier')}
            </p>
            <h2 id={titleId} className="mt-0.5 text-lg font-semibold text-ink">
              {t('logContactForSuppliers')}
            </h2>
            <p id={descriptionId} className="mt-1 text-sm text-gray-600">
              {t('bulkContactEntryHint', {
                count: groups.length,
                groups: groups.length === 1 ? t('supplierGroup') : t('supplierGroups'),
              })}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('closeLogForm')}
            className="inline-flex h-8 w-8 flex-none items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 motion-safe:transition-colors"
          >
            <FiX aria-hidden="true" className="h-5 w-5" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
          <BulkSupplierCommunicationForm
            variant="dialog"
            requestId={requestId}
            groups={groups}
            onLogged={onLogged}
            onCancel={onClose}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}
