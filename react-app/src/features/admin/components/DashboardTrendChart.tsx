import { useId, useState } from 'react';
import { useI18n, type TranslationKey } from '../../../lib/i18n-context';
import { formatLocalDate, formatLocalNumber } from '../../../lib/localization';
import type {
  DashboardGranularity,
  DashboardStatsPoint,
  DashboardStatsTotals,
} from '../api/dashboardApi';

interface DashboardTrendChartProps {
  points: DashboardStatsPoint[];
  totals: DashboardStatsTotals;
  granularity: DashboardGranularity;
}

type SeriesKey = 'orders' | 'quotation_requests' | 'requesting_customers';

const WIDTH = 1200;
const HEIGHT = 200;
const MARGIN = { top: 16, right: 16, bottom: 28, left: 34 };

const SERIES: Array<{ key: SeriesKey; color: string; labelKey: TranslationKey }> = [
  { key: 'orders', color: '#10b981', labelKey: 'orders' },
  { key: 'quotation_requests', color: '#6366f1', labelKey: 'quotations' },
  { key: 'requesting_customers', color: '#f43f5e', labelKey: 'dashboardRequestingCustomers' },
];

function axisScale(max: number): { top: number; ticks: number[] } {
  if (max <= 4) {
    // Keep a little headroom for a single-count day so one unit does not fill
    // the whole plot height.
    const top = Math.max(2, max);

    return {
      top,
      ticks: Array.from({ length: top + 1 }, (_, index) => index),
    };
  }

  const step = Math.max(1, Math.ceil(max / 4));
  const top = step * 4;

  return { top, ticks: [0, step, step * 2, step * 3, top] };
}

/** Rounded top, flat bottom bar so bars sit cleanly on the axis. */
function barPath(x: number, y: number, width: number, height: number): string {
  const radius = Math.min(3, width / 2, height);

  return [
    `M ${x.toFixed(2)} ${(y + height).toFixed(2)}`,
    `L ${x.toFixed(2)} ${(y + radius).toFixed(2)}`,
    `Q ${x.toFixed(2)} ${y.toFixed(2)} ${(x + radius).toFixed(2)} ${y.toFixed(2)}`,
    `L ${(x + width - radius).toFixed(2)} ${y.toFixed(2)}`,
    `Q ${(x + width).toFixed(2)} ${y.toFixed(2)} ${(x + width).toFixed(2)} ${(
      y + radius
    ).toFixed(2)}`,
    `L ${(x + width).toFixed(2)} ${(y + height).toFixed(2)}`,
    'Z',
  ].join(' ');
}

/**
 * Grouped bar chart for orders, quotation requests and requesting customers.
 *
 * Rendered as inline SVG so the dashboard adds no chart dependency. Legend
 * items toggle a series; hovering or tapping a bar group shows the exact
 * values in a compact HTML tooltip. A visually hidden table carries the same
 * data for screen readers.
 */
export function DashboardTrendChart({
  points,
  totals,
  granularity,
}: DashboardTrendChartProps) {
  const { locale, t } = useI18n();
  const gradientPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [hovered, setHovered] = useState<number | null>(null);
  const [hiddenSeries, setHiddenSeries] = useState<Set<SeriesKey>>(() => new Set());

  if (points.length === 0) return null;

  const plotWidth = WIDTH - MARGIN.left - MARGIN.right;
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const baselineY = MARGIN.top + plotHeight;
  const groupWidth = plotWidth / points.length;

  const maxValue = Math.max(
    1,
    ...points.flatMap((point) => [
      point.orders,
      point.quotation_requests,
      point.requesting_customers,
    ]),
  );
  const axis = axisScale(maxValue);

  const groupCenter = (index: number) =>
    MARGIN.left + index * groupWidth + groupWidth / 2;
  const yFor = (value: number) =>
    MARGIN.top + plotHeight - (value / axis.top) * plotHeight;

  const visibleSeries = SERIES.filter((series) => !hiddenSeries.has(series.key));
  const allSeriesHidden = visibleSeries.length === 0;

  const barWidth = Math.min(22, groupWidth / 4.4);
  const barGap = barWidth * 0.3;
  const contentWidth =
    barWidth * visibleSeries.length + barGap * Math.max(0, visibleSeries.length - 1);

  const pointLabel = (point: DashboardStatsPoint): string => {
    if (granularity === 'hour') {
      return `${String(point.hour ?? 0).padStart(2, '0')}:00`;
    }

    return (
      formatLocalDate(point.date, locale, { month: 'short', day: 'numeric' }) ?? point.date
    );
  };

  // Keep the tooltip's full width inside the scroll container so hovering the
  // last point does not create a horizontal scrollbar.
  const tooltipHalfWidth = 97;
  const tooltipX =
    hovered !== null
      ? `clamp(${tooltipHalfWidth}px, ${(
          (groupCenter(hovered) / WIDTH) *
          100
        ).toFixed(2)}%, calc(100% - ${tooltipHalfWidth}px))`
      : '0';

  const labelInterval =
    granularity === 'hour' ? 3 : Math.max(1, Math.ceil(points.length / 8));

  const showXLabel = (index: number): boolean => {
    if (granularity === 'hour') {
      return (points[index].hour ?? 0) % labelInterval === 0;
    }

    return index % labelInterval === 0 || index === points.length - 1;
  };

  const chartLabel = t('dashboardChartAria', {
    orders: totals.orders,
    quotations: totals.quotation_requests,
    customers: totals.requesting_customers,
  });

  const toggleSeries = (key: SeriesKey) => {
    setHiddenSeries((previous) => {
      const next = new Set(previous);

      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }

      return next;
    });
  };

  const hoveredPoint = hovered !== null ? points[hovered] : null;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {SERIES.map((series) => {
            const isHidden = hiddenSeries.has(series.key);

            return (
              <button
                key={series.key}
                type="button"
                onClick={() => toggleSeries(series.key)}
                aria-pressed={!isHidden}
                title={t(series.labelKey)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all ${
                  isHidden
                    ? 'border-slate-200 bg-white text-slate-400'
                    : 'border-slate-200/80 bg-white text-slate-600 shadow-sm'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full transition-opacity"
                  style={{
                    backgroundColor: series.color,
                    opacity: isHidden ? 0.35 : 1,
                  }}
                />
                <span className={isHidden ? 'line-through decoration-slate-300' : ''}>
                  {t(series.labelKey)}
                </span>
              </button>
            );
          })}
        </div>

        <span className="text-[11px] font-medium text-slate-400">
          {t('dashboardChartHint')}
        </span>
      </div>

      <div className="overflow-x-auto pb-1">
        <div
          className="relative"
          style={{ minWidth: Math.max(760, points.length * 36) }}
        >
          {hoveredPoint && hovered !== null ? (
            <div
              className="pointer-events-none absolute top-1 z-20 w-[178px] -translate-x-1/2 rounded-xl border border-slate-200/80 bg-white/95 px-3 py-2 shadow-xl shadow-slate-900/10 backdrop-blur"
              style={{ left: tooltipX }}
            >
              <p className="mb-1.5 border-b border-slate-100 pb-1.5 text-[11px] font-semibold text-slate-700">
                {granularity === 'hour'
                  ? `${formatLocalDate(hoveredPoint.date, locale, {
                      month: 'short',
                      day: 'numeric',
                    }) ?? hoveredPoint.date} · ${pointLabel(hoveredPoint)}`
                  : pointLabel(hoveredPoint)}
              </p>

              <div className="space-y-1">
                {SERIES.map((series) => (
                  <div
                    key={series.key}
                    className={`flex items-center justify-between gap-3 text-[11px] ${
                      hiddenSeries.has(series.key) ? 'opacity-40' : ''
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: series.color }}
                      />
                      {t(
                        series.key === 'requesting_customers'
                          ? 'dashboardCustomersShort'
                          : series.labelKey,
                      )}
                    </span>
                    <span className="font-semibold tabular-nums text-slate-800">
                      {formatLocalNumber(hoveredPoint[series.key], locale)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="h-auto w-full"
            role="img"
            aria-label={chartLabel}
          >
            <defs>
              {SERIES.map((series) => (
                <linearGradient
                  key={series.key}
                  id={`${gradientPrefix}-${series.key}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={series.color} stopOpacity="1" />
                  <stop offset="100%" stopColor={series.color} stopOpacity="0.62" />
                </linearGradient>
              ))}
            </defs>

            {hovered !== null ? (
              <rect
                x={MARGIN.left + hovered * groupWidth}
                y={MARGIN.top}
                width={groupWidth}
                height={plotHeight}
                rx={6}
                fill="#f8fafc"
              />
            ) : null}

            {axis.ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={MARGIN.left}
                  x2={WIDTH - MARGIN.right}
                  y1={yFor(tick)}
                  y2={yFor(tick)}
                  stroke="#e2e8f0"
                  strokeWidth="1"
                  strokeDasharray={tick === 0 ? undefined : '3 5'}
                />
                <text
                  x={MARGIN.left - 8}
                  y={yFor(tick) + 3}
                  textAnchor="end"
                  fontSize="10.5"
                  fill="#94a3b8"
                >
                  {formatLocalNumber(tick, locale)}
                </text>
              </g>
            ))}

            {visibleSeries.map((series) => {
              const seriesIndex = visibleSeries.findIndex((item) => item.key === series.key);
              const startX =
                groupCenter(0) -
                groupWidth / 2 +
                (groupWidth - contentWidth) / 2 +
                seriesIndex * (barWidth + barGap);

              return (
                <g key={series.key} fill={`url(#${gradientPrefix}-${series.key})`}>
                  {points.map((point, index) => {
                    const value = point[series.key];
                    if (value <= 0) return null;

                    const height = (value / axis.top) * plotHeight;
                    const x = startX + index * groupWidth;

                    return (
                      <path
                        key={`${series.key}-${point.date}-${point.hour ?? index}`}
                        d={barPath(x, baselineY - height, barWidth, height)}
                        opacity={hovered !== null && hovered !== index ? 0.55 : 1}
                      />
                    );
                  })}
                </g>
              );
            })}

            {points.map((point, index) =>
              showXLabel(index) ? (
                <text
                  key={`label-${point.date}-${point.hour ?? index}`}
                  x={groupCenter(index)}
                  y={HEIGHT - MARGIN.bottom + 18}
                  textAnchor="middle"
                  fontSize="10.5"
                  fill="#94a3b8"
                >
                  {pointLabel(point)}
                </text>
              ) : null,
            )}

            {allSeriesHidden ? (
              <text
                x={MARGIN.left + plotWidth / 2}
                y={MARGIN.top + plotHeight / 2}
                textAnchor="middle"
                fontSize="12"
                fill="#94a3b8"
              >
                {t('dashboardSeriesHidden')}
              </text>
            ) : null}

            {points.map((point, index) => (
              <rect
                key={`hover-${point.date}-${point.hour ?? index}`}
                x={MARGIN.left + index * groupWidth}
                y={MARGIN.top}
                width={groupWidth}
                height={plotHeight}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHovered(index)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => setHovered(index)}
              />
            ))}
          </svg>
        </div>
      </div>

      <div className="sr-only">
        <table>
          <caption>
            {t('dashboardChartCaption', {
              from:
                formatLocalDate(points[0].date, locale, { dateStyle: 'medium' }) ??
                points[0].date,
              to:
                formatLocalDate(points[points.length - 1].date, locale, {
                  dateStyle: 'medium',
                }) ?? points[points.length - 1].date,
            })}
          </caption>
          <thead>
            <tr>
              <th scope="col">{t('when')}</th>
              <th scope="col">{t('orders')}</th>
              <th scope="col">{t('quotations')}</th>
              <th scope="col">{t('dashboardRequestingCustomers')}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point, index) => (
              <tr key={`row-${point.date}-${point.hour ?? index}`}>
                <th scope="row">{pointLabel(point)}</th>
                <td>{point.orders}</td>
                <td>{point.quotation_requests}</td>
                <td>{point.requesting_customers}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
