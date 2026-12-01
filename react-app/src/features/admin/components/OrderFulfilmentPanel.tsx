/**
 * Admin delivery and payment cards (Tasks 10 + 14).
 *
 * Delivery is shown as a read-only record — where the order goes, when it is
 * expected and who carries it. The buttons that move the order through the
 * delivery workflow live in the order's single "next action" area so every
 * status change is issued from one place.
 *
 * Payment keeps its own actions because cash is collected against the COD
 * record: full collection only, after full delivery, and confirming payment
 * completes the order. All actions return the refreshed order.
 */
import { useState, type FormEvent } from 'react';
import { FiAlertTriangle, FiCreditCard, FiDownload, FiFileText, FiTruck } from 'react-icons/fi';
import {
  Alert,
  StatusBadge,
  dangerButtonClass,
  describeRequestError,
  formatStatusLabel,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  textareaClass,
} from '../../../components/catalog-ui/CatalogUi';
import { formatMMK } from '../../../lib/money';
import {
  collectCash,
  confirmCashPayment,
  downloadOrderInvoice,
  downloadOrderReceipt,
  generateOrderInvoice,
  recordCustomerRefusal,
  type RefusalDeliveryOutcome,
} from '../api/orderAdminApi';
import type { OrderDetail } from '../../orders/api/ordersApi';
import {
  formatOrderDate,
  formatOrderDateTime,
  paymentMethodLabel,
} from '../../orders/lib/orderDisplay';
import { saveDownloadedFile } from '../../../lib/downloadFile';
import { OrderPanel, PanelNote } from './OrderPanel';

type Panel = { kind: 'cash' } | { kind: 'confirm' } | { kind: 'refused' } | null;

interface Props {
  order: OrderDetail;
  onOrderUpdated: (order: OrderDetail) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
  /** Render only one card so the page can place Delivery and Payment apart. */
  section?: 'delivery' | 'payment' | 'all';
}

const LABEL = 'text-[11px] font-medium uppercase tracking-wide text-subtle';

function panelTitle(panel: Panel): string {
  if (!panel) return '';
  if (panel.kind === 'cash') return 'Record full cash collection';
  if (panel.kind === 'confirm') return 'Verify and confirm payment';
  return 'Record customer refusal';
}

export default function OrderFulfilmentPanel({
  order,
  onOrderUpdated,
  onNotice,
  onError,
  section = 'all',
}: Props) {
  const payment = order.cash_payment;
  const delivery = order.delivery;

  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [note, setNote] = useState('');
  const [amount, setAmount] = useState('');
  const [receiver, setReceiver] = useState('');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [outcome, setOutcome] = useState<RefusalDeliveryOutcome>('DELIVERY_FAILED');
  const [responsible, setResponsible] = useState('');

  const [downloading, setDownloading] = useState(false);
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);
  const [generatingInvoice, setGeneratingInvoice] = useState(false);

  const canCollect =
    order.order_status === 'DELIVERED' &&
    (payment?.status === 'CASH_COLLECTION_PENDING' || payment?.status === 'NOT_PAID');
  const canConfirm =
    order.order_status === 'DELIVERED' && payment?.status === 'CASH_COLLECTED';
  const canRefuse =
    order.order_status === 'OUT_FOR_DELIVERY' &&
    (payment?.status === 'CASH_COLLECTION_PENDING' || payment?.status === 'NOT_PAID');
  const canDownloadReceipt = payment?.receipt_available === true;
  const canIssueInvoice =
    order.order_status !== 'SUPPLIER_CONFIRMATION_REQUIRED' &&
    order.order_status !== 'SUPPLIER_UNAVAILABLE' &&
    order.order_status !== 'CANCELLED';
  const isClosed =
    order.order_status === 'CANCELLED' ||
    order.order_status === 'SUPPLIER_UNAVAILABLE' ||
    order.order_status === 'RETURNED';
  const isComplete = order.order_status === 'COMPLETED';
  const hasPaymentActions = canCollect || canConfirm || canRefuse || canDownloadReceipt;

  const reset = () => {
    setPanel(null);
    setError(null);
    setNote('');
    setAmount('');
    setReceiver('');
    setReceiptNumber('');
    setOutcome('DELIVERY_FAILED');
    setResponsible('');
  };

  const openCash = () => {
    reset();
    setPanel({ kind: 'cash' });
    setAmount(payment ? String(payment.amount_due) : '');
    setReceiver(payment?.received_by ?? '');
    setReceiptNumber(payment?.receipt_number ?? '');
  };

  const openConfirm = () => {
    reset();
    setPanel({ kind: 'confirm' });
  };

  const openRefused = () => {
    reset();
    setPanel({ kind: 'refused' });
    setOutcome('DELIVERY_FAILED');
  };

  const succeed = (updated: OrderDetail, message: string) => {
    onOrderUpdated(updated);
    onNotice(message);
    reset();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!panel) return;

    const trimmedNote = note.trim();
    setBusy(true);
    setError(null);

    if (panel.kind === 'cash') {
      const collected = Number(amount);

      if (!Number.isInteger(collected) || collected < 1) {
        setError('Enter the cash amount as a whole number of MMK.');
        setBusy(false);
        return;
      }

      if (payment && collected !== payment.amount_due) {
        setError(`Full payment only: collect exactly ${formatMMK(payment.amount_due)} MMK.`);
        setBusy(false);
        return;
      }

      if (receiver.trim().length < 2) {
        setError('Record who received the cash.');
        setBusy(false);
        return;
      }

      const response = await collectCash(order.id, {
        amount_collected: collected,
        received_by: receiver,
        receipt_number: receiptNumber,
        note: trimmedNote,
      });

      if (response.success && response.data) {
        succeed(
          response.data.order,
          'Cash collection recorded. The receipt is ready to download.',
        );
      } else {
        setError(describeRequestError(response, 'Could not record the cash collection.'));
      }

      setBusy(false);
      return;
    }

    if (panel.kind === 'confirm') {
      const response = await confirmCashPayment(order.id, trimmedNote);

      if (response.success && response.data) {
        succeed(response.data.order, 'Payment confirmed. The order is COMPLETED.');
      } else {
        setError(describeRequestError(response, 'Could not confirm the payment.'));
      }

      setBusy(false);
      return;
    }

    if (responsible.trim().length < 2) {
      setError('Record the admin or receiver who handled the refusal.');
      setBusy(false);
      return;
    }

    if (trimmedNote.length < 3) {
      setError('Explain why the customer refused to pay.');
      setBusy(false);
      return;
    }

    const response = await recordCustomerRefusal(order.id, {
      delivery_outcome: outcome,
      responsible_person: responsible,
      note: trimmedNote,
    });

    if (response.success && response.data) {
      succeed(response.data.order, 'Customer refusal recorded with the delivery outcome.');
    } else {
      setError(describeRequestError(response, 'Could not record the payment refusal.'));
    }

    setBusy(false);
  };

  const downloadReceipt = async () => {
    setDownloading(true);
    onError('');

    const response = await downloadOrderReceipt(order.id);

    if (response.success && response.data) {
      saveDownloadedFile(response.data);
    } else {
      onError(response.message ?? 'The receipt could not be downloaded.');
    }

    setDownloading(false);
  };

  const downloadInvoice = async () => {
    setDownloadingInvoice(true);
    onError('');

    const response = await downloadOrderInvoice(order.id);

    if (response.success && response.data) {
      saveDownloadedFile(response.data);
    } else {
      onError(response.message ?? 'The invoice could not be downloaded.');
    }

    setDownloadingInvoice(false);
  };

  const generateInvoice = async () => {
    setGeneratingInvoice(true);
    onError('');

    const response = await generateOrderInvoice(order.id);

    if (response.success && response.data) {
      onOrderUpdated(response.data.order);
      onNotice('Invoice generated.');
    } else {
      onError(response.message ?? 'The invoice could not be generated.');
    }

    setGeneratingInvoice(false);
  };

  const deliveryCard = (
      <OrderPanel
        tone="emerald"
        icon={<FiTruck className="h-4 w-4" />}
        title="Delivery"
        meta={delivery ? <StatusBadge status={delivery.delivery_status} /> : null}
      >
        {delivery ? (
          <div className="space-y-4">
            <div>
              <p className={LABEL}>Ship to</p>
              <p className="mt-1 text-sm font-medium text-ink">
                {delivery.delivery_contact_name}
                <span className="ml-2 font-normal text-muted">{delivery.delivery_phone}</span>
              </p>
              <p className="mt-1 text-sm leading-relaxed text-muted">
                {delivery.delivery_address}
                <br />
                {delivery.city}
                {delivery.township ? `, ${delivery.township}` : ''}
                {delivery.landmark ? ` · ${delivery.landmark}` : ''}
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-4 border-t border-line/50 pt-3 text-sm">
              <div>
                <dt className={LABEL}>Expected</dt>
                <dd className="mt-1 text-ink">
                  {delivery.estimated_delivery_date
                    ? formatOrderDate(delivery.estimated_delivery_date)
                    : 'Not scheduled'}
                </dd>
                {delivery.delivered_at ? (
                  <dd className="text-xs text-muted">
                    Delivered {formatOrderDateTime(delivery.delivered_at)}
                  </dd>
                ) : null}
              </div>
              <div>
                <dt className={LABEL}>Carrier</dt>
                <dd className="mt-1 text-ink">{delivery.delivery_partner ?? 'Not assigned'}</dd>
                {delivery.tracking_number ? (
                  <dd className="font-mono text-xs text-muted">{delivery.tracking_number}</dd>
                ) : null}
              </div>
            </dl>

            {delivery.customer_note ? (
              <p className="border-l-2 border-line/70 pl-2.5 text-xs leading-relaxed text-muted">
                {delivery.customer_note}
              </p>
            ) : null}
          </div>
        ) : (
          <PanelNote>No delivery record for this order.</PanelNote>
        )}

      </OrderPanel>
  );

  const paymentCard = (
      <OrderPanel
        tone="amber"
        icon={<FiCreditCard className="h-4 w-4" />}
        title="Payment"
        meta={payment ? <StatusBadge status={payment.status} /> : null}
      >
        {payment ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-amber-50/60 px-4 py-3 ring-1 ring-inset ring-amber-200/60">
              <div className="flex items-baseline justify-between gap-4">
                <p className={LABEL}>Amount due</p>
                <p className="text-xs text-muted">{paymentMethodLabel(order.payment_method)}</p>
              </div>
              <p className="mt-0.5 font-mono text-2xl font-semibold tabular-nums text-ink">
                {formatMMK(payment.amount_due)}{' '}
                <span className="text-sm font-medium text-muted">MMK</span>
              </p>

              <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-amber-200/60 pt-2.5 text-xs">
                <div>
                  <dt className="text-amber-900/70">Collected</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-ink">
                    {formatMMK(payment.amount_collected)} MMK
                  </dd>
                </div>
                <div className="text-right">
                  <dt className="text-amber-900/70">Remaining</dt>
                  <dd className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
                    {formatMMK(payment.amount_remaining)} MMK
                  </dd>
                </div>
              </dl>
            </div>

            <dl className="space-y-1.5 text-xs">
              {payment.receipt_number ? (
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted">Receipt</dt>
                  <dd className="font-mono text-ink">{payment.receipt_number}</dd>
                </div>
              ) : null}
              {payment.collected_at ? (
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted">Collected on</dt>
                  <dd className="text-ink">{formatOrderDateTime(payment.collected_at)}</dd>
                </div>
              ) : null}
            </dl>
          </div>
        ) : (
          <PanelNote>No cash payment record for this order.</PanelNote>
        )}

        <div className="mt-4 space-y-2 border-t border-line/50 pt-4">
          {canCollect ? (
            <button type="button" onClick={openCash} className={`${primaryButtonClass} w-full`}>
              Record cash collection
            </button>
          ) : null}
          {canConfirm ? (
            <button type="button" onClick={openConfirm} className={`${primaryButtonClass} w-full`}>
              Verify and confirm payment
            </button>
          ) : null}
          {canRefuse ? (
            <button type="button" onClick={openRefused} className={`${dangerButtonClass} w-full`}>
              <FiAlertTriangle aria-hidden="true" className="mr-1.5 h-4 w-4" />
              Customer refused to pay
            </button>
          ) : null}
          {canDownloadReceipt ? (
            <button
              type="button"
              onClick={() => void downloadReceipt()}
              disabled={downloading}
              className={`${secondaryButtonClass} w-full`}
            >
              <FiDownload aria-hidden="true" className="mr-1.5 h-4 w-4" />
              {downloading ? 'Downloading…' : 'Download receipt'}
            </button>
          ) : null}
          {!hasPaymentActions ? (
            <p className="text-xs leading-relaxed text-muted">
              {isComplete
                ? 'Payment confirmed — order complete.'
                : isClosed
                  ? 'Order closed — no cash collection is due.'
                  : 'Cash collection unlocks after delivery.'}
            </p>
          ) : null}
        </div>

        {panel?.kind === 'cash' ? (
          <form className="mt-4 border-t border-line/50 pt-4" onSubmit={(event) => void submit(event)}>
            <p className="text-sm font-semibold text-ink">{panelTitle(panel)}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Full payment only — the amount must equal the amount due.
            </p>

            <label htmlFor="cash-amount" className="mt-3 block text-xs font-medium text-ink">
              Amount collected (MMK)<span className="text-error"> *</span>
            </label>
            <input
              id="cash-amount"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
              className={`${inputClass(false)} mt-1 w-full font-mono tabular-nums`}
            />

            <label htmlFor="cash-receiver" className="mt-3 block text-xs font-medium text-ink">
              Received by<span className="text-error"> *</span>
            </label>
            <input
              id="cash-receiver"
              type="text"
              value={receiver}
              onChange={(event) => setReceiver(event.target.value)}
              required
              minLength={2}
              maxLength={255}
              className={`${inputClass(false)} mt-1 w-full`}
              placeholder="Admin or receiver name"
            />

            <label htmlFor="cash-receipt" className="mt-3 block text-xs font-medium text-ink">
              Receipt number
            </label>
            <input
              id="cash-receipt"
              type="text"
              value={receiptNumber}
              onChange={(event) => setReceiptNumber(event.target.value)}
              maxLength={100}
              className={`${inputClass(false)} mt-1 w-full font-mono`}
            />

            <label htmlFor="cash-note" className="mt-3 block text-xs font-medium text-ink">
              Note (optional)
            </label>
            <textarea
              id="cash-note"
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={2000}
              className={`${textareaClass} mt-1`}
            />

            <div className="mt-3 flex flex-wrap gap-2">
              <button type="submit" disabled={busy} className={primaryButtonClass}>
                {busy ? 'Saving…' : 'Record collection'}
              </button>
              <button type="button" onClick={reset} disabled={busy} className={secondaryButtonClass}>
                Cancel
              </button>
            </div>
          </form>
        ) : null}

        {panel?.kind === 'confirm' ? (
          <form className="mt-4 border-t border-line/50 pt-4" onSubmit={(event) => void submit(event)}>
            <p className="text-sm font-semibold text-ink">{panelTitle(panel)}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Confirming completes the delivered order and keeps the receipt available.
            </p>

            <label htmlFor="confirm-note" className="mt-3 block text-xs font-medium text-ink">
              Note (optional)
            </label>
            <textarea
              id="confirm-note"
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={2000}
              className={`${textareaClass} mt-1`}
              placeholder="e.g. Cash counted and verified against the receipt."
            />

            <div className="mt-3 flex flex-wrap gap-2">
              <button type="submit" disabled={busy} className={primaryButtonClass}>
                {busy ? 'Confirming…' : 'Confirm payment'}
              </button>
              <button type="button" onClick={reset} disabled={busy} className={secondaryButtonClass}>
                Cancel
              </button>
            </div>
          </form>
        ) : null}

        {panel?.kind === 'refused' ? (
          <form className="mt-4 border-t border-line/50 pt-4" onSubmit={(event) => void submit(event)}>
            <p className="text-sm font-semibold text-ink">{panelTitle(panel)}</p>

            <label htmlFor="refusal-outcome" className="mt-3 block text-xs font-medium text-ink">
              Delivery outcome<span className="text-error"> *</span>
            </label>
            <select
              id="refusal-outcome"
              value={outcome}
              onChange={(event) => setOutcome(event.target.value as RefusalDeliveryOutcome)}
              className={`${inputClass(false)} mt-1 w-full`}
            >
              <option value="DELIVERY_FAILED">Delivery failed</option>
              <option value="RETURNED">Returned</option>
            </select>

            <label htmlFor="refusal-responsible" className="mt-3 block text-xs font-medium text-ink">
              Responsible person<span className="text-error"> *</span>
            </label>
            <input
              id="refusal-responsible"
              type="text"
              value={responsible}
              onChange={(event) => setResponsible(event.target.value)}
              required
              minLength={2}
              maxLength={255}
              className={`${inputClass(false)} mt-1 w-full`}
            />

            <label htmlFor="refusal-note" className="mt-3 block text-xs font-medium text-ink">
              Note<span className="text-error"> *</span>
            </label>
            <textarea
              id="refusal-note"
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              required
              minLength={3}
              maxLength={2000}
              className={`${textareaClass} mt-1`}
              placeholder="Why did the customer refuse to pay?"
            />

            <div className="mt-3 flex flex-wrap gap-2">
              <button type="submit" disabled={busy} className={primaryButtonClass}>
                {busy ? 'Saving…' : 'Record refusal'}
              </button>
              <button type="button" onClick={reset} disabled={busy} className={secondaryButtonClass}>
                Cancel
              </button>
            </div>
          </form>
        ) : null}

        {error && panel !== null ? (
          <div className="mt-3">
            <Alert tone="error">
              <p>{error}</p>
            </Alert>
          </div>
        ) : null}

        <div className="mt-4 border-t border-line/50 pt-4">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-medium text-ink">
              <FiFileText aria-hidden="true" className="h-4 w-4 text-subtle" />
              Invoice
            </p>
            {order.invoice ? (
              <span className="text-xs text-muted">
                {formatStatusLabel(order.invoice.status)}
              </span>
            ) : null}
          </div>

          {order.invoice ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-sm font-semibold text-ink">
                  {order.invoice.invoice_number}
                </p>
                <p className="text-xs text-muted">
                  {order.invoice.status === 'VOID'
                    ? 'Voided when the order was cancelled'
                    : order.invoice.issued_at
                      ? `Issued ${formatOrderDateTime(order.invoice.issued_at)}`
                      : 'Issued'}
                </p>
              </div>
              {order.invoice.download_available ? (
                <button
                  type="button"
                  onClick={() => void downloadInvoice()}
                  disabled={downloadingInvoice}
                  className={secondaryButtonClass}
                >
                  <FiDownload aria-hidden="true" className="mr-1.5 h-4 w-4" />
                  {downloadingInvoice ? 'Downloading…' : 'Download'}
                </button>
              ) : null}
            </div>
          ) : canIssueInvoice ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs leading-relaxed text-muted">
                Issued automatically when the supplier confirms.
              </p>
              <button
                type="button"
                onClick={() => void generateInvoice()}
                disabled={generatingInvoice}
                className={secondaryButtonClass}
              >
                {generatingInvoice ? 'Generating…' : 'Generate invoice'}
              </button>
            </div>
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-muted">
              No invoice — issued once the supplier confirms.
            </p>
          )}
        </div>
      </OrderPanel>
  );

  return (
    <>
      {section !== 'payment' ? deliveryCard : null}
      {section !== 'delivery' ? paymentCard : null}
    </>
  );
}
