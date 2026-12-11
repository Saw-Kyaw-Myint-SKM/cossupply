/**
 * Unit tests for the shared order presentation helpers (Task 09).
 */
import { describe, expect, it } from 'vitest';
import type { Translator } from '../../../../lib/i18n-context';
import {
  CANCELLABLE_ORDER_STATUSES,
  canCancelOrder,
  deliveryBadgeTone,
  deliveryStatusLabel,
  formatOrderDate,
  formatOrderDateTime,
  isOpenOrderStatus,
  ORDER_PROGRESS_STEP_KEYS,
  orderBadgeTone,
  orderJourneyNextStep,
  orderProgress,
  orderStatusHint,
  orderStatusLabel,
  paymentBadgeTone,
  paymentMethodLabel,
  paymentStatusLabel,
} from '../orderDisplay';

const t: Translator = (key, values) => {
  const valuesText = values
    ? Object.entries(values).map(([name, value]) => `${name}=${value}`).join(',')
    : '';
  return valuesText ? `${key}:${valuesText}` : key;
};

describe('formatOrderDate', () => {
  it('keeps a date-only value on its calendar day in the requested locale', () => {
    expect(formatOrderDate('2026-10-29', 'en', t)).toBe(
      new Date(2026, 9, 29).toLocaleDateString('en-US', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    );
    expect(formatOrderDate('2026-10-29', 'my', t)).toBe(
      new Date(2026, 9, 29).toLocaleDateString('my-MM', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    );
  });

  it('uses the translated missing-value label', () => {
    expect(formatOrderDate(null, 'en', t)).toBe('statusNoValue');
    expect(formatOrderDate(undefined, 'my', t)).toBe('statusNoValue');
  });
});

describe('formatOrderDateTime', () => {
  it('uses the requested locale for timestamps', () => {
    expect(formatOrderDateTime('2026-10-23T09:00:00+00:00', 'en', t)).toBe(
      new Date('2026-10-23T09:00:00+00:00').toLocaleString('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    );
  });

  it('uses the translated missing-value label', () => {
    expect(formatOrderDateTime(null, 'my', t)).toBe('statusNoValue');
  });
});

describe('paymentMethodLabel', () => {
  it('uses the translated fixed COD method', () => {
    expect(paymentMethodLabel('CASH_ON_DELIVERY', t)).toBe('cashOnDelivery');
  });

  it('uses the translated unknown-status template for new methods', () => {
    expect(paymentMethodLabel('BANK_TRANSFER', t)).toBe('statusUnknown:status=Bank transfer');
  });

  it('uses the translated missing-value label for a null method', () => {
    expect(paymentMethodLabel(null, t)).toBe('statusNoValue');
  });
});

describe('order cancellation rules', () => {
  it('matches the server transition map', () => {
    expect(CANCELLABLE_ORDER_STATUSES).toEqual([
      'SUPPLIER_CONFIRMATION_REQUIRED',
      'ORDER_CONFIRMED',
      'PREPARING',
      'READY_TO_SHIP',
      'DELIVERY_FAILED',
    ]);
  });

  it('allows cancellation before dispatch and after a failed delivery', () => {
    expect(canCancelOrder('SUPPLIER_CONFIRMATION_REQUIRED')).toBe(true);
    expect(canCancelOrder('PREPARING')).toBe(true);
    expect(canCancelOrder('DELIVERY_FAILED')).toBe(true);
  });

  it('blocks cancellation for terminal and in-transit statuses', () => {
    expect(canCancelOrder('OUT_FOR_DELIVERY')).toBe(false);
    expect(canCancelOrder('DELIVERED')).toBe(false);
    expect(canCancelOrder('CANCELLED')).toBe(false);
    expect(canCancelOrder('SUPPLIER_UNAVAILABLE')).toBe(false);
  });
});

describe('order status helpers', () => {
  it('treats workflow statuses as open', () => {
    expect(isOpenOrderStatus('SUPPLIER_CONFIRMATION_REQUIRED')).toBe(true);
    expect(isOpenOrderStatus('OUT_FOR_DELIVERY')).toBe(true);
    expect(isOpenOrderStatus('COMPLETED')).toBe(false);
    expect(isOpenOrderStatus('CANCELLED')).toBe(false);
  });

  it('uses translated labels for known statuses and a translated unknown fallback', () => {
    expect(orderStatusLabel('ORDER_CONFIRMED', t)).toBe('statusOrderConfirmed');
    expect(orderStatusLabel('SOMETHING_NEW', t)).toBe('statusUnknown:status=Something new');
  });

  it('uses translated hints for known and unknown statuses', () => {
    expect(orderStatusHint('SUPPLIER_CONFIRMATION_REQUIRED', t)).toBe('orderStatusSupplierConfirmation');
    expect(orderStatusHint('CANCELLED', t)).toBe('orderStatusCancelled');
    expect(orderStatusHint('SOMETHING_NEW', t)).toBe('orderStatusDefault');
  });

  it('gives every workflow status a next-step line', () => {
    expect(orderJourneyNextStep('SUPPLIER_CONFIRMATION_REQUIRED', t)).toBe('journeyNextSupplier');
    expect(orderJourneyNextStep('ORDER_CONFIRMED', t)).toBe('journeyNextConfirmed');
    expect(orderJourneyNextStep('PREPARING', t)).toBe('journeyNextPreparing');
    expect(orderJourneyNextStep('READY_TO_SHIP', t)).toBe('journeyNextReady');
    expect(orderJourneyNextStep('OUT_FOR_DELIVERY', t)).toBe('journeyNextOut');
    expect(orderJourneyNextStep('DELIVERED', t)).toBe('journeyNextDelivered');
    expect(orderJourneyNextStep('COMPLETED', t)).toBe('journeyNextCompleted');
  });

  it('gives terminal and problem statuses their own next-step line', () => {
    expect(orderJourneyNextStep('SUPPLIER_UNAVAILABLE', t)).toBe('journeyNextUnavailable');
    expect(orderJourneyNextStep('DELIVERY_FAILED', t)).toBe('journeyNextFailed');
    expect(orderJourneyNextStep('RETURNED', t)).toBe('journeyNextReturned');
    expect(orderJourneyNextStep('CANCELLED', t)).toBe('journeyNextCancelled');
    expect(orderJourneyNextStep('SOMETHING_NEW', t)).toBe('journeyNextDefault');
  });
});

describe('orderProgress', () => {
  it('counts the completed steps of an in-flight order', () => {
    expect(orderProgress('SUPPLIER_CONFIRMATION_REQUIRED')).toEqual({ stage: 0, tone: 'progress' });
    expect(orderProgress('ORDER_CONFIRMED')).toEqual({ stage: 1, tone: 'progress' });
    expect(orderProgress('PREPARING')).toEqual({ stage: 2, tone: 'progress' });
    expect(orderProgress('READY_TO_SHIP')).toEqual({ stage: 2, tone: 'progress' });
    expect(orderProgress('OUT_FOR_DELIVERY')).toEqual({ stage: 3, tone: 'progress' });
  });

  it('marks delivered orders as done across the whole track', () => {
    expect(orderProgress('DELIVERED')).toEqual({ stage: 4, tone: 'done' });
    expect(orderProgress('COMPLETED')).toEqual({ stage: 4, tone: 'done' });
  });

  it('flags problem and closed statuses without a track', () => {
    expect(orderProgress('SUPPLIER_UNAVAILABLE')).toEqual({ stage: null, tone: 'issue' });
    expect(orderProgress('DELIVERY_FAILED')).toEqual({ stage: null, tone: 'issue' });
    expect(orderProgress('RETURNED')).toEqual({ stage: null, tone: 'muted' });
    expect(orderProgress('CANCELLED')).toEqual({ stage: null, tone: 'muted' });
  });

  it('falls back to a neutral entry for an unknown status', () => {
    expect(orderProgress('SOMETHING_NEW')).toEqual({ stage: null, tone: 'muted' });
  });

  it('exposes exactly the four track labels in order', () => {
    expect(ORDER_PROGRESS_STEP_KEYS).toEqual([
      'stageConfirmed',
      'stagePreparing',
      'stageOnTheWay',
      'stageDelivered',
    ]);
  });
});

describe('order badge tones', () => {
  it('colours the order status only by its family', () => {
    expect(orderBadgeTone('SUPPLIER_CONFIRMATION_REQUIRED')).toBe('progress');
    expect(orderBadgeTone('PREPARING')).toBe('progress');
    expect(orderBadgeTone('OUT_FOR_DELIVERY')).toBe('progress');
    expect(orderBadgeTone('COMPLETED')).toBe('done');
    expect(orderBadgeTone('SUPPLIER_UNAVAILABLE')).toBe('issue');
    expect(orderBadgeTone('DELIVERY_FAILED')).toBe('issue');
    expect(orderBadgeTone('RETURNED')).toBe('neutral');
    expect(orderBadgeTone('CANCELLED')).toBe('neutral');
    expect(orderBadgeTone('SOMETHING_NEW')).toBe('neutral');
  });

  it('keeps unpaid COD orders quiet and flags only real payment problems', () => {
    expect(paymentBadgeTone('NOT_PAID')).toBe('neutral');
    expect(paymentBadgeTone('PAYMENT_CONFIRMED')).toBe('neutral');
    expect(paymentBadgeTone('CASH_COLLECTED')).toBe('neutral');
    expect(paymentBadgeTone('CASH_COLLECTION_PENDING')).toBe('attention');
    expect(paymentBadgeTone('CUSTOMER_REFUSED_TO_PAY')).toBe('issue');
    expect(paymentBadgeTone('PAYMENT_FAILED')).toBe('issue');
  });

  it('does not repeat the order colour on the delivery chip', () => {
    expect(deliveryBadgeTone('NOT_ASSIGNED')).toBe('neutral');
    expect(deliveryBadgeTone('DELIVERED')).toBe('neutral');
    expect(deliveryBadgeTone('RETURNED')).toBe('neutral');
    expect(deliveryBadgeTone('OUT_FOR_DELIVERY')).toBe('progress');
    expect(deliveryBadgeTone('DELIVERY_FAILED')).toBe('issue');
  });

  it('labels payment and delivery statuses from the shared translation keys', () => {
    expect(paymentStatusLabel('NOT_PAID', t)).toBe('statusNotPaid');
    expect(paymentStatusLabel('CASH_COLLECTION_PENDING', t)).toBe(
      'statusCashCollectionPending',
    );
    expect(deliveryStatusLabel('DELIVERED', t)).toBe('statusDelivered');
    expect(deliveryStatusLabel('NOT_ASSIGNED', t)).toBe('statusNotAssigned');
    expect(paymentStatusLabel('SOMETHING_NEW', t)).toBe(
      'statusUnknown:status=Something new',
    );
  });
});
