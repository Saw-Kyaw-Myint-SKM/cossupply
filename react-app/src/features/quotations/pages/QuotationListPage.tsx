/**
 * My Quotations list (Tasks 06 and 08).
 *
 * Paginated list of the authenticated customer's quotation requests. Each row
 * links to `/quotations/{id}`. Task 08 adds the current version/status,
 * validity, expiry, and an "Action needed" hint for a sent-but-unreviewed
 * current quotation. Status and submission-date filters narrow the page
 * server-side so the pagination meta stays truthful. Loading / empty /
 * permission-error states stay the same as every other list (Definition of
 * Done).
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiFilter, FiX } from 'react-icons/fi';
import { listQuotationRequests, type QuotationRequestSummary } from '../api/quotationsApi';
import QuotationSummaryCard from '../components/QuotationSummaryCard';
import {
  EmptyState,
  LoadingPanel,
  PageHeader,
  Pagination,
  describeCustomerLoadError,
  linkClass,
  primaryButtonClass,
  type LoadErrorState,
} from '../../../components/catalog-ui/CatalogUi';
import {
  FILTER_CLEAR_CLASS,
  FILTER_FIELD_CLASS,
  FILTER_LABEL_CLASS,
  FilterBar,
  FilterSheet,
  FilterTriggerButton,
} from '../../../components/catalog-ui/FilterSheet';
import { QUOTATION_REQUEST_STATUSES, quotationStatusLabel } from '../lib/quotationView';
import { useI18n } from '../../../lib/i18n-context';
import type { PaginationMeta } from '../../../api/query';

const PER_PAGE = 10;

export default function QuotationListPage() {
  const { t } = useI18n();
  const [requests, setRequests] = useState<QuotationRequestSummary[] | null>(null);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadErrorState | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [page, setPage] = useState(1);

  const [statusFilter, setStatusFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const hasFilters = statusFilter !== '' || dateFrom !== '' || dateTo !== '';
  const activeFilterCount =
    (statusFilter ? 1 : 0) + (dateFrom ? 1 : 0) + (dateTo ? 1 : 0);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setIsLoading(true);
      setLoadError(null);

      const response = await listQuotationRequests({
        page,
        per_page: PER_PAGE,
        status: statusFilter || undefined,
        from: dateFrom || undefined,
        to: dateTo || undefined,
      });

      if (cancelled) return;

      if (response.success && response.data) {
        setRequests(response.data.quotation_requests);
        setMeta(response.data.meta);
      } else {
        setLoadError(describeCustomerLoadError(response, t('quotationLoadSubject')));
      }

      setIsLoading(false);
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [page, reloadToken, t, statusFilter, dateFrom, dateTo]);

  const clearFilters = () => {
    setStatusFilter('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const header = (
    <PageHeader
      title={t('myQuotations')}
      description={t('quotationsDescription')}
    />
  );

  const filterFields = (idPrefix: string) => (
    <>
      <div className="flex w-full flex-col gap-0.5 sm:w-auto sm:min-w-[11rem]">
        <label htmlFor={`${idPrefix}-status`} className={FILTER_LABEL_CLASS}>
          <span className="inline-flex items-center gap-1.5">
            <FiFilter aria-hidden="true" className="h-3 w-3" />
            {t('status')}
          </span>
        </label>
        <select
          id={`${idPrefix}-status`}
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value);
            setPage(1);
          }}
          className={`${FILTER_FIELD_CLASS} pr-8`}
        >
          <option value="">{t('allStatuses')}</option>
          {QUOTATION_REQUEST_STATUSES.map((status) => (
            <option key={status} value={status}>
              {quotationStatusLabel(status, t)}
            </option>
          ))}
        </select>
      </div>

      <div className="flex w-full flex-col gap-0.5 sm:w-auto">
        <label htmlFor={`${idPrefix}-from`} className={FILTER_LABEL_CLASS}>
          {t('dateFrom')}
        </label>
        <input
          id={`${idPrefix}-from`}
          type="date"
          value={dateFrom}
          max={dateTo || undefined}
          onChange={(event) => {
            setDateFrom(event.target.value);
            setPage(1);
          }}
          className={FILTER_FIELD_CLASS}
        />
      </div>

      <div className="flex w-full flex-col gap-0.5 sm:w-auto">
        <label htmlFor={`${idPrefix}-to`} className={FILTER_LABEL_CLASS}>
          {t('dateTo')}
        </label>
        <input
          id={`${idPrefix}-to`}
          type="date"
          value={dateTo}
          min={dateFrom || undefined}
          onChange={(event) => {
            setDateTo(event.target.value);
            setPage(1);
          }}
          className={FILTER_FIELD_CLASS}
        />
      </div>
    </>
  );

  const filters = (
    <>
      <FilterBar>
        {/* Phones keep the toolbar to one button; the fields open as a sheet. */}
        <div className="sm:hidden">
          <FilterTriggerButton
            activeCount={activeFilterCount}
            isOpen={isFilterOpen}
            onClick={() => setIsFilterOpen(true)}
          />
        </div>

        {/* Tablet and up keep the inline row. */}
        <div className="hidden flex-wrap items-end gap-x-2.5 gap-y-2 sm:flex">
          {filterFields('quotation')}
          {hasFilters ? (
            <button type="button" onClick={clearFilters} className={FILTER_CLEAR_CLASS}>
              <FiX aria-hidden="true" className="h-3.5 w-3.5" />
              {t('clearFilters')}
            </button>
          ) : null}
        </div>
      </FilterBar>

      <FilterSheet
        open={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        onClear={clearFilters}
        clearDisabled={!hasFilters}
      >
        {filterFields('quotation-sheet')}
      </FilterSheet>
    </>
  );

  // Permission problems (expired customer token) get the retry-or-login panel.
  if (loadError && (loadError.needsLogin || requests === null)) {
    return (
      <div className="space-y-6">
        {header}
        <div className="rounded-lg border border-red-200 bg-red-50 p-6" role="alert">
          <h2 className="text-lg font-semibold text-red-800">{t('quotationsUnavailable')}</h2>
          <p className="mt-1 text-sm text-red-700">{loadError.message}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setReloadToken((token) => token + 1)}
              className={primaryButtonClass}
            >
              {t('tryAgain')}
            </button>
            {loadError.needsLogin ? (
              <Link to="/login" className={linkClass}>
                {t('goToLogin')}
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  if (isLoading && requests === null) {
    return (
      <div className="space-y-6">
        {header}
        <LoadingPanel label={t('loadingQuotations')} />
      </div>
    );
  }

  const rows = requests ?? [];

  if (rows.length === 0) {
    return (
      <div className="space-y-6">
        {header}
        {filters}
        <EmptyState
          title={hasFilters ? t('noQuotationMatches') : t('noQuotationRequests')}
          hint={hasFilters ? t('noQuotationMatchesHint') : t('noQuotationRequestsHint')}
        />
        {hasFilters ? null : (
          <div className="text-center">
            <Link to="/cart" className={`${primaryButtonClass} inline-block`}>
              {t('openOrderList')}
            </Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}
      {filters}

      {isLoading && rows.length > 0 ? (
        <p className="px-1 text-xs text-gray-500" aria-live="polite">
          {t('refreshing')}
        </p>
      ) : null}

      <section
        className="space-y-4"
        aria-busy={isLoading}
        aria-label={t('quotationRequests')}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {rows.map((row) => (
            <QuotationSummaryCard key={row.id} row={row} />
          ))}
        </div>

        {meta && meta.last_page > 1 ? (
          <div className="overflow-hidden rounded-2xl border border-rule bg-white">
            <Pagination meta={meta} onPage={setPage} disabled={isLoading} />
          </div>
        ) : null}
      </section>
    </div>
  );
}
