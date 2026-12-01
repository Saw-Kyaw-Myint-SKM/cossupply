/**
 * One "next action" area for the whole order workflow.
 *
 * Supplier confirmation, every delivery step and cancellation all live here,
 * inside the status-history card, so an admin never has to hunt across panels
 * for the button that moves the order forward. The available buttons are
 * derived from the current status only — a closed order shows no actions.
 */
import { useState, type FormEvent } from 'react';
import { FiAlertTriangle, FiCheck, FiTruck, FiXCircle } from 'react-icons/fi';
import {
  Alert,
  dangerButtonClass,
  describeRequestError,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  textareaClass,
} from '../../../components/catalog-ui/CatalogUi';
import {
  cancelOrder,
  confirmSupplier,
  updateDeliveryStatus,
  type DeliveryWorkflowStatus,
} from '../api/orderAdminApi';
import { canCancelOrder } from '../../orders/lib/orderDisplay';
import type { OrderDetail } from '../../orders/api/ordersApi';

type Panel =
  | { kind: 'confirm' }
  | { kind: 'unavailable' }
  | { kind: 'cancel' }
  | { kind: 'delivery'; target: DeliveryWorkflowStatus }
  | null;

interface DeliveryStep {
  target: DeliveryWorkflowStatus;
  label: string;
  danger?: boolean;
}

interface Props {
  order: OrderDetail;
  onOrderUpdated: (order: OrderDetail) => void;
  onNotice: (message: string) => void;
}

function deliverySteps(order: OrderDetail): DeliveryStep[] {
  switch (order.order_status) {
    case 'PREPARING':
      return [{ target: 'READY_TO_SHIP', label: 'Mark ready to ship' }];
    case 'READY_TO_SHIP':
      return [{ target: 'OUT_FOR_DELIVERY', label: 'Dispatch for delivery' }];
    case 'OUT_FOR_DELIVERY':
      return [
        { target: 'DELIVERED', label: 'Delivered in full' },
        { target: 'DELIVERY_FAILED', label: 'Delivery failed', danger: true },
        { target: 'RETURNED', label: 'Return order', danger: true },
      ];
    case 'DELIVERY_FAILED':
      return [
        { target: 'READY_TO_SHIP', label: 'Prepare re-delivery' },
        { target: 'RETURNED', label: 'Return order', danger: true },
      ];
    case 'DELIVERED':
      return [{ target: 'RETURNED', label: 'Return order', danger: true }];
    default:
      return [];
  }
}

function panelCopy(panel: Panel) {
  if (panel?.kind === 'confirm') {
    return {
      title: 'Confirm supplier availability',
      hint: 'The order moves to Preparing. Both steps are recorded in the status history.',
      placeholder: 'e.g. Supplier confirmed stock and delivery date over Viber.',
      required: false,
    };
  }
  if (panel?.kind === 'unavailable') {
    return {
      title: 'Mark supplier unavailable',
      hint: 'The order closes at Supplier unavailable. Add what the supplier said.',
      placeholder: 'e.g. Supplier has no stock until next month.',
      required: true,
    };
  }
  if (panel?.kind === 'cancel') {
    return {
      title: 'Cancel this order',
      hint: 'The customer will see the cancelled status. Add the reason.',
      placeholder: 'e.g. Customer asked to cancel before dispatch.',
      required: true,
    };
  }
  switch (panel?.target) {
    case 'READY_TO_SHIP':
      return {
        title: 'Mark ready to ship?',
        hint: 'The order moves to Ready to ship and the customer is notified.',
        placeholder: 'Optional note for the status history.',
        required: false,
      };
    case 'OUT_FOR_DELIVERY':
      return {
        title: 'Dispatch this order?',
        hint: 'Add the carrier and tracking number if you have them.',
        placeholder: 'Optional note for the status history.',
        required: false,
      };
    case 'DELIVERED':
      return {
        title: 'Confirm full delivery?',
        hint: 'Record who received the order. Cash collection unlocks next.',
        placeholder: 'Optional note for the status history.',
        required: false,
      };
    case 'DELIVERY_FAILED':
      return {
        title: 'Record a failed delivery?',
        hint: 'Explain what happened so the team can follow up.',
        placeholder: 'e.g. Customer was not at home.',
        required: true,
      };
    default:
      return {
        title: 'Return this order?',
        hint: 'Explain why the order is going back.',
        placeholder: 'e.g. Customer rejected the goods at the door.',
        required: true,
      };
  }
}

export default function OrderNextActions({
  order,
  onOrderUpdated,
  onNotice,
}: Props) {
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [receivedBy, setReceivedBy] = useState('');
  const [partner, setPartner] = useState('');
  const [tracking, setTracking] = useState('');

  const awaitingSupplier = order.order_status === 'SUPPLIER_CONFIRMATION_REQUIRED';
  const cancellable = canCancelOrder(order.order_status);
  const steps = deliverySteps(order);
  const hasActions = awaitingSupplier || cancellable || steps.length > 0;

  if (!hasActions && panel === null) return null;

  const open = (next: Exclude<Panel, null>) => {
    setPanel(next);
    setNote('');
    setError(null);
    setReceivedBy('');
    setPartner('');
    setTracking('');
  };

  const close = () => {
    setPanel(null);
    setNote('');
    setError(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!panel) return;

    const trimmed = note.trim();

    if (
      (panel.kind === 'unavailable' || panel.kind === 'cancel') &&
      trimmed.length < 3
    ) {
      setError(
        panel.kind === 'unavailable'
          ? 'Add a short note explaining why the supplier cannot fulfil this order.'
          : 'Add a reason for cancelling this order.',
      );
      return;
    }

    if (panel.kind === 'delivery') {
      if (
        (panel.target === 'DELIVERY_FAILED' || panel.target === 'RETURNED') &&
        trimmed.length < 3
      ) {
        setError('Explain why the delivery failed or was returned.');
        return;
      }

      if (panel.target === 'DELIVERED' && receivedBy.trim().length < 2) {
        setError('Record who received the full delivery.');
        return;
      }
    }

    setBusy(true);
    setError(null);

    if (panel.kind === 'delivery') {
      const response = await updateDeliveryStatus(order.id, {
        status: panel.target,
        note: trimmed,
        received_by: receivedBy,
        delivery_partner: partner,
        tracking_number: tracking,
      });

      if (response.success && response.data) {
        onOrderUpdated(response.data.order);
        onNotice(
          panel.target === 'DELIVERED'
            ? 'Full delivery recorded. Record the cash collection next.'
            : 'Delivery status updated.',
        );
        close();
      } else {
        setError(describeRequestError(response, 'Could not update the delivery status.'));
      }

      setBusy(false);
      return;
    }

    const response =
      panel.kind === 'confirm'
        ? await confirmSupplier(order.id, 'CONFIRMED', trimmed)
        : panel.kind === 'unavailable'
          ? await confirmSupplier(order.id, 'UNAVAILABLE', trimmed)
          : await cancelOrder(order.id, trimmed);

    if (response.success && response.data) {
      onOrderUpdated(response.data.order);
      onNotice(
        panel.kind === 'confirm'
          ? 'Supplier confirmed. The order moved to PREPARING.'
          : panel.kind === 'unavailable'
            ? 'Supplier marked unavailable. The order is closed for confirmation.'
            : 'Order cancelled.',
      );
      close();
    } else {
      setError(
        describeRequestError(
          response,
          panel.kind === 'confirm'
            ? 'Could not record the supplier confirmation.'
            : panel.kind === 'unavailable'
              ? 'Could not mark the supplier unavailable.'
              : 'Could not cancel this order.',
        ),
      );
    }

    setBusy(false);
  };

  const copy = panelCopy(panel);

  return (
    <div className="mt-4 border-t border-line/50 pt-4">
      {panel === null ? (
        <>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-subtle">
            Next action
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {awaitingSupplier ? (
              <>
                <button
                  type="button"
                  onClick={() => open({ kind: 'confirm' })}
                  className={primaryButtonClass}
                >
                  <FiCheck aria-hidden="true" className="mr-1.5 h-4 w-4" />
                  Supplier confirmed
                </button>
                <button
                  type="button"
                  onClick={() => open({ kind: 'unavailable' })}
                  className={secondaryButtonClass}
                >
                  <FiAlertTriangle aria-hidden="true" className="mr-1.5 h-4 w-4" />
                  Supplier unavailable
                </button>
              </>
            ) : null}

            {steps.map((step) => (
              <button
                key={step.target}
                type="button"
                onClick={() => open({ kind: 'delivery', target: step.target })}
                className={step.danger ? dangerButtonClass : primaryButtonClass}
              >
                {step.danger ? (
                  <FiXCircle aria-hidden="true" className="mr-1.5 h-4 w-4" />
                ) : (
                  <FiTruck aria-hidden="true" className="mr-1.5 h-4 w-4" />
                )}
                {step.label}
              </button>
            ))}

            {cancellable ? (
              <button
                type="button"
                onClick={() => open({ kind: 'cancel' })}
                className={`${dangerButtonClass} sm:ml-auto`}
              >
                <FiXCircle aria-hidden="true" className="mr-1.5 h-4 w-4" />
                Cancel order
              </button>
            ) : null}
          </div>
        </>
      ) : (
        <form className="space-y-3" onSubmit={(event) => void submit(event)}>
          <div>
            <p className="text-sm font-semibold text-ink">{copy.title}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">{copy.hint}</p>
          </div>

          {panel.kind === 'delivery' && panel.target === 'OUT_FOR_DELIVERY' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="next-partner" className="block text-xs font-medium text-ink">
                  Delivery partner (optional)
                </label>
                <input
                  id="next-partner"
                  type="text"
                  value={partner}
                  onChange={(event) => setPartner(event.target.value)}
                  className={`${inputClass(false)} mt-1 w-full`}
                  placeholder="e.g. Royal Express"
                />
              </div>
              <div>
                <label htmlFor="next-tracking" className="block text-xs font-medium text-ink">
                  Tracking number (optional)
                </label>
                <input
                  id="next-tracking"
                  type="text"
                  value={tracking}
                  onChange={(event) => setTracking(event.target.value)}
                  className={`${inputClass(false)} mt-1 w-full`}
                  placeholder="e.g. TRK-9012"
                />
              </div>
            </div>
          ) : null}

          {panel.kind === 'delivery' && panel.target === 'DELIVERED' ? (
            <div>
              <label htmlFor="next-received-by" className="block text-xs font-medium text-ink">
                Received by<span className="text-error"> *</span>
              </label>
              <input
                id="next-received-by"
                type="text"
                value={receivedBy}
                onChange={(event) => setReceivedBy(event.target.value)}
                required
                minLength={2}
                maxLength={255}
                className={`${inputClass(false)} mt-1 w-full`}
              />
            </div>
          ) : null}

          <div>
            <label htmlFor="next-note" className="block text-xs font-medium text-ink">
              {panel.kind === 'cancel' || panel.kind === 'unavailable'
                ? 'Reason'
                : panel.kind === 'delivery' && copy.required
                  ? 'Note'
                  : 'Note (optional)'}
              {copy.required ? <span className="text-error"> *</span> : null}
            </label>
            <textarea
              id="next-note"
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={2000}
              required={copy.required}
              minLength={copy.required ? 3 : undefined}
              className={`${textareaClass} mt-1`}
              placeholder={copy.placeholder}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              className={
                panel.kind === 'confirm' || panel.kind === 'delivery'
                  ? primaryButtonClass
                  : dangerButtonClass
              }
            >
              {busy
                ? 'Saving…'
                : panel.kind === 'confirm'
                  ? 'Confirm supplier'
                  : panel.kind === 'unavailable'
                    ? 'Mark unavailable'
                    : panel.kind === 'cancel'
                      ? 'Cancel order'
                      : 'Save delivery step'}
            </button>
            <button type="button" onClick={close} disabled={busy} className={secondaryButtonClass}>
              Go back
            </button>
          </div>

          {error ? (
            <Alert tone="error">
              <p>{error}</p>
            </Alert>
          ) : null}
        </form>
      )}
    </div>
  );
}
