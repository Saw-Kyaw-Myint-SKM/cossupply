/**
 * Admin quotation queue (Task 07).
 *
 * Status, assignment and text filters all run server-side. The queue is the
 * entry point to request processing: supplier contact, draft versions, PDFs
 * and email delivery all live on the detail page.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { FiEye, FiSearch } from 'react-icons/fi';
import {
  Alert,
  EmptyState,
  LoadingPanel,
  PageHeader,
  Pagination,
  StatusBadge,
  describeLoadError,
  formatStatusLabel,
  filterSelectClass,
  inputClass,
  linkClass,
  primaryButtonClass,
  secondaryButtonClass,
  type LoadErrorState,
} from '../../../components/catalog-ui/CatalogUi';
import { TableActions } from '../../../components/ui/TableActions';
import { MobileRecordCard, MobileRecordList } from '../../../components/admin-ui/MobileRecordList';
import {
  AdminFilterBackdrop,
  AdminFilterButton,
  AdminFilterSheetFooter,
  AdminFilterSheetHandle,
  adminFilterSheetClass,
  useAdminFilterSheet,
} from '../../../components/admin-ui/AdminFilterDialog';
import type { PaginationMeta } from '../../../api/query';
import { useAuth } from '../../../lib/auth-context';
import { useI18n } from '../../../lib/i18n-context';
import {
  QUOTATION_REQUEST_STATUSES,
  listAdminQuotationRequests,
  type AdminQuotationRequestSummary,
  type QuotationIntakeChannel,
  type QuotationRequestStatus,
} from '../api/quotationAdminApi';

const PER_PAGE = 15;

const iconLinkClass =
  'inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 motion-safe:transition-colors';

type AssignmentFilter = '' | 'unassigned' | 'mine';

export default function QuotationRequestListPage({
  intake = '',
}: {
  /** When set, the queue is locked to one intake channel (Excel page). */
  intake?: QuotationIntakeChannel | '';
}) {
  const { admin } = useAuth();
  const { t } = useI18n();
  const isExcelPage = intake === 'excel';

  const [requests, setRequests] = useState<AdminQuotationRequestSummary[] | null>(null);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadErrorState | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<QuotationRequestStatus | ''>('');
  const [assignment, setAssignment] = useState<AssignmentFilter>('');
  const [needsReviewOnly, setNeedsReviewOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useAdminFilterSheet(filtersOpen, () => setFiltersOpen(false));

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setLoadError(null);

      const response = await listAdminQuotationRequests({
        page,
        per_page: PER_PAGE,
        status: status || undefined,
        intake: intake || undefined,
        needs_review: needsReviewOnly || undefined,
        search: search || undefined,
        assigned_admin_id:
          assignment === 'mine' && admin ? admin.id : undefined,
        unassigned: assignment === 'unassigned',
      });

      if (cancelled) return;

      if (response.success && response.data) {
        setRequests(response.data.quotation_requests);
        setMeta(response.data.meta);

        if (
          response.data.quotation_requests.length === 0 &&
          page > 1 &&
          response.data.meta.last_page < page
        ) {
          setPage(Math.max(response.data.meta.last_page, 1));
        }
      } else {
        setLoadError(describeLoadError(response, 'the quotation queue'));
      }

      setLoading(false);
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [page, status, intake, needsReviewOnly, assignment, search, admin, reloadToken]);

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const clearFilters = () => {
    setSearchInput('');
    setSearch('');
    setStatus('');
    setAssignment('');
    setNeedsReviewOnly(false);
    setPage(1);
  };

  const hasFilters =
    search !== '' || status !== '' || assignment !== '' || needsReviewOnly;

  return (
    <div className="space-y-6">
      <PageHeader
        title={isExcelPage ? t('excelUploads') : 'Quotation requests'}
        description={
          isExcelPage
            ? t('excelUploadsDescription')
            : 'Process customer requests, contact suppliers, and send versioned final quotations.'
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            {isExcelPage ? (
              <Link to="/admin/quotation-requests" className={secondaryButtonClass}>
                {t('quotations')}
              </Link>
            ) : (
              <Link to="/admin/quotation-requests/new" className={primaryButtonClass}>
                New quotation request
              </Link>
            )}
            <Link to="/admin/dashboard" className={secondaryButtonClass}>
              Admin dashboard
            </Link>
          </div>
        }
      />

      {loadError ? (
        <Alert tone="error">
          <p>{loadError.message}</p>
          {loadError.needsLogin ? (
            <Link to="/admin/login" className={`${linkClass} mt-2`}>
              Sign in again
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setReloadToken((token) => token + 1)}
              className={`${secondaryButtonClass} mt-3`}
            >
              Try again
            </button>
          )}
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 lg:hidden">
        <form
          onSubmit={submitSearch}
          className="flex min-w-0 flex-1 items-center gap-2"
          role="search"
          aria-label="Search quotation requests"
        >
          <input
            id="quotation-search-mobile"
            type="search"
            aria-label="Search quotation requests"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Number, customer, phone, email, file"
            maxLength={100}
            className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-sm text-ink shadow-sm placeholder:text-subtle focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
          <button
            type="submit"
            aria-label="Search"
            className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-primary text-white shadow-sm hover:bg-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <FiSearch aria-hidden="true" className="h-4 w-4" />
          </button>
        </form>
        <AdminFilterButton
          activeCount={[search, status, assignment, needsReviewOnly].filter(Boolean).length}
          onClick={() => setFiltersOpen(true)}
        />
      </div>

      <AdminFilterBackdrop open={filtersOpen} onClose={() => setFiltersOpen(false)} />

      <section className={adminFilterSheetClass(filtersOpen, 'rounded-lg border border-rule bg-plate p-4')}>
        <AdminFilterSheetHandle />
        <form onSubmit={submitSearch} className="grid gap-3 md:grid-cols-[minmax(0,1fr)_180px_180px_auto]">
          <div>
            <label htmlFor="quotation-search" className="block text-sm font-medium text-gray-900">
              Search
            </label>
            <input
              id="quotation-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Number, customer, phone, email, file"
              maxLength={100}
              className={`${inputClass(false)} mt-1`}
            />
          </div>

          <div>
            <label htmlFor="quotation-status" className="block text-sm font-medium text-gray-900">
              Status
            </label>
            <select
              id="quotation-status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as QuotationRequestStatus | '');
                setPage(1);
              }}
              className={`${filterSelectClass} mt-1`}
            >
              <option value="">All statuses</option>
              {QUOTATION_REQUEST_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {formatStatusLabel(value)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="quotation-assignment" className="block text-sm font-medium text-gray-900">
              Assignment
            </label>
            <select
              id="quotation-assignment"
              value={assignment}
              onChange={(event) => {
                setAssignment(event.target.value as AssignmentFilter);
                setPage(1);
              }}
              className={`${filterSelectClass} mt-1`}
            >
              <option value="">Everyone</option>
              <option value="unassigned">Unassigned</option>
              <option value="mine">Assigned to me</option>
            </select>
          </div>

          {isExcelPage ? (
            <div className="flex items-end">
              <label className="flex min-h-10 items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={needsReviewOnly}
                  onChange={(event) => {
                    setNeedsReviewOnly(event.target.checked);
                    setPage(1);
                  }}
                  className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-accent"
                />
                {t('needsCatalogReview')}
              </label>
            </div>
          ) : null}

          <div className="flex items-end gap-2">
            <button type="submit" className={primaryButtonClass}>
              Filter
            </button>
            {hasFilters ? (
              <button type="button" onClick={clearFilters} className={secondaryButtonClass}>
                Clear
              </button>
            ) : null}
          </div>
        </form>
        <AdminFilterSheetFooter
          onClose={() => setFiltersOpen(false)}
          onClear={clearFilters}
          activeCount={[search, status, assignment, needsReviewOnly].filter(Boolean).length}
        />
      </section>

      {loading ? (
        <LoadingPanel label="Loading quotation requests" />
      ) : requests && requests.length === 0 ? (
        <EmptyState
          title={
            hasFilters
              ? 'No requests match these filters'
              : isExcelPage
                ? t('excelNoUploads')
                : 'No quotation requests yet'
          }
          hint={
            hasFilters
              ? 'Try a different status, assignment, or search term.'
              : isExcelPage
                ? t('excelNoUploadsHint')
                : 'Customer requests and admin-compiled requests will appear here.'
          }
        />
      ) : requests ? (
        <section className="overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-sm">
          <div className="hidden lg:block">
            <div className="overflow-x-auto">
              <table className="admin-table min-w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-4 py-3">Number</th>
                    <th className="px-4 py-3">Customer</th>
                    {isExcelPage ? <th className="px-4 py-3">{t('excelFile')}</th> : null}
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Items</th>
                    {isExcelPage ? <th className="px-4 py-3">{t('excelRows')}</th> : null}
                    {isExcelPage ? <th className="px-4 py-3">{t('review')}</th> : null}
                    <th className="px-4 py-3">Assigned</th>
                    <th className="px-4 py-3">Received</th>
                    <th className="w-24 px-4 py-3 text-right">Open</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((request) => (
                    <tr key={request.id} className="align-top">
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">
                        {request.quotation_number}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">{request.customer_name}</p>
                        {request.company_name ? (
                          <p className="text-xs text-gray-500">{request.company_name}</p>
                        ) : null}
                        <p className="text-xs text-gray-500">{request.phone}</p>
                        {request.source === 'admin' ? (
                          <p className="mt-1 inline-flex rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-primary">
                            Admin-created
                          </p>
                        ) : null}
                        {request.intake_channel === 'excel' ? (
                          <p className="mt-1 inline-flex rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800 ring-1 ring-inset ring-sky-200">
                            {t('excelUploadSourceBadge')}
                          </p>
                        ) : null}
                        {request.import_data_deleted ? (
                          <p className="mt-1 inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                            {t('excelUploadDataDeleted')}
                          </p>
                        ) : null}
                      </td>
                      {isExcelPage ? (
                        <td className="max-w-56 px-4 py-3 text-gray-700">
                          <span className="block break-words">
                            {request.source_file_name ?? '—'}
                          </span>
                          {request.import_data_deleted ? (
                            <span className="mt-1 block text-[11px] text-amber-800">
                              {t('excelUploadDataDeleted')}
                            </span>
                          ) : null}
                        </td>
                      ) : null}
                      <td className="px-4 py-3">
                        <StatusBadge status={request.status} />
                      </td>
                      <td className="px-4 py-3 tabular-nums text-gray-700">
                        {request.item_count ?? 0}
                      </td>
                      {isExcelPage ? (
                        <td className="px-4 py-3 text-gray-700">
                          {request.import?.accepted_row_count ?? '—'}
                          <span className="text-xs text-gray-500">
                            {' / '}
                            {request.import?.parsed_row_count ?? request.import_row_count ?? '—'}
                          </span>
                        </td>
                      ) : null}
                      {isExcelPage ? (
                        <td className="px-4 py-3">
                          {request.unmatched_item_count > 0 ? (
                            <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                              {t('needsReviewCount', { count: request.unmatched_item_count })}
                            </span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                      ) : null}
                      <td className="px-4 py-3 text-gray-700">
                        {request.assigned_admin?.name ?? (
                          <span className="text-amber-800">Unassigned</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-gray-500">
                        {new Date(request.created_at).toLocaleDateString()}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right align-middle">
                        <TableActions
                          label={`Open ${request.quotation_number}`}
                          primary={
                            <Link
                              to={`/admin/quotation-requests/${request.id}`}
                              className={iconLinkClass}
                              aria-label={`Open ${request.quotation_number}`}
                              title={`Open ${request.quotation_number}`}
                            >
                              <FiEye aria-hidden="true" className="h-4 w-4" />
                            </Link>
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <MobileRecordList label="Quotation request queue">
            {requests.map((request) => (
              <MobileRecordCard
                key={request.id}
                title={
                  <Link
                    to={`/admin/quotation-requests/${request.id}`}
                    className="font-mono tabular-nums text-ink hover:text-accent"
                  >
                    {request.quotation_number}
                  </Link>
                }
                subtitle={
                  <>
                    <span className="block text-gray-700">{request.customer_name}</span>
                    {request.company_name ? <span className="block">{request.company_name}</span> : null}
                    <span className="block">{request.phone}</span>
                    {request.source === 'admin' ? (
                      <span className="mt-1 inline-flex rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-primary">
                        Admin-created
                      </span>
                    ) : null}
                    {request.intake_channel === 'excel' ? (
                      <span className="mt-1 inline-flex rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800 ring-1 ring-inset ring-sky-200">
                        {t('excelUploadSourceBadge')}
                      </span>
                    ) : null}
                    {isExcelPage && request.source_file_name ? (
                      <span className="block break-words text-gray-700">
                        {request.source_file_name}
                      </span>
                    ) : null}
                    {request.import_data_deleted ? (
                      <span className="mt-1 inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                        {t('excelUploadDataDeleted')}
                      </span>
                    ) : null}
                    {request.unmatched_item_count > 0 ? (
                      <span className="mt-1 inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                        {t('needsReviewCount', { count: request.unmatched_item_count })}
                      </span>
                    ) : null}
                  </>
                }
                badges={<StatusBadge status={request.status} />}
                meta={[
                  { label: 'Items', value: request.item_count ?? 0 },
                  ...(isExcelPage
                    ? [{
                        label: t('excelRows'),
                        value: `${request.import?.accepted_row_count ?? '—'} / ${
                          request.import?.parsed_row_count ?? request.import_row_count ?? '—'
                        }`,
                      }]
                    : []),
                  ...(isExcelPage
                    ? [{
                        label: t('review'),
                        value: request.unmatched_item_count > 0
                          ? t('needsReviewCount', { count: request.unmatched_item_count })
                          : '—',
                      }]
                    : []),
                  {
                    label: 'Assigned',
                    value: request.assigned_admin?.name ?? (
                      <span className="text-amber-800">Unassigned</span>
                    ),
                  },
                  { label: 'Received', value: new Date(request.created_at).toLocaleDateString() },
                ]}
                footer={
                  <Link
                    to={`/admin/quotation-requests/${request.id}`}
                    className={secondaryButtonClass}
                  >
                    Open request
                  </Link>
                }
              />
            ))}
          </MobileRecordList>

          {meta ? (
            <Pagination meta={meta} onPage={setPage} disabled={loading} />
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
