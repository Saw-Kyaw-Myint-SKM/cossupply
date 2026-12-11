/**
 * Status pill for the customer order pages.
 *
 * Same geometry as the catalog StatusBadge, but with the order palette: the
 * order status is the only coloured pill on a card, while payment and
 * delivery stay quiet unless something needs the customer. Admin screens keep
 * using the catalog badge, so their denser tables are unaffected.
 */
import { useI18n } from '../../../lib/i18n-context';
import {
  ORDER_BADGE_TONE_CLASSES,
  deliveryBadgeTone,
  deliveryStatusLabel,
  orderBadgeTone,
  orderStatusLabel,
  paymentBadgeTone,
  paymentStatusLabel,
} from '../lib/orderDisplay';

export type OrderPillKind = 'order' | 'payment' | 'delivery';

export default function OrderStatusPill({
  status,
  kind = 'order',
  className = '',
}: {
  status: string;
  kind?: OrderPillKind;
  className?: string;
}) {
  const { t } = useI18n();

  const label =
    kind === 'payment'
      ? paymentStatusLabel(status, t)
      : kind === 'delivery'
        ? deliveryStatusLabel(status, t)
        : orderStatusLabel(status, t);

  const tone =
    kind === 'payment'
      ? paymentBadgeTone(status)
      : kind === 'delivery'
        ? deliveryBadgeTone(status)
        : orderBadgeTone(status);

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium leading-relaxed ring-1 ring-inset ${ORDER_BADGE_TONE_CLASSES[tone]} ${className}`}
    >
      {label}
    </span>
  );
}
