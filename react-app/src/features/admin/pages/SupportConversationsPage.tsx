/**
 * Admin AI support conversations (Task 17).
 *
 * Read-only list (the API has no reply/write action) with the same usage
 * counters the public widget enforces, so an admin can see when the daily or
 * monthly cap is close.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiMessageSquare } from 'react-icons/fi';
import { useI18n } from '../../../lib/i18n-context';
import { formatLocalDate } from '../../../lib/localization';
import {
  Alert,
  EmptyState,
  LoadingPanel,
  PageHeader,
  Pagination,
  describeLoadError,
  formatStatusLabel,
  inputClass,
  type LoadErrorState,
} from '../../../components/catalog-ui/CatalogUi';
import { MobileRecordCard, MobileRecordList } from '../../../components/admin-ui/MobileRecordList';
import {
  AdminFilterBackdrop,
  AdminFilterButton,
  AdminFilterChip,
  AdminFilterSheetFooter,
  AdminFilterSheetHandle,
  adminFilterSheetClass,
  useAdminFilterSheet,
} from '../../../components/admin-ui/AdminFilterDialog';
import type { PaginationMeta } from '../../../api/query';
import {
  formatTokenCount,
  formatUsdFromMicro,
  getSupportUsage,
  listSupportConversations,
  type SupportConversationSummary,
  type SupportUsage,
} from '../api/supportAdminApi';

const PER_PAGE = 20;

function when(value: string | null, locale: 'en' | 'my', fallback: string): string {
  return formatLocalDate(value, locale, { dateStyle: 'medium', timeStyle: 'short' }) ?? fallback;
}

function UsageStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-subtle">{label}</dt>
      <dd className="mt-1 text-lg font-semibold text-ink">{value}</dd>
    </div>
  );
}

export default function AdminSupportConversationsPage() {
  const { locale, t } = useI18n();

  const [conversations, setConversations] = useState<SupportConversationSummary[] | null>(null);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [usage, setUsage] = useState<SupportUsage | null>(null);

  const [page, setPage] = useState(1);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadErrorState | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useAdminFilterSheet(filtersOpen, () => setFiltersOpen(false));

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setIsLoading(true);
      setLoadError(null);

      const [listResponse, usageResponse] = await Promise.all([
        listSupportConversations({
          page,
          per_page: PER_PAGE,
          date_from: from || undefined,
          date_to: to || undefined,
        }),
        getSupportUsage(),
      ]);

      if (cancelled) return;

      if (listResponse.success && listResponse.data) {
        setConversations(listResponse.data.conversations);
        setMeta(listResponse.data.meta);
      } else {
        setLoadError(describeLoadError(listResponse, t('aiChat'), t));
      }

      if (usageResponse.success && usageResponse.data) {
        setUsage(usageResponse.data);
      }

      setIsLoading(false);
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [page, from, to, reloadToken]);

  const clearFilters = () => {
    setFrom('');
    setTo('');
    setPage(1);
  };

  const hasFilters = from !== '' || to !== '';

  return (
    <div>
      <PageHeader title={t('aiChat')} description={t('aiChatDescription')} />

      {usage ? (
        <div className="mb-6 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-rule bg-white px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-subtle">
                {t('aiChatUsageToday')}
              </p>
              <p className="mt-1 text-lg font-semibold text-ink">
                {usage.today.calls} / {usage.daily_limit}
              </p>
              <p className="mt-0.5 text-[11px] text-subtle">
                {formatTokenCount(usage.today.total_tokens)} {t('aiChatTokens')}
              </p>
            </div>
            <div className="rounded-2xl border border-rule bg-white px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-subtle">
                {t('aiChatUsageMonth')}
              </p>
              <p className="mt-1 text-lg font-semibold text-ink">
                {formatUsdFromMicro(usage.month.cost_micro_usd)}
              </p>
              <p className="mt-0.5 text-[11px] text-subtle">
                {formatTokenCount(usage.month.total_tokens)} {t('aiChatTokens')}
              </p>
            </div>
            <div className="rounded-2xl border border-rule bg-white px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-subtle">
                {t('aiChatBudget')}
              </p>
              <p className="mt-1 text-lg font-semibold text-ink">
                {formatUsdFromMicro(usage.budget_micro_usd)}
              </p>
              <p className="mt-0.5 text-[11px] text-subtle">
                {usage.remaining_today} {t('aiChatMessagesLeftShort')}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-rule bg-white p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm font-semibold text-ink">{t('aiChatTotalUsage')}</p>
              {usage.all_time.since ? (
                <p className="text-[11px] text-subtle">
                  {t('aiChatUsageSince')} {usage.all_time.since}
                </p>
              ) : null}
            </div>

            <dl className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <UsageStat label={t('aiChatTotalCalls')} value={formatTokenCount(usage.all_time.calls)} />
              <UsageStat label={t('aiChatTotalTokens')} value={formatTokenCount(usage.all_time.total_tokens)} />
              <UsageStat label={t('aiChatInputTokens')} value={formatTokenCount(usage.all_time.input_tokens)} />
              <UsageStat label={t('aiChatOutputTokens')} value={formatTokenCount(usage.all_time.output_tokens)} />
              <UsageStat label={t('aiChatTotalCost')} value={formatUsdFromMicro(usage.all_time.cost_micro_usd)} />
            </dl>

            {usage.all_time.legacy_cost_micro_usd > 0 ? (
              <p className="mt-3 text-[11px] leading-relaxed text-subtle">
                {t('aiChatUsageLegacyNote', {
                  amount: formatUsdFromMicro(usage.all_time.legacy_cost_micro_usd),
                })}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center gap-2 lg:hidden">
        <AdminFilterButton
          activeCount={[from, to].filter(Boolean).length}
          onClick={() => setFiltersOpen(true)}
        />
        {hasFilters ? (
          <button
            type="button"
            onClick={clearFilters}
            className="rounded-lg px-2 py-2 text-sm font-medium text-muted hover:bg-white/70 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
          >
            {t('clearFilters')}
          </button>
        ) : null}

        {from || to ? (
          <div className="flex flex-wrap gap-1.5">
            {from ? (
              <AdminFilterChip
                label={`${t('aiChatFrom')}: ${from}`}
                onRemove={() => {
                  setFrom('');
                  setPage(1);
                }}
              />
            ) : null}
            {to ? (
              <AdminFilterChip
                label={`${t('aiChatTo')}: ${to}`}
                onRemove={() => {
                  setTo('');
                  setPage(1);
                }}
              />
            ) : null}
          </div>
        ) : null}

        {conversations ? (
          <p className="ml-auto text-sm text-muted" aria-live="polite">
            <span className="font-semibold tabular-nums text-ink">{conversations.length}</span>{' '}
            {t('aiChatConversations')}
          </p>
        ) : null}
      </div>

      <AdminFilterBackdrop open={filtersOpen} onClose={() => setFiltersOpen(false)} />

      <section
        className={adminFilterSheetClass(
          filtersOpen,
          'mb-4 rounded-2xl border border-white/80 bg-white/85 p-4 shadow-sm backdrop-blur-sm',
        )}
      >
        <AdminFilterSheetHandle />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">{t('adminFilters')}</h2>
          {conversations ? (
            <p className="text-sm text-muted" aria-live="polite">
              <span className="font-semibold tabular-nums text-ink">{conversations.length}</span>{' '}
              {t('aiChatConversations')}
            </p>
          ) : null}
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ai-chat-from" className="mb-1 block text-xs font-medium text-muted">
              {t('aiChatFrom')}
            </label>
            <input
              id="ai-chat-from"
              type="date"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(1);
              }}
              className={inputClass(false)}
            />
          </div>
          <div>
            <label htmlFor="ai-chat-to" className="mb-1 block text-xs font-medium text-muted">
              {t('aiChatTo')}
            </label>
            <input
              id="ai-chat-to"
              type="date"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
                setPage(1);
              }}
              className={inputClass(false)}
            />
          </div>
        </div>
        <AdminFilterSheetFooter
          onClose={() => setFiltersOpen(false)}
          onClear={clearFilters}
          activeCount={[from, to].filter(Boolean).length}
        />
      </section>

      {loadError ? (
        <Alert tone="error">
          {loadError.message}{' '}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => setReloadToken((value) => value + 1)}
          >
            {t('tryAgain')}
          </button>
        </Alert>
      ) : null}

      {isLoading ? <LoadingPanel label={t('loading')} /> : null}

      {!isLoading && !loadError && conversations !== null && conversations.length === 0 ? (
        <EmptyState title={t('aiChatNoConversations')} hint={t('aiChatNoConversationsHint')} />
      ) : null}

      {!isLoading && !loadError && conversations !== null && conversations.length > 0 ? (
        <div className="overflow-hidden rounded-2xl border border-rule bg-white">
          <table className="hidden w-full text-left text-sm lg:table">
            <thead className="border-b border-rule bg-slate-50 text-xs uppercase tracking-wide text-subtle">
              <tr>
                <th className="px-4 py-3">{t('aiChatCustomer')}</th>
                <th className="px-4 py-3">{t('aiChatMessagesCount')}</th>
                <th className="px-4 py-3">{t('aiChatLastActivity')}</th>
                <th className="px-4 py-3">{t('aiChatOutcome')}</th>
                <th className="px-4 py-3">{t('aiChatHandoff')}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {conversations.map((conversation) => (
                <tr key={conversation.id}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink">
                      {conversation.customer?.name ?? t('aiChatGuest')}
                    </div>
                    <div className="text-xs text-subtle">
                      {conversation.customer?.phone ?? conversation.ip_address ?? t('aiChatAnonymous')}
                    </div>
                  </td>
                  <td className="px-4 py-3">{conversation.message_count}</td>
                  <td className="px-4 py-3">{when(conversation.last_activity_at, locale, '—')}</td>
                  <td className="px-4 py-3">
                    {conversation.last_outcome ? formatStatusLabel(conversation.last_outcome) : '—'}
                  </td>
                  <td className="px-4 py-3">
                    {conversation.needs_handoff ? t('aiChatYes') : t('aiChatNo')}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      to={`/admin/support/${conversation.id}`}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                    >
                      <FiMessageSquare aria-hidden="true" className="h-4 w-4" />
                      {t('aiChatView')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <MobileRecordList label={t('aiChat')} className="lg:hidden">
            {conversations.map((conversation) => (
              <MobileRecordCard
                key={conversation.id}
                title={conversation.customer?.name ?? t('aiChatGuest')}
                subtitle={conversation.customer?.phone ?? conversation.ip_address ?? t('aiChatAnonymous')}
                trailing={<span className="text-xs text-subtle">{when(conversation.last_activity_at, locale, '—')}</span>}
                meta={[
                  { label: t('aiChatMessagesCount'), value: conversation.message_count },
                  {
                    label: t('aiChatOutcome'),
                    value: conversation.last_outcome ? formatStatusLabel(conversation.last_outcome) : '—',
                  },
                  { label: t('aiChatHandoff'), value: conversation.needs_handoff ? t('aiChatYes') : t('aiChatNo') },
                ]}
                footer={
                  <Link
                    to={`/admin/support/${conversation.id}`}
                    className="text-sm font-semibold text-primary hover:underline"
                  >
                    {t('aiChatView')}
                  </Link>
                }
              />
            ))}
          </MobileRecordList>

          {meta ? <Pagination meta={meta} onPage={setPage} disabled={isLoading} /> : null}
        </div>
      ) : null}
    </div>
  );
}
