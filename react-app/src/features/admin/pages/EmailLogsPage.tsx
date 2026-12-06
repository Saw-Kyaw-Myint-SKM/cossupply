/**
 * Admin email delivery log and resend page (Task 11).
 *
 * Failed sends keep their stored error so Admin can see what went wrong and
 * resend an eligible email. Resending appends a new log row; the original
 * attempt is never overwritten.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { FiSearch } from 'react-icons/fi';
import { useI18n } from '../../../lib/i18n-context';
import { formatLocalDate } from '../../../lib/localization';
import {
  Alert,
  EmptyState,
  LoadingPanel,
  PageHeader,
  Pagination,
  StatusBadge,
  describeLoadError,
  describeRequestError,
  formatStatusLabel,
  filterSelectClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  smallButtonClass,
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
import {
  listEmailLogs,
  resendEmailLog,
  type EmailLog,
  type EmailLogStatus,
} from '../../notifications/api/emailLogsApi';

const PER_PAGE = 15;

const STATUS_OPTIONS: EmailLogStatus[] = ['SENT', 'FAILED'];

function formatWhen(value: string | null, locale: 'en' | 'my', fallback: string): string {
  return formatLocalDate(value, locale, { dateStyle: 'medium', timeStyle: 'short' }) ?? fallback;
}

export default function AdminEmailLogsPage() {
  const { locale, t } = useI18n();
  const [logs, setLogs] = useState<EmailLog[] | null>(null);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<EmailLogStatus | ''>('FAILED');
  const [search, setSearch] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  useAdminFilterSheet(filtersOpen, () => setFiltersOpen(false));

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadErrorState | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [resendingId, setResendingId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setIsLoading(true);
      setLoadError(null);

      const response = await listEmailLogs({
        page,
        per_page: PER_PAGE,
        status,
        search: searchTerm,
      });

      if (cancelled) return;

      if (response.success && response.data) {
        setLogs(response.data.email_logs);
        setMeta(response.data.meta);
      } else {
        setLoadError(describeLoadError(response, t('emailDeliveryLog'), t));
      }

      setIsLoading(false);
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [page, status, searchTerm, reloadToken]);

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setSearchTerm(search.trim());
  };

  const clearFilters = () => {
    setStatus('');
    setSearch('');
    setSearchTerm('');
    setPage(1);
  };

  const resend = async (log: EmailLog) => {
    setResendingId(log.id);
    setNotice(null);
    setActionError(null);

    const response = await resendEmailLog(log.id);

    setResendingId(null);

    if (response.success && response.data) {
      setNotice(
        t('emailResent', {
          email: response.data.email.recipient_email,
          status: response.data.email.status === 'SENT' ? t('statusSent') : t('statusFailed'),
        }),
      );
      setReloadToken((token) => token + 1);
      return;
    }

    setActionError(describeRequestError(response, t('resendEmailFailed'), t));
  };

  const renderResendAction = (log: EmailLog) =>
    log.resendable ? (
      <button
        type="button"
        onClick={() => void resend(log)}
        disabled={resendingId === log.id}
        className={smallButtonClass}
      >
        {resendingId === log.id ? t('resending') : t('resendEmail')}
      </button>
    ) : (
      <span className="text-xs text-gray-400">{t('notResendable')}</span>
    );

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('emailDeliveryLog')}
        description={t('emailDeliveryDescription')}
      />

      <div className="flex flex-wrap items-center gap-2 lg:hidden">
        <form
          onSubmit={submitSearch}
          className="flex min-w-0 flex-1 items-center gap-2"
          role="search"
          aria-label={t('recipientOrSubject')}
        >
          <input
            id="email-log-search-mobile"
            type="search"
            aria-label={t('recipientOrSubject')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            maxLength={100}
            placeholder={t('emailLogSearchPlaceholder')}
            className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-sm text-ink shadow-sm placeholder:text-subtle focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
          <button
            type="submit"
            aria-label={t('search')}
            className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-primary text-white shadow-sm hover:bg-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <FiSearch aria-hidden="true" className="h-4 w-4" />
          </button>
        </form>
        <AdminFilterButton
          activeCount={[status, searchTerm].filter(Boolean).length}
          onClick={() => setFiltersOpen(true)}
        />
      </div>

      <AdminFilterBackdrop open={filtersOpen} onClose={() => setFiltersOpen(false)} />

      <div
        className={adminFilterSheetClass(
          filtersOpen,
          'flex flex-wrap items-end gap-3 rounded-lg border border-rule bg-plate p-4',
          'lg:flex',
        )}
      >
        <AdminFilterSheetHandle />
        <div>
          <label htmlFor="email-log-status" className="block text-sm font-medium text-ink">
            {t('status')}
          </label>
          <select
            id="email-log-status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as EmailLogStatus | '');
              setPage(1);
            }}
            className={`${filterSelectClass} mt-1 w-full sm:w-48`}
          >
            <option value="">{t('allStatuses')}</option>
            {STATUS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option === 'SENT' ? t('statusSent') : t('statusFailed')}
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={submitSearch} className="flex flex-1 flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1">
            <label htmlFor="email-log-search" className="block text-sm font-medium text-ink">
              {t('recipientOrSubject')}
            </label>
            <input
              id="email-log-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              maxLength={100}
              className={`${inputClass(false)} mt-1`}
              placeholder={t('emailLogSearchPlaceholder')}
            />
          </div>
          <button type="submit" className={primaryButtonClass}>
            {t('search')}
          </button>
          {searchTerm ? (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSearchTerm('');
                setPage(1);
              }}
              className={secondaryButtonClass}
            >
              {t('clearFilters')}
            </button>
          ) : null}
        </form>
        <AdminFilterSheetFooter
          onClose={() => setFiltersOpen(false)}
          onClear={clearFilters}
          activeCount={[status, searchTerm].filter(Boolean).length}
        />
      </div>

      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {actionError ? <Alert>{actionError}</Alert> : null}

      {isLoading && logs === null ? <LoadingPanel label={t('loadingEmailLog')} /> : null}

      {loadError ? (
        <Alert>
          <p>{loadError.message}</p>
          {loadError.needsLogin ? null : (
            <button
              type="button"
              onClick={() => setReloadToken((token) => token + 1)}
              className={`${secondaryButtonClass} mt-3`}
            >
              {t('tryAgain')}
            </button>
          )}
        </Alert>
      ) : null}

      {!isLoading && !loadError && logs !== null && logs.length === 0 ? (
        <EmptyState
          title={t('noEmailAttempts')}
          hint={t('emailEmptyHint')}
        />
      ) : null}

      {logs !== null && logs.length > 0 ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-sm">
          <div className="hidden lg:block">
            <div className="overflow-x-auto">
              <table className="admin-table min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">{t('recipient')}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t('email')}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t('status')}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t('attempted')}</th>
                  <th scope="col" className="w-28 px-4 py-3 text-right font-medium">{t('action')}</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className="align-top">
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{log.recipient_email}</p>
                      <p className="text-xs text-gray-500">
                        {formatStatusLabel(log.related_type.split('\\').pop() ?? log.related_type)}{' '}
                        #{log.related_id}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-ink">{log.subject}</p>
                      <p className="text-xs text-gray-500">{formatStatusLabel(log.email_type)}</p>
                      {log.error_message ? (
                        <p className="mt-1 max-w-md text-xs text-red-700">{log.error_message}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={log.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600">{formatWhen(log.created_at, locale, t('noData'))}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right align-middle">
                      <TableActions
                        label={`${t('resendEmail')} ${log.recipient_email}`}
                        primary={
                          log.resendable ? (
                            <button
                              type="button"
                              onClick={() => void resend(log)}
                              disabled={resendingId === log.id}
                              className={smallButtonClass}
                            >
                              {resendingId === log.id ? t('resending') : t('resendEmail')}
                            </button>
                          ) : (
                            <span className="text-xs text-gray-400">{t('notResendable')}</span>
                          )
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>

          <MobileRecordList label={t('emailDeliveryLog')}>
            {logs.map((log) => (
              <MobileRecordCard
                key={log.id}
                title={log.recipient_email}
                subtitle={
                  <>
                    {formatStatusLabel(log.related_type.split('\\').pop() ?? log.related_type)} #
                    {log.related_id}
                  </>
                }
                badges={<StatusBadge status={log.status} />}
                meta={[
                  { label: t('email'), value: log.subject },
                  { label: t('type'), value: formatStatusLabel(log.email_type) },
                  { label: t('attempted'), value: formatWhen(log.created_at, locale, t('noData')) },
                  ...(log.error_message
                    ? [
                        {
                          label: 'Error',
                          value: <span className="text-red-700">{log.error_message}</span>,
                        },
                      ]
                    : []),
                ]}
                footer={renderResendAction(log)}
              />
            ))}
          </MobileRecordList>

          {meta ? <Pagination meta={meta} onPage={setPage} disabled={isLoading} /> : null}
        </div>
      ) : null}
    </div>
  );
}
