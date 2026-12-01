/**
 * Icon, tint and category for a notification event type.
 *
 * Shared by the header bell tray and the notification center so the same event
 * never looks different depending on where it is read. Server types are free
 * form strings, so the mapping is substring based and ordered from most to
 * least specific.
 */
import {
  FiAlertCircle,
  FiBell,
  FiCheckCircle,
  FiCreditCard,
  FiFileText,
  FiPackage,
  FiRefreshCw,
  FiTruck,
  FiXCircle,
} from 'react-icons/fi';
import type { IconType } from 'react-icons';

export type NotificationCategoryKey =
  | 'notificationTypeQuotation'
  | 'notificationTypeOrder'
  | 'notificationTypePayment'
  | 'notificationTypeSupplier'
  | 'notificationTypeCancellation'
  | 'notificationTypeUpdate';

export interface NotificationVisual {
  Icon: IconType;
  chipClass: string;
  labelClass: string;
  categoryKey: NotificationCategoryKey;
}

export function notificationVisual(type: string): NotificationVisual {
  const value = type.toUpperCase();

  if (value.includes('CANCEL') || value.includes('REJECT')) {
    return {
      Icon: FiXCircle,
      chipClass: 'bg-error-soft text-error ring-error/15',
      labelClass: 'text-error',
      categoryKey: 'notificationTypeCancellation',
    };
  }
  if (value.includes('PAYMENT') || value.includes('CASH_COLLECTION')) {
    return {
      Icon: FiCreditCard,
      chipClass: 'bg-success-soft text-success ring-success/15',
      labelClass: 'text-success',
      categoryKey: 'notificationTypePayment',
    };
  }
  if (value.includes('DELIVER') || value.includes('OUT_FOR')) {
    return {
      Icon: FiTruck,
      chipClass: 'bg-amber-50 text-warm-hover ring-warm/15',
      labelClass: 'text-warm-hover',
      categoryKey: 'notificationTypeOrder',
    };
  }
  if (value.includes('SUPPLIER')) {
    return {
      Icon: FiAlertCircle,
      chipClass: 'bg-purple-50 text-purple-700 ring-purple-500/15',
      labelClass: 'text-purple-700',
      categoryKey: 'notificationTypeSupplier',
    };
  }
  if (value.includes('ACCEPT')) {
    return {
      Icon: FiCheckCircle,
      chipClass: 'bg-success-soft text-success ring-success/15',
      labelClass: 'text-success',
      categoryKey: value.includes('QUOTATION')
        ? 'notificationTypeQuotation'
        : 'notificationTypeOrder',
    };
  }
  if (value.includes('CHANGE')) {
    return {
      Icon: FiRefreshCw,
      chipClass: 'bg-amber-50 text-warm-hover ring-warm/15',
      labelClass: 'text-warm-hover',
      categoryKey: 'notificationTypeQuotation',
    };
  }
  if (value.includes('QUOTATION') || value.includes('REQUEST')) {
    return {
      Icon: FiFileText,
      chipClass: 'bg-primary-light text-primary ring-primary/15',
      labelClass: 'text-primary',
      categoryKey: 'notificationTypeQuotation',
    };
  }
  if (value.includes('ORDER') || value.includes('CONFIRM')) {
    return {
      Icon: FiPackage,
      chipClass: 'bg-amber-50 text-warm-hover ring-warm/15',
      labelClass: 'text-warm-hover',
      categoryKey: 'notificationTypeOrder',
    };
  }

  return {
    Icon: FiBell,
    chipClass: 'bg-paper text-muted ring-gray-200',
    labelClass: 'text-muted',
    categoryKey: 'notificationTypeUpdate',
  };
}
