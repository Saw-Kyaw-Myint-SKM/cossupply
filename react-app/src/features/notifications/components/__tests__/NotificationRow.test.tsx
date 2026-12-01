import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import {
  DEFAULT_LOCALE,
  I18nProvider,
  translate,
} from '../../../../lib/i18n-context';
import type { AppNotification } from '../../api/notificationsApi';
import NotificationRow from '../NotificationRow';

const t = (key: Parameters<typeof translate>[1]) => translate(DEFAULT_LOCALE, key);

const base: AppNotification = {
  id: 1,
  type: 'ORDER_DELIVERED',
  title: 'Order delivered',
  message: 'Order ORD-2026-000055 was delivered in full.',
  data: null,
  quotation_id: null,
  order_id: 55,
  is_read: false,
  read_at: null,
  created_at: new Date().toISOString(),
};

function render(notification: AppNotification, href: string | null = '/orders/55'): string {
  return renderToString(
    <I18nProvider>
      <MemoryRouter>
        <ul>
          <NotificationRow
            notification={notification}
            href={href}
            onMarkRead={() => {}}
            onDelete={() => {}}
            isSelected={false}
            onToggleSelected={() => {}}
          />
        </ul>
      </MemoryRouter>
    </I18nProvider>,
  );
}

describe('NotificationRow', () => {
  it('shows title, message, category and actions for an unread row', () => {
    const html = render(base);

    expect(html).toContain('Order delivered');
    expect(html).toContain('Order ORD-2026-000055 was delivered in full.');
    expect(html).toContain(t('notificationTypeOrder'));
    expect(html).toContain(t('markRead'));
    expect(html).toContain(t('open'));
    expect(html).toContain('href="/orders/55"');
  });

  it('shows the full message instead of truncating it', () => {
    const longMessage =
      'Order ORD-2026-000055 was delivered in full. Cash collection is pending confirmation, and the receipt will be available once the payment is recorded.';
    const html = render({ ...base, message: longMessage });

    expect(html).toContain(longMessage);
    expect(html).not.toContain('line-clamp');
  });

  it('offers a delete action on every row', () => {
    expect(render(base)).toContain(t('deleteNotification'));
    expect(render({ ...base, is_read: true })).toContain(t('deleteNotification'));
  });

  it('exposes a selection checkbox for bulk actions', () => {
    const html = render(base);

    expect(html).toContain('type="checkbox"');
    expect(html).toContain('Select Order delivered');
  });

  it('drops the mark-read action once the row is read', () => {
    const html = render({ ...base, is_read: true, read_at: new Date().toISOString() });

    expect(html).not.toContain(t('markRead'));
    expect(html).toContain(t('open'));
  });

  it('maps the event type to a category instead of repeating the raw type', () => {
    const quotation = render({ ...base, type: 'QUOTATION_SENT', title: 'Your quotation is ready' });
    const payment = render({ ...base, type: 'PAYMENT_CONFIRMED', title: 'Payment confirmed' });
    const cancellation = render({ ...base, type: 'ORDER_CANCELLED', title: 'Order cancelled' });

    expect(quotation).toContain(t('notificationTypeQuotation'));
    expect(payment).toContain(t('notificationTypePayment'));
    expect(cancellation).toContain(t('notificationTypeCancellation'));
  });

  it('omits the open action when the event has no destination', () => {
    const html = render(base, null);

    expect(html).not.toContain(t('open'));
  });
});
