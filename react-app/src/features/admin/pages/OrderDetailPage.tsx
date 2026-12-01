/**
 * Admin order workspace (Task 09).
 *
 * The admin confirms supplier availability over Viber, then the server moves
 * the order through `ORDER_CONFIRMED → PREPARING`. An unavailable supplier is
 * recorded with a mandatory note, and any order in a cancellable status can
 * be cancelled with a reason. Every mutation returns the refreshed order so
 * the snapshot, status trail and actions stay canonical.
 *
 * The page is deliberately short: one order card (facts, actions, history),
 * one items-and-suppliers card, then delivery and payment side by side.
 * Anything that used to repeat — the delivery address, the cash amounts, the
 * item lines, the quotation reference — now appears once.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  FiArrowLeft,
  FiArrowRight,
  FiClock,
  FiMail,
  FiMessageCircle,
  FiPackage,
  FiPhone,
  FiShield,
} from 'react-icons/fi';
import {
  Alert,
  LoadingPanel,
  StatusBadge,
  describeLoadError,
  linkClass,
  primaryButtonClass,
  secondaryButtonClass,
  type LoadErrorState,
} from '../../../components/catalog-ui/CatalogUi';
import { formatMMK } from '../../../lib/money';
import { getAdminOrder } from '../api/orderAdminApi';
import OrderFulfilmentPanel from '../components/OrderFulfilmentPanel';
import OrderNextActions from '../components/OrderNextActions';
import OrderStatusHistory from '../components/OrderStatusHistory';
import { OrderPanel, PanelNote } from '../components/OrderPanel';
import type {
  OrderDetail,
  OrderItem,
  OrderSupplierGroup,
} from '../../orders/api/ordersApi';
import {
  formatOrderDate,
  formatOrderDateTime,
  paymentMethodLabel,
} from '../../orders/lib/orderDisplay';

const LABEL = 'text-xs font-medium text-muted';

/**
 * Sticky only while the aside fits under the admin header.
 *
 * A sticky column taller than the viewport cannot be pinned without either a
 * second scrollbar or a cut-off bottom, so it falls back to normal flow and
 * the single page scroll takes over.
 */
function useStickyWhenItFits(offset = 112, enabled = true) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [fits, setFits] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || !enabled) return;

    const measure = () => setFits(element.offsetHeight + offset <= window.innerHeight);
    measure();

    window.addEventListener('resize', measure);

    if (typeof ResizeObserver === 'undefined') {
      return () => window.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(element);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [offset, enabled]);

  return { ref, fits };
}

function InfoRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-6">
      <dt className="text-muted">{label}</dt>
      <dd className={`text-right text-ink ${mono ? 'font-mono tabular-nums' : ''}`}>{value}</dd>
    </div>
  );
}

function ContactLink({
  href,
  icon,
  children,
}: {
  href: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      className="inline-flex max-w-full items-center gap-1 rounded text-primary hover:text-primary-hover hover:underline focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
    >
      <span aria-hidden="true" className="flex-none opacity-70">
        {icon}
      </span>
      <span className="truncate">{children}</span>
    </a>
  );
}

function ItemLine({ item }: { item: OrderItem }) {
  return (
    <li className="flex items-start gap-3 px-4 py-2.5">
      <span className="h-11 w-11 flex-none overflow-hidden rounded-lg bg-paper ring-1 ring-inset ring-line/60">
        {item.photo_url ? (
          <img
            src={item.photo_url}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-full w-full items-center justify-center text-subtle"
          >
            <FiPackage className="h-4 w-4" />
          </span>
        )}
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug text-ink">{item.product_name_snapshot}</p>
        <p className="mt-0.5 text-xs text-muted">
          {item.sku_snapshot ? (
            <>
              <span className="font-mono">{item.sku_snapshot}</span>
              <span aria-hidden="true" className="mx-1.5 text-line">
                ·
              </span>
            </>
          ) : null}
          {item.quantity} × {formatMMK(item.unit_price)} MMK
        </p>
        {item.specification_snapshot ? (
          <p className="mt-0.5 line-clamp-1 text-xs leading-relaxed text-subtle">
            {item.specification_snapshot}
          </p>
        ) : null}
      </div>

      <p className="flex-none font-mono text-sm tabular-nums text-ink">
        {formatMMK(item.line_total)} MMK
      </p>
    </li>
  );
}

function SupplierBlock({ group }: { group: OrderSupplierGroup }) {
  const { supplier } = group;
  const phone = supplier.viber_phone ?? supplier.phone;
  const initial = (supplier.shop_name ?? 'S').charAt(0).toUpperCase();
  const groupTotal = group.items.reduce((sum, item) => sum + item.line_total, 0);

  return (
    <section
      aria-label={`Supplier ${supplier.shop_name ?? ''}`.trim()}
      className="overflow-hidden rounded-xl border border-line/60 bg-plate"
    >
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-line/50 bg-paper/60 px-4 py-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-sky-50 text-xs font-semibold text-sky-700 ring-1 ring-inset ring-sky-200/70"
          >
            {initial}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-snug text-ink">
              {supplier.shop_name ?? 'Supplier'}
            </p>
            <p className="text-xs text-muted">
              {supplier.contact_person ?? 'No contact person'}
              {supplier.delivery_time ? ` · Lead time ${supplier.delivery_time}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {supplier.viber_phone ? (
            <ContactLink
              href={`viber://chat?number=${encodeURIComponent(supplier.viber_phone)}`}
              icon={<FiMessageCircle className="h-3.5 w-3.5" />}
            >
              Viber {supplier.viber_phone}
            </ContactLink>
          ) : null}
          {phone ? (
            <ContactLink href={`tel:${phone}`} icon={<FiPhone className="h-3.5 w-3.5" />}>
              {phone}
            </ContactLink>
          ) : null}
          {supplier.email ? (
            <ContactLink href={`mailto:${supplier.email}`} icon={<FiMail className="h-3.5 w-3.5" />}>
              {supplier.email}
            </ContactLink>
          ) : null}
        </div>
      </header>

      <ul className="divide-y divide-line/40">
        {group.items.map((item) => (
          <ItemLine key={item.id} item={item} />
        ))}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/50 bg-paper/30 px-4 py-2 text-xs text-muted">
        {supplier.warranty_policy ? (
          <span className="flex min-w-0 items-start gap-1.5">
            <FiShield aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 flex-none text-subtle" />
            <span className="truncate">{supplier.warranty_policy}</span>
          </span>
        ) : (
          <span />
        )}
        <span className="flex-none font-mono tabular-nums">
          {group.items.length} {group.items.length === 1 ? 'line' : 'lines'} ·{' '}
          {formatMMK(groupTotal)} MMK
        </span>
      </div>
    </section>
  );
}

export default function OrderDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const id = Number(orderId);

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadErrorState | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const aside = useStickyWhenItFits(112, order !== null);

  useEffect(() => {
    let cancelled = false;

    if (!Number.isInteger(id) || id <= 0) {
      setLoadError({ message: 'This order link is not valid.', needsLogin: false });
      setIsLoading(false);
      return;
    }

    const load = async () => {
      setIsLoading(true);
      setLoadError(null);

      const response = await getAdminOrder(id);

      if (cancelled) return;

      if (response.success && response.data) {
        setOrder(response.data.order);
      } else {
        setLoadError(describeLoadError(response, 'this order'));
      }

      setIsLoading(false);
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [id, reloadToken]);

  if (isLoading && order === null) {
    return (
      <div className="space-y-6">
        <Link to="/admin/orders" className={linkClass}>
          <FiArrowLeft aria-hidden="true" className="h-4 w-4" />
          Orders
        </Link>
        <LoadingPanel label="Loading order…" />
      </div>
    );
  }

  if (loadError && order === null) {
    return (
      <div className="space-y-6">
        <Link to="/admin/orders" className={linkClass}>
          <FiArrowLeft aria-hidden="true" className="h-4 w-4" />
          Orders
        </Link>
        <Alert tone="error">
          <div>
            <p className="font-semibold">This order is unavailable</p>
            <p className="mt-1">{loadError.message}</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setReloadToken((token) => token + 1)}
                className={primaryButtonClass}
              >
                Try again
              </button>
              {loadError.needsLogin ? (
                <Link to="/admin/login" className={linkClass}>
                  Go to admin login
                </Link>
              ) : null}
              <Link to="/admin/orders" className={linkClass}>
                Back to orders
              </Link>
            </div>
          </div>
        </Alert>
      </div>
    );
  }

  if (order === null) return null;

  const delivery = order.delivery;
  const unitCount = order.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="space-y-6">
      <Link to="/admin/orders" className={linkClass}>
        <FiArrowLeft aria-hidden="true" className="h-4 w-4" />
        Orders
      </Link>

      <section
        aria-label="Order summary"
        className="overflow-hidden rounded-2xl border border-line/60 bg-plate shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-22px_rgba(15,23,42,0.22)]"
      >
        <div className="flex flex-wrap items-start justify-between gap-5 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className={LABEL}>Order</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-[22px]">
                {order.order_number}
              </h1>
              <StatusBadge status={order.order_status} />
            </div>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
              <span>Placed {formatOrderDateTime(order.created_at)}</span>
              {order.quotation ? (
                <>
                  <span aria-hidden="true" className="text-line">
                    ·
                  </span>
                  <Link
                    to={`/admin/quotation-requests/${order.quotation_request_id}`}
                    className="inline-flex items-center gap-1 rounded text-primary hover:text-primary-hover hover:underline focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
                  >
                    <span className="font-mono">{order.quotation.quotation_number}</span>
                    <span className="text-xs text-muted">v{order.quotation.version}</span>
                    <FiArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </Link>
                </>
              ) : null}
            </p>
          </div>

          <div className="flex flex-col items-start sm:items-end">
            <p className="font-mono text-xl font-semibold tabular-nums tracking-tight text-ink sm:text-[22px]">
              {formatMMK(order.total_amount)}{' '}
              <span className="text-sm font-medium text-muted">MMK</span>
            </p>
            <p className="text-xs text-muted">Total payable</p>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-t border-line/50 bg-paper/40 px-5 py-4 sm:grid-cols-4 sm:px-6">
          <div>
            <dt className={LABEL}>Customer</dt>
            <dd className="mt-1 truncate text-sm font-medium text-ink">
              {order.customer_name}
              {order.company_name ? ` · ${order.company_name}` : ''}
            </dd>
            <dd className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
              <a
                href={`tel:${order.phone}`}
                className="rounded text-muted hover:text-primary hover:underline focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
              >
                {order.phone}
              </a>
              {order.email ? (
                <a
                  href={`mailto:${order.email}`}
                  className="truncate rounded text-muted hover:text-primary hover:underline focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
                >
                  {order.email}
                </a>
              ) : null}
            </dd>
          </div>
          <div>
            <dt className={LABEL}>Payment</dt>
            <dd className="mt-1">
              <StatusBadge status={order.payment_status} />
            </dd>
            <dd className="mt-1 text-xs text-muted">{paymentMethodLabel(order.payment_method)}</dd>
          </div>
          <div>
            <dt className={LABEL}>Delivery</dt>
            <dd className="mt-1">
              <StatusBadge status={order.delivery_status} />
            </dd>
            <dd className="mt-1 text-xs text-muted">
              {delivery?.estimated_delivery_date
                ? `Expected ${formatOrderDate(delivery.estimated_delivery_date)}`
                : 'Not scheduled'}
            </dd>
          </div>
          <div>
            <dt className={LABEL}>Items</dt>
            <dd className="mt-1 text-sm font-medium text-ink">
              {order.items.length} {order.items.length === 1 ? 'line' : 'lines'}
            </dd>
            <dd className="text-xs text-muted">
              {unitCount} {unitCount === 1 ? 'unit' : 'units'} · {order.suppliers.length}{' '}
              {order.suppliers.length === 1 ? 'supplier' : 'suppliers'}
            </dd>
          </div>
        </dl>

      </section>

      {isLoading ? (
        <p className="px-1 text-xs text-muted" role="status" aria-live="polite">
          Refreshing order…
        </p>
      ) : null}

      {notice ? (
        <Alert tone="success">
          <p>{notice}</p>
        </Alert>
      ) : null}

      {actionError ? (
        <Alert tone="error">
          <p>{actionError}</p>
        </Alert>
      ) : null}

      {loadError ? (
        <Alert tone="warning">
          <div>
            <p>{loadError.message}</p>
            <button
              type="button"
              onClick={() => setReloadToken((token) => token + 1)}
              className={`${secondaryButtonClass} mt-2`}
            >
              Reload order
            </button>
          </div>
        </Alert>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <OrderPanel
            tone="violet"
            icon={<FiPackage className="h-4 w-4" />}
            title="Items & suppliers"
            hint="Grouped by supplier so each confirmation call covers the right lines."
            meta={
              <span className="text-xs text-muted">
                {order.items.length} {order.items.length === 1 ? 'line' : 'lines'} ·{' '}
                {order.suppliers.length}{' '}
                {order.suppliers.length === 1 ? 'supplier' : 'suppliers'}
              </span>
            }
            bodyClassName="p-0"
          >
            {order.suppliers.length > 0 ? (
              <div className="space-y-3 p-4 sm:p-5">
                {order.suppliers.map((group) => (
                  <SupplierBlock key={group.supplier.id} group={group} />
                ))}
              </div>
            ) : (
              <div className="px-5 py-5">
                <PanelNote>No supplier is attached to these order lines.</PanelNote>
              </div>
            )}

            <div className="border-t border-line/50 bg-paper/50 px-5 py-4">
              <dl className="ml-auto max-w-sm space-y-1.5 text-sm">
                <InfoRow label="Subtotal" value={`${formatMMK(order.subtotal)} MMK`} mono />
                {order.discount > 0 ? (
                  <InfoRow label="Discount" value={`−${formatMMK(order.discount)} MMK`} mono />
                ) : null}
                <InfoRow
                  label="Delivery fee"
                  value={`${formatMMK(order.delivery_fee)} MMK`}
                  mono
                />
                <InfoRow
                  label={`Service fee (${order.service_fee_percentage}%)`}
                  value={`${formatMMK(order.service_fee)} MMK`}
                  mono
                />
                <div className="flex items-baseline justify-between gap-6 border-t border-dashed border-line/70 pt-2.5">
                  <dt className="text-sm font-semibold text-ink">Total</dt>
                  <dd className="font-mono text-base font-semibold tabular-nums text-ink">
                    {formatMMK(order.total_amount)} MMK
                  </dd>
                </div>
              </dl>
            </div>
          </OrderPanel>

          <OrderFulfilmentPanel
            section="delivery"
            order={order}
            onOrderUpdated={setOrder}
            onNotice={setNotice}
            onError={setActionError}
          />
        </div>

        <div
          ref={aside.ref}
          className={`space-y-6 max-lg:order-first lg:col-span-5 ${
            aside.fits ? 'lg:sticky lg:top-24 lg:self-start' : ''
          }`}
        >
          <OrderPanel
            tone="slate"
            icon={<FiClock className="h-4 w-4" />}
            title="Status history"
            hint="Every status change, in order, with who made it."
            meta={
              <span className="text-xs text-muted">
                {order.status_histories.length}{' '}
                {order.status_histories.length === 1 ? 'entry' : 'entries'}
              </span>
            }
            bodyClassName="px-5 py-4"
          >
            <OrderStatusHistory order={order} />

            <OrderNextActions
              order={order}
              onOrderUpdated={setOrder}
              onNotice={setNotice}
            />
          </OrderPanel>

          <OrderFulfilmentPanel
            section="payment"
            order={order}
            onOrderUpdated={setOrder}
            onNotice={setNotice}
            onError={setActionError}
          />
        </div>
      </div>
    </div>
  );
}
