/**
 * Admin quotation queue (Task 07).
 *
 * Status, assignment and text filters all run server-side. The queue is the
 * entry point to request processing: supplier contact, draft versions, PDFs
 * and email delivery all live on the detail page.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { FiEye } from 'react-icons/fi';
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
import type { PaginationMeta } from '../../../api/query';
import { useAuth } from '../../../lib/auth-context';
import {
  QUOTATION_REQUEST_STATUSES,
  listAdminQuotationRequests,
  type AdminQuotationRequestSummary,
  type QuotationRequestStatus,
} from '../api/quotationAdminApi';

const PER_PAGE = 15;

const iconLinkClass =
  'inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 motion-safe:transition-colors';

type AssignmentFilter = '' | 'unassigned' | 'mine';

export default function QuotationRequestListPage() {
  const { admin } = useAuth();

  const [requests, setRequests] = useState<AdminQuotationRequestSummary[] | null>(null);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadErrorState | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<QuotationRequestStatus | ''>('');
  const [assignment, setAssignment] = useState<AssignmentFilter>('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setLoadError(null);

      const response = await listAdminQuotationRequests({
        page,
        per_page: PER_PAGE,
        status: status || undefined,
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
  }, [page, status, assignment, search, admin, reloadToken]);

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
    setPage(1);
  };

  const hasFilters = search !== '' || status !== '' || assignment !== '';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quotation requests"
        description="Process customer requests, contact suppliers, and send versioned final quotations."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/admin/quotation-requests/new" className={primaryButtonClass}>
              New quotation request
            </Link>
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

      <section className="rounded-lg border border-rule bg-plate p-4">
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
              placeholder="Number, customer, phone, email"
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
      </section>

      {loading ? (
        <LoadingPanel label="Loading quotation requests" />
      ) : requests && requests.length === 0 ? (
        <EmptyState
          title={hasFilters ? 'No requests match these filters' : 'No quotation requests yet'}
          hint={
            hasFilters
              ? 'Try a different status, assignment, or search term.'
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
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Items</th>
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
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={request.status} />
                      </td>
                      <td className="px-4 py-3 tabular-nums text-gray-700">
                        {request.item_count ?? 0}
                      </td>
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
                  </>
                }
                badges={<StatusBadge status={request.status} />}
                meta={[
                  { label: 'Items', value: request.item_count ?? 0 },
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
