/**
 * Status history body: one vertical trail for the whole order.
 *
 * The trail is the progress track and the audit log at the same time — the
 * stages the order has passed fill in with a short line animation, the stage
 * it is on now is ringed, and every row keeps the time, actor and note. A
 * terminal status (cancelled / unavailable / failed / returned) takes the
 * tone of the issue so a closed order is never read as an active one.
 *
 * Rows are intentionally terse: the status reached, when, by whom, and the
 * note. The repeated "old → new" wording lives in the row tooltip instead of
 * doubling the visible text.
 */
import { formatStatusLabel } from '../../../components/catalog-ui/CatalogUi';
import type { OrderDetail, OrderStatusHistory } from '../../orders/api/ordersApi';

const STEPS = [
  { status: 'ORDER_CONFIRMED', label: 'Confirmed' },
  { status: 'PREPARING', label: 'Preparing' },
  { status: 'READY_TO_SHIP', label: 'Ready to ship' },
  { status: 'OUT_FOR_DELIVERY', label: 'Out for delivery' },
  { status: 'DELIVERED', label: 'Delivered' },
  { status: 'COMPLETED', label: 'Completed' },
];

const TERMINAL_TONES: Record<string, { dot: string; ring: string; text: string }> = {
  CANCELLED: { dot: 'border-error', ring: 'ring-error/15', text: 'text-error' },
  SUPPLIER_UNAVAILABLE: { dot: 'border-warning', ring: 'ring-warning/15', text: 'text-warning' },
  DELIVERY_FAILED: { dot: 'border-warning', ring: 'ring-warning/15', text: 'text-warning' },
  RETURNED: { dot: 'border-subtle', ring: 'ring-line/40', text: 'text-muted' },
};

/** Highest workflow step the order actually reached. */
function reachedStep(order: OrderDetail): number {
  const direct = STEPS.findIndex((step) => step.status === order.order_status);
  if (direct >= 0) return direct;

  for (let index = order.status_histories.length - 1; index >= 0; index -= 1) {
    const entry = order.status_histories[index];
    const match = STEPS.findIndex((step) => step.status === entry.new_status);
    if (match >= 0) return match;
  }

  return -1;
}

/** "Nov 29, 9:49 AM" — the year is only shown when it is not the current one. */
function shortDateTime(value: string | null): string {
  if (!value) return '';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  const sameYear = date.getFullYear() === new Date().getFullYear();

  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
    hour: 'numeric',
    minute: '2-digit',
  });
}

function actorLabel(entry: OrderStatusHistory): string {
  if (entry.changed_by_type === 'SYSTEM') return 'System';
  if (entry.changed_by_type === 'ADMIN') {
    return entry.changed_by_id ? `Admin #${entry.changed_by_id}` : 'Admin';
  }
  return formatStatusLabel(entry.changed_by_type);
}

export default function OrderStatusHistory({ order }: { order: OrderDetail }) {
  const active = reachedStep(order);
  const tone = TERMINAL_TONES[order.order_status] ?? null;
  const isTerminal = tone !== null;

  const activeLabel = isTerminal
    ? formatStatusLabel(order.order_status)
    : (STEPS[active]?.label ?? 'Awaiting supplier');

  const subLabel = isTerminal
    ? active >= 0
      ? `after ${STEPS[active].label}`
      : 'nothing confirmed'
    : active >= 0
      ? `Step ${active + 1} of ${STEPS.length}`
      : 'not confirmed yet';

  const entries = order.status_histories;
  const lastIndex = entries.length - 1;

  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className={`text-sm font-semibold ${isTerminal ? tone.text : 'text-ink'}`}>
          {activeLabel}
        </span>
        <span className="text-xs text-muted">{subLabel}</span>
      </p>

      <ol className="mt-3 border-t border-line/50 pt-3">
        {entries.map((entry, index) => {
          const latest = index === lastIndex;

          return (
            <li key={entry.id} className="relative flex gap-3 pb-3 last:pb-0">
              {latest ? null : (
                <span
                  aria-hidden="true"
                  className="absolute left-[5px] top-4 h-full w-0.5 overflow-hidden bg-line/60"
                >
                  <span className="block h-full w-full origin-top bg-primary animate-line-grow" />
                </span>
              )}

              <span
                aria-hidden="true"
                className={`relative z-10 mt-1 h-3 w-3 flex-none rounded-full border-2 ${
                  latest
                    ? isTerminal
                      ? `${tone.dot} bg-plate ring-4 ${tone.ring}`
                      : 'border-primary bg-plate ring-4 ring-primary/15'
                    : 'border-primary bg-primary'
                }`}
              />

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p
                    title={
                      entry.old_status
                        ? `${formatStatusLabel(entry.old_status)} → ${formatStatusLabel(entry.new_status)}`
                        : formatStatusLabel(entry.new_status)
                    }
                    className={`text-xs leading-snug ${
                      latest ? 'font-semibold text-ink' : 'text-muted'
                    }`}
                  >
                    {formatStatusLabel(entry.new_status)}
                  </p>
                  <p className="text-[11px] tabular-nums text-subtle">
                    {shortDateTime(entry.created_at)} · {actorLabel(entry)}
                  </p>
                </div>

                {entry.note ? (
                  <p
                    className={`mt-0.5 line-clamp-2 text-xs leading-relaxed ${
                      latest ? 'text-muted' : 'text-subtle'
                    }`}
                  >
                    {entry.note}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
