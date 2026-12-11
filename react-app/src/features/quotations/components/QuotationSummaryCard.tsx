/**
 * Dashboard card for one customer quotation request (Task 08 list markers).
 *
 * Reads like a quotation slip rather than a dashboard widget: the number is a
 * small mono label, the status is a quiet dot + word, and the amount is the
 * only element allowed to be loud. A single warm edge marks the one card that
 * needs the customer, so a page of these never turns into a colour chart.
 *
 * Amounts come from the additive `current_quotation` list field, so the card
 * needs no extra request.
 */
import { Link } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';
import { useI18n } from '../../../lib/i18n-context';
import type { QuotationRequestSummary } from '../api/quotationsApi';
import {
  QUOTATION_STATUS_DOT_CLASSES,
  QUOTATION_STATUS_EDGE_CLASSES,
  buildQuotationListMarkers,
  formatQuotationAmount,
  formatQuotationDate,
  quotationStatusLabel,
  quotationStatusTone,
} from '../lib/quotationView';

export default function QuotationSummaryCard({
  row,
  className = '',
}: {
  row: QuotationRequestSummary;
  className?: string;
}) {
  const { t, locale } = useI18n();
  const markers = buildQuotationListMarkers(row, locale, t);
  const amount = row.current_quotation?.total_amount;
  const tone = quotationStatusTone(row.status);
  const statusLabel = quotationStatusLabel(row.status, t);
  // The version status only earns a mention when it differs from the request
  // status (e.g. "Reviewing" vs the version's "Viewed").
  const secondaryStatus =
    row.current_status && row.current_status !== row.status
      ? quotationStatusLabel(row.current_status, t)
      : null;
  // A closed request no longer has a validity deadline to warn about; the
  // detail page keeps the audit trail.
  const showValidity = !['ACCEPTED', 'REJECTED', 'CANCELLED', 'EXPIRED'].includes(row.status);

  return (
    <Link
      to={`/quotations/${row.id}`}
      className={`group relative flex h-full flex-col overflow-hidden rounded-xl border bg-plate p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-safe:transition-shadow ${
        markers.actionNeeded
          ? 'border-warning/40 hover:shadow-[0_10px_22px_-18px_rgba(212,136,6,0.55)]'
          : 'border-rule hover:shadow-[0_10px_22px_-18px_rgba(15,23,42,0.45)]'
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-[3px] ${
          markers.actionNeeded ? 'bg-warning' : QUOTATION_STATUS_EDGE_CLASSES[tone]
        }`}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
          <p
            className="min-w-0 truncate font-mono text-[11px] font-semibold tracking-tight text-muted"
            title={row.quotation_number}
          >
            {row.quotation_number}
          </p>

          <span className="ml-auto flex flex-none items-center gap-1.5 text-[11px] leading-snug">
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 flex-none rounded-full ${
                markers.actionNeeded ? 'bg-warning' : QUOTATION_STATUS_DOT_CLASSES[tone]
              }`}
            />
            <span className="whitespace-nowrap font-medium text-ink">{statusLabel}</span>
          </span>
        </div>

        {markers.actionNeeded ? (
          <p className="mt-1 text-right text-[10px] font-semibold text-warning">
            {t('actionNeeded')}
          </p>
        ) : null}

        {/* The total is the last thing above the footer, so it shares a
         * baseline across a row even when the cards above carry different
         * amounts of detail. */}
        <div className="mt-auto pt-4">
          {markers.currentVersionLabel || showValidity ? (
            <div className="space-y-0.5 text-[11px] leading-snug">
              {markers.currentVersionLabel ? (
                <p className="truncate text-subtle">
                  {markers.currentVersionLabel}
                  {secondaryStatus ? (
                    <>
                      <span aria-hidden="true" className="px-1 text-line">
                        ·
                      </span>
                      <span className="text-muted">{secondaryStatus}</span>
                    </>
                  ) : null}
                </p>
              ) : null}
              {showValidity && markers.validityLabel ? (
                <p className={markers.expired ? 'font-medium text-muted' : 'text-subtle'}>
                  {markers.validityLabel}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="mt-1.5 flex min-h-[1.65rem] flex-col justify-end">
            {typeof amount === 'number' && Number.isFinite(amount) ? (
              <p className="text-[19px] font-semibold leading-tight tracking-tight text-ink tabular-nums">
                {formatQuotationAmount(amount, t)}
                <span className="ml-1 text-[11px] font-medium text-subtle">{t('mmk')}</span>
              </p>
            ) : (
              <p className="text-sm font-medium leading-tight text-subtle">
                {t('quotationPricePending')}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-rule/80 pt-2.5">
        <p className="min-w-0 truncate text-[11px] text-subtle">
          {formatQuotationDate(row.created_at, locale, t)}
          <span aria-hidden="true" className="px-1">
            ·
          </span>
          {row.item_count} {t(row.item_count === 1 ? 'line' : 'lines')}
        </p>
        <FiArrowRight
          aria-hidden="true"
          className="h-3.5 w-3.5 flex-none text-subtle motion-safe:transition-[color,transform] group-hover:text-primary motion-safe:group-hover:translate-x-0.5"
        />
      </div>
    </Link>
  );
}
