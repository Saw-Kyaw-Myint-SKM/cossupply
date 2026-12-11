/**
 * Shared presentation helpers for customer and admin order views (Task 09).
 *
 * The order payload is a frozen snapshot: these helpers only format what the
 * server already calculated. No money value is ever derived in the browser.
 */
import { translate } from '../../../lib/i18n-context';
import type { Locale, TranslationKey, Translator } from '../../../lib/i18n-context';

const DATE_LOCALES: Record<Locale, string> = {
  en: 'en-US',
  my: 'my-MM',
};

const ORDER_STATUS_LABEL_KEYS: Record<string, TranslationKey> = {
  SUPPLIER_CONFIRMATION_REQUIRED: 'supplierConfirmationRequired',
  ORDER_CONFIRMED: 'statusOrderConfirmed',
  PREPARING: 'statusPreparing',
  READY_TO_SHIP: 'statusReadyToShip',
  OUT_FOR_DELIVERY: 'statusOutForDelivery',
  DELIVERED: 'statusDelivered',
  COMPLETED: 'statusCompleted',
  SUPPLIER_UNAVAILABLE: 'statusSupplierUnavailable',
  DELIVERY_FAILED: 'statusDeliveryFailed',
  RETURNED: 'statusReturned',
  CANCELLED: 'statusCancelled',
};

const englishTranslator: Translator = (key, values) => translate('en', key, values);

function unknownStatusLabel(status: string): string {
  const spaced = status.replace(/_/g, ' ').toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function formatOrderDate(
  value: string | null | undefined,
  locale: Locale = 'en',
  t: Translator = englishTranslator,
): string {
  if (!value) return t('statusNoValue');

  // A date-only value (YYYY-MM-DD) is parsed as local time so the displayed
  // day never shifts because of a UTC offset.
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);

    return new Date(year, month - 1, day).toLocaleDateString(DATE_LOCALES[locale], {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }

  return new Date(value).toLocaleDateString(DATE_LOCALES[locale], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatOrderDateTime(
  value: string | null | undefined,
  locale: Locale = 'en',
  t: Translator = englishTranslator,
): string {
  if (!value) return t('statusNoValue');

  return new Date(value).toLocaleString(DATE_LOCALES[locale], {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function paymentMethodLabel(value: string | null, t: Translator = englishTranslator): string {
  if (!value) return t('statusNoValue');

  if (value === 'CASH_ON_DELIVERY') return t('cashOnDelivery');
  return t('statusUnknown', { status: unknownStatusLabel(value) });
}

export function orderStatusLabel(status: string, t: Translator = englishTranslator): string {
  const key = ORDER_STATUS_LABEL_KEYS[status];
  return key ? t(key) : t('statusUnknown', { status: unknownStatusLabel(status) });
}

/** Statuses an admin may cancel from (mirrors the server transition map). */
export const CANCELLABLE_ORDER_STATUSES = [
  'SUPPLIER_CONFIRMATION_REQUIRED',
  'ORDER_CONFIRMED',
  'PREPARING',
  'READY_TO_SHIP',
  'DELIVERY_FAILED',
];

export function canCancelOrder(status: string): boolean {
  return CANCELLABLE_ORDER_STATUSES.includes(status);
}

/**
 * Plain-language explanation of what the current order status means for the
 * customer. Unknown values fall back to a neutral sentence.
 */
export function orderStatusHint(status: string, t: Translator = englishTranslator): string {
  switch (status) {
    case 'SUPPLIER_CONFIRMATION_REQUIRED':
      return t('orderStatusSupplierConfirmation');
    case 'ORDER_CONFIRMED':
      return t('orderStatusConfirmed');
    case 'PREPARING':
      return t('orderStatusPreparing');
    case 'READY_TO_SHIP':
      return t('orderStatusReadyToShip');
    case 'OUT_FOR_DELIVERY':
      return t('orderStatusOutForDelivery');
    case 'DELIVERED':
      return t('orderStatusDelivered');
    case 'COMPLETED':
      return t('orderStatusCompleted');
    case 'SUPPLIER_UNAVAILABLE':
      return t('orderStatusSupplierUnavailable');
    case 'DELIVERY_FAILED':
      return t('orderStatusDeliveryFailed');
    case 'RETURNED':
      return t('orderStatusReturned');
    case 'CANCELLED':
      return t('orderStatusCancelled');
    default:
      return t('orderStatusDefault');
  }
}

/**
 * Plain-language "what happens next" line for the order detail journey band.
 * Kept beside `orderStatusHint` so both pieces of guidance read from the same
 * status vocabulary.
 */
const ORDER_JOURNEY_NEXT_STEP_KEYS: Record<string, TranslationKey> = {
  SUPPLIER_CONFIRMATION_REQUIRED: 'journeyNextSupplier',
  ORDER_CONFIRMED: 'journeyNextConfirmed',
  PREPARING: 'journeyNextPreparing',
  READY_TO_SHIP: 'journeyNextReady',
  OUT_FOR_DELIVERY: 'journeyNextOut',
  DELIVERED: 'journeyNextDelivered',
  COMPLETED: 'journeyNextCompleted',
  SUPPLIER_UNAVAILABLE: 'journeyNextUnavailable',
  DELIVERY_FAILED: 'journeyNextFailed',
  RETURNED: 'journeyNextReturned',
  CANCELLED: 'journeyNextCancelled',
};

export function orderJourneyNextStep(
  status: string,
  t: Translator = englishTranslator,
): string {
  const key = ORDER_JOURNEY_NEXT_STEP_KEYS[status];
  return key ? t(key) : t('journeyNextDefault');
}

/**
 * How an order status reads on the four-step card track.
 *
 * `stage` is the number of steps already reached (0–4), which lets the card
 * fill the first N dots without knowing which label is "current". Statuses
 * outside the linear workflow carry `stage: null` and show a badge only.
 *
 * - progress: the order is still moving (cyan)
 * - done: the order reached the end of the workflow (green)
 * - issue: the order hit a problem (red)
 * - muted: the order was cancelled or returned (grey)
 */
export type OrderProgressTone = 'progress' | 'done' | 'issue' | 'muted';

export interface OrderProgress {
  stage: number | null;
  tone: OrderProgressTone;
}

/** The four track labels, in the order they appear on the card. */
export const ORDER_PROGRESS_STEP_KEYS = [
  'stageConfirmed',
  'stagePreparing',
  'stageOnTheWay',
  'stageDelivered',
] as const satisfies readonly TranslationKey[];

const ORDER_PROGRESS_BY_STATUS: Record<string, OrderProgress> = {
  SUPPLIER_CONFIRMATION_REQUIRED: { stage: 0, tone: 'progress' },
  ORDER_CONFIRMED: { stage: 1, tone: 'progress' },
  PREPARING: { stage: 2, tone: 'progress' },
  READY_TO_SHIP: { stage: 2, tone: 'progress' },
  OUT_FOR_DELIVERY: { stage: 3, tone: 'progress' },
  DELIVERED: { stage: 4, tone: 'done' },
  COMPLETED: { stage: 4, tone: 'done' },
  SUPPLIER_UNAVAILABLE: { stage: null, tone: 'issue' },
  DELIVERY_FAILED: { stage: null, tone: 'issue' },
  RETURNED: { stage: null, tone: 'muted' },
  CANCELLED: { stage: null, tone: 'muted' },
};

export function orderProgress(status: string): OrderProgress {
  return ORDER_PROGRESS_BY_STATUS[status] ?? { stage: null, tone: 'muted' };
}

/** Orders that are still moving through the workflow. */
export const OPEN_ORDER_STATUSES = [
  'SUPPLIER_CONFIRMATION_REQUIRED',
  'ORDER_CONFIRMED',
  'PREPARING',
  'READY_TO_SHIP',
  'OUT_FOR_DELIVERY',
];

export function isOpenOrderStatus(status: string): boolean {
  return OPEN_ORDER_STATUSES.includes(status);
}

/**
 * Quiet tone for the order pills on the customer order pages.
 *
 * One accent per card: the order status carries the colour, while payment and
 * delivery stay neutral unless something actually needs the customer (cash to
 * prepare, or a failed collection). This keeps a page of orders in one hue
 * family instead of a rainbow of yellow and purple pills.
 */
export type OrderBadgeTone = 'neutral' | 'progress' | 'done' | 'issue' | 'attention';

export const ORDER_BADGE_TONE_CLASSES: Record<OrderBadgeTone, string> = {
  neutral: 'bg-paper text-muted ring-line/50',
  progress: 'bg-primary-light text-primary ring-primary/20',
  done: 'bg-success-soft text-success ring-success/20',
  issue: 'bg-error-soft text-error ring-error/20',
  attention: 'bg-warning-soft text-warning ring-warning/20',
};

const ORDER_STATUS_TONES: Record<string, OrderBadgeTone> = {
  SUPPLIER_CONFIRMATION_REQUIRED: 'progress',
  ORDER_CONFIRMED: 'progress',
  PREPARING: 'progress',
  READY_TO_SHIP: 'progress',
  OUT_FOR_DELIVERY: 'progress',
  DELIVERED: 'done',
  COMPLETED: 'done',
  SUPPLIER_UNAVAILABLE: 'issue',
  DELIVERY_FAILED: 'issue',
  RETURNED: 'neutral',
  CANCELLED: 'neutral',
};

const PAYMENT_STATUS_TONES: Record<string, OrderBadgeTone> = {
  // Failing to have paid yet is the COD default, not an alert.
  NOT_PAID: 'neutral',
  CASH_COLLECTION_PENDING: 'attention',
  CASH_COLLECTED: 'neutral',
  PAYMENT_CONFIRMED: 'neutral',
  CUSTOMER_REFUSED_TO_PAY: 'issue',
  PAYMENT_FAILED: 'issue',
};

const DELIVERY_STATUS_TONES: Record<string, OrderBadgeTone> = {
  NOT_ASSIGNED: 'neutral',
  PREPARING: 'progress',
  OUT_FOR_DELIVERY: 'progress',
  // The order pill already says the order is complete; a second green chip is
  // redundant colour.
  DELIVERED: 'neutral',
  DELIVERY_FAILED: 'issue',
  RETURNED: 'neutral',
};

export function orderBadgeTone(status: string): OrderBadgeTone {
  return ORDER_STATUS_TONES[status] ?? 'neutral';
}

export function paymentBadgeTone(status: string): OrderBadgeTone {
  return PAYMENT_STATUS_TONES[status] ?? 'neutral';
}

export function deliveryBadgeTone(status: string): OrderBadgeTone {
  return DELIVERY_STATUS_TONES[status] ?? 'neutral';
}

const PAYMENT_STATUS_LABEL_KEYS: Record<string, TranslationKey> = {
  NOT_PAID: 'statusNotPaid',
  CASH_COLLECTION_PENDING: 'statusCashCollectionPending',
  CASH_COLLECTED: 'statusCashCollected',
  PAYMENT_CONFIRMED: 'statusPaymentConfirmed',
  CUSTOMER_REFUSED_TO_PAY: 'statusCustomerRefusedToPay',
  PAYMENT_FAILED: 'statusPaymentFailed',
};

const DELIVERY_STATUS_LABEL_KEYS: Record<string, TranslationKey> = {
  NOT_ASSIGNED: 'statusNotAssigned',
  PREPARING: 'statusPreparing',
  OUT_FOR_DELIVERY: 'statusOutForDelivery',
  DELIVERED: 'statusDelivered',
  DELIVERY_FAILED: 'statusDeliveryFailed',
  RETURNED: 'statusReturned',
};

function badgeStatusLabel(
  status: string,
  labels: Record<string, TranslationKey>,
  t: Translator,
): string {
  const key = labels[status];
  return key ? t(key) : t('statusUnknown', { status: unknownStatusLabel(status) });
}

export function paymentStatusLabel(
  status: string,
  t: Translator = englishTranslator,
): string {
  return badgeStatusLabel(status, PAYMENT_STATUS_LABEL_KEYS, t);
}

export function deliveryStatusLabel(
  status: string,
  t: Translator = englishTranslator,
): string {
  return badgeStatusLabel(status, DELIVERY_STATUS_LABEL_KEYS, t);
}
