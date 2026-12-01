/**
 * Order hero on the customer order detail page.
 *
 * One card answers the buyer's first three questions — which order, where is
 * it now, and what happens next — before the page drops into the detail
 * cards. It carries the order number, status, placed date, total, the four
 * stage track and the next-step sentence, so the old page title band and the
 * separate journey band collapse into one.
 */
import { Link } from 'react-router-dom';
import { FiArrowRight, FiCheck } from 'react-icons/fi';
import { StatusBadge } from '../../../components/catalog-ui/CatalogUi';
import { useI18n } from '../../../lib/i18n-context';
import {
  ORDER_PROGRESS_STEP_KEYS,
  orderJourneyNextStep,
  orderProgress,
  type OrderProgressTone,
} from '../lib/orderDisplay';

const MICRO_LABEL = 'text-[10.5px] font-semibold uppercase tracking-[0.14em] text-subtle';

const TONE_STYLES: Record<
  OrderProgressTone,
  { reached: string; line: string; current: string; label: string; pulse: string }
> = {
  progress: {
    reached: 'border-primary bg-primary text-white',
    line: 'bg-primary',
    current: 'border-primary bg-white text-primary ring-4 ring-primary/15',
    label: 'text-primary',
    pulse: 'bg-primary',
  },
  done: {
    reached: 'border-success bg-success text-white',
    line: 'bg-success',
    current: 'border-success bg-white text-success ring-4 ring-success/15',
    label: 'text-success',
    pulse: 'bg-success',
  },
  issue: {
    reached: 'border-error bg-error text-white',
    line: 'bg-error',
    current: 'border-error bg-white text-error ring-4 ring-error/15',
    label: 'text-error',
    pulse: 'bg-error',
  },
  muted: {
    reached: 'border-line bg-line text-white',
    line: 'bg-line',
    current: 'border-line bg-white text-muted',
    label: 'text-muted',
    pulse: 'bg-line',
  },
};

interface OrderJourneyProps {
  orderNumber: string;
  placedAt: string;
  quotation?: { number: string; version: number; to: string } | null;
  total: string;
  status: string;
  paymentStatus: string;
  deliveryStatus: string;
  /** Last workflow stage reached, used when the status itself sits outside the track. */
  reachedStage?: number | null;
}

export function OrderJourney({
  orderNumber,
  placedAt,
  quotation = null,
  total,
  status,
  paymentStatus,
  deliveryStatus,
  reachedStage = null,
}: OrderJourneyProps) {
  const { t } = useI18n();
  const progress = orderProgress(status);
  const tone = TONE_STYLES[progress.tone];
  const stage = progress.stage ?? reachedStage;

  // The dot that breathes: the step the order is working on, or — for a
  // closed order — the last step it actually reached.
  const pulsingIndex =
    stage === null ? null : progress.tone === 'progress' ? stage : stage > 0 ? stage - 1 : null;

  return (
    <section aria-labelledby="order-journey-heading" className="glass-card overflow-hidden">
      <div
        aria-hidden="true"
        className="h-1 w-full bg-gradient-to-r from-primary via-sky-400 to-warm/70"
      />

      <div className="px-5 py-5 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="min-w-0">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-subtle">
              {t('order')}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1
                id="order-journey-heading"
                className="text-xl font-semibold tracking-tight text-ink sm:text-[22px]"
              >
                {orderNumber}
              </h1>
              <StatusBadge status={status} />
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
              <span>{placedAt}</span>
              {quotation ? (
                <>
                  <span aria-hidden="true" className="text-line">
                    ·
                  </span>
                  <Link
                    to={quotation.to}
                    className="inline-flex items-center gap-1 rounded text-primary hover:text-primary-hover hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <span className="font-mono">{quotation.number}</span>
                    <span className="text-xs text-muted">v{quotation.version}</span>
                  </Link>
                </>
              ) : null}
            </p>
          </div>

          <div className="sm:text-right">
            <p className={MICRO_LABEL}>{t('total')}</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums tracking-tight text-ink sm:text-[22px]">
              {total}
            </p>
          </div>
        </div>

        {stage !== null ? (
          <ol aria-label={t('journeyLabel')} className="mt-5 flex items-start">
            {ORDER_PROGRESS_STEP_KEYS.map((key, index) => {
              const isReached = index < stage;
              const isCurrent = progress.tone === 'progress' && index === stage;

              return (
                <li
                  key={key}
                  aria-current={isCurrent ? 'step' : undefined}
                  className="relative flex flex-1 flex-col items-center text-center last:flex-none"
                >
                  {index < ORDER_PROGRESS_STEP_KEYS.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className={`absolute left-1/2 top-3 h-0.5 w-full -translate-y-1/2 sm:top-3.5 ${
                        index < stage ? tone.line : 'bg-line/60'
                      }`}
                    />
                  ) : null}

                  {index === pulsingIndex ? (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1/2 top-0 z-0 -translate-x-1/2"
                    >
                      <span
                        className={`block h-6 w-6 rounded-full sm:h-7 sm:w-7 ${tone.pulse} motion-safe:animate-stage-pulse`}
                      />
                    </span>
                  ) : null}

                  <span
                    aria-hidden="true"
                    className={`relative z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 sm:h-7 sm:w-7 ${
                      isReached
                        ? tone.reached
                        : isCurrent
                          ? tone.current
                          : 'border-line bg-white text-subtle'
                    }`}
                  >
                    {isReached ? <FiCheck className="h-2.5 w-2.5 sm:h-3 sm:w-3" /> : null}
                  </span>

                  <span
                    className={`mt-1.5 text-[10px] leading-snug sm:mt-2 sm:text-[11.5px] ${
                      isReached || isCurrent ? `font-semibold ${tone.label}` : 'text-subtle'
                    }`}
                  >
                    {t(key)}
                  </span>
                </li>
              );
            })}
          </ol>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line/50 pt-3.5">
          <div className="flex items-center gap-2">
            <span className={MICRO_LABEL}>{t('payment')}</span>
            <StatusBadge status={paymentStatus} />
          </div>
          <div className="flex items-center gap-2">
            <span className={MICRO_LABEL}>{t('delivery')}</span>
            <StatusBadge status={deliveryStatus} />
          </div>
        </div>

        <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-primary-light/50 px-3.5 py-2.5 ring-1 ring-inset ring-primary/15">
          <FiArrowRight
            aria-hidden="true"
            className="mt-0.5 h-3.5 w-3.5 flex-none text-primary"
          />
          <p className="text-xs leading-relaxed text-ink">
            <span className="font-semibold uppercase tracking-[0.12em] text-primary">
              {t('journeyNextLabel')}
            </span>
            <span className="ml-2">{orderJourneyNextStep(status, t)}</span>
          </p>
        </div>
      </div>
    </section>
  );
}
