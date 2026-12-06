import { useEffect, useState } from 'react';
import {
  FiAlertCircle,
  FiClipboard,
  FiRefreshCw,
  FiTrendingUp,
  FiTruck,
  FiUsers,
} from 'react-icons/fi';
import { getAdminDashboardStats, type AdminDashboardStats } from '../api/dashboardApi';
import { useI18n } from '../../../lib/i18n-context';
import { formatLocalDate, formatLocalNumber } from '../../../lib/localization';
import {
  presetRange,
  todayIsoDate,
  validateDashboardRange,
  type DashboardPreset,
} from '../lib/dashboardDateRange';
import { DashboardTrendChart } from './DashboardTrendChart';

const PRESETS: Array<{ key: Exclude<DashboardPreset, 'custom'>; labelKey: 'dashboardPresetToday' | 'dashboardPreset7d' | 'dashboardPreset30d' }> = [
  { key: 'today', labelKey: 'dashboardPresetToday' },
  { key: '7d', labelKey: 'dashboardPreset7d' },
  { key: '30d', labelKey: 'dashboardPreset30d' },
];

/**
 * Dashboard activity card: date range controls, three period totals and the
 * hourly/daily grouped bar chart. Replaces the old Quick Links section.
 */
export function AdminDashboardActivity() {
  const { locale, t } = useI18n();

  const [from, setFrom] = useState(() => todayIsoDate());
  const [to, setTo] = useState(() => todayIsoDate());
  const [preset, setPreset] = useState<DashboardPreset>('today');
  const [timezone, setTimezone] = useState<string | undefined>(undefined);
  const [data, setData] = useState<AdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const rangeError = validateDashboardRange(from, to);

  useEffect(() => {
    if (rangeError) {
      setLoading(false);
      setError(false);
      setData(null);
      return;
    }

    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(false);

      const response = await getAdminDashboardStats({ from, to });
      if (cancelled) return;

      if (response.success && response.data) {
        setData(response.data);
        setTimezone(response.data.range.timezone);

        // Keep the inputs aligned with the server-resolved range. This only
        // changes them when the browser's date differs from the configured
        // master timezone (for example, near midnight).
        if (response.data.range.from !== from || response.data.range.to !== to) {
          setFrom(response.data.range.from);
          setTo(response.data.range.to);
        }
      } else {
        setData(null);
        setError(true);
      }

      setLoading(false);
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [from, to, reloadToken, rangeError]);

  const applyPreset = (next: Exclude<DashboardPreset, 'custom'>) => {
    const range = presetRange(next, todayIsoDate(timezone));
    setPreset(next);
    setFrom(range.from);
    setTo(range.to);
  };

  const rangeLabel = data
    ? data.range.from === data.range.to
      ? formatLocalDate(data.range.from, locale, { dateStyle: 'medium' }) ?? data.range.from
      : `${formatLocalDate(data.range.from, locale, { dateStyle: 'medium' }) ?? data.range.from} – ${
          formatLocalDate(data.range.to, locale, { dateStyle: 'medium' }) ?? data.range.to
        }`
    : '';

  return (
    <section className="rounded-2xl border border-slate-200/50 bg-white/80 p-4 shadow-sm backdrop-blur-sm sm:p-5">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-purple-500 text-white shadow-lg shadow-indigo-500/20">
            <FiTrendingUp className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900">
              {t('dashboardActivityTitle')}
            </h2>
            <p className="mt-0.5 max-w-xl text-sm text-slate-500">
              {t('dashboardActivitySubtitle')}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label={t('dashboardActivityTitle')}
          >
            {PRESETS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => applyPreset(item.key)}
                aria-pressed={preset === item.key}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                  preset === item.key
                    ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-sm shadow-indigo-500/25'
                    : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-200 hover:bg-indigo-50/50'
                }`}
              >
                {t(item.labelKey)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPreset('custom')}
              aria-pressed={preset === 'custom'}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                preset === 'custom'
                  ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-sm shadow-indigo-500/25'
                  : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-200 hover:bg-indigo-50/50'
              }`}
            >
              {t('dashboardPresetCustom')}
            </button>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
              {t('from')}
              <input
                type="date"
                value={from}
                onChange={(event) => {
                  setPreset('custom');
                  setFrom(event.target.value);
                }}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 shadow-sm outline-none transition-colors focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
              {t('to')}
              <input
                type="date"
                value={to}
                onChange={(event) => {
                  setPreset('custom');
                  setTo(event.target.value);
                }}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 shadow-sm outline-none transition-colors focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />
            </label>
          </div>
        </div>
      </div>

      {rangeError ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
        >
          {rangeError === 'too_long'
            ? t('dashboardRangeTooLong')
            : t('dashboardInvalidRange')}
        </p>
      ) : null}

      {loading ? (
        <div className="mt-4 space-y-3" aria-busy="true">
          <div className="grid gap-3 sm:grid-cols-3">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="h-[74px] animate-pulse rounded-xl border border-slate-100 bg-slate-100/80"
              />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-xl border border-slate-100 bg-slate-100/80" />
        </div>
      ) : error ? (
        <div className="mt-4 flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-start gap-2">
            <FiAlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {t('dashboardActivityError')}
          </span>
          <button
            type="button"
            onClick={() => setReloadToken((token) => token + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 shadow-sm ring-1 ring-rose-200 hover:bg-rose-100"
          >
            <FiRefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {t('retry')}
          </button>
        </div>
      ) : data ? (
        <>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
            <div className="flex items-center gap-3 rounded-xl border border-emerald-100 bg-gradient-to-br from-emerald-50/90 via-white to-white p-2.5 shadow-sm shadow-emerald-500/5">
              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-sm">
                <FiTruck className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-500">{t('orders')}</p>
                <p className="text-lg font-bold leading-tight text-slate-800 tabular-nums">
                  {formatLocalNumber(data.totals.orders, locale)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/90 via-white to-white p-2.5 shadow-sm shadow-indigo-500/5">
              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-400 to-purple-500 text-white shadow-sm">
                <FiClipboard className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-500">
                  {t('quotations')}
                </p>
                <p className="text-lg font-bold leading-tight text-slate-800 tabular-nums">
                  {formatLocalNumber(data.totals.quotation_requests, locale)}
                </p>
              </div>
            </div>

            <div
              className="flex items-center gap-3 rounded-xl border border-rose-100 bg-gradient-to-br from-rose-50/90 via-white to-white p-2.5 shadow-sm shadow-rose-500/5"
              title={t('dashboardRequestingCustomersHint')}
            >
              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-400 to-pink-500 text-white shadow-sm">
                <FiUsers className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-500">
                  {t('dashboardRequestingCustomers')}
                </p>
                <p className="text-lg font-bold leading-tight text-slate-800 tabular-nums">
                  {formatLocalNumber(data.totals.requesting_customers, locale)}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-2xl border border-slate-200/70 bg-gradient-to-b from-slate-50/90 via-white to-white p-2.5 shadow-inner shadow-slate-900/[0.02] sm:p-3">
            <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-sm font-semibold text-slate-800">
                {t('dashboardTrend')}
              </h3>
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500 shadow-sm ring-1 ring-slate-200/80">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" aria-hidden="true" />
                {data.range.granularity === 'hour'
                  ? t('dashboardHourly')
                  : t('dashboardDaily')}{' '}
                · {rangeLabel}
              </span>
            </div>

            <DashboardTrendChart
              points={data.series}
              totals={data.totals}
              granularity={data.range.granularity}
            />
          </div>
        </>
      ) : null}
    </section>
  );
}
