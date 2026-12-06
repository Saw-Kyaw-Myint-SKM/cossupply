/**
 * Admin quotation request workspace (Task 07).
 *
 * One page for the request snapshot, assignment, workflow status, supplier
 * contact groups, and versioned final quotations. Mutations reload the
 * detail response so snapshots and server-calculated totals stay canonical.
 */
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import type { IconType } from 'react-icons';
import {
  FiCalendar,
  FiMail,
  FiMapPin,
  FiMessageSquare,
  FiPhone,
  FiUser,
} from 'react-icons/fi';
import {
  Alert,
  LoadingPanel,
  StatusBadge,
  describeLoadError,
  formatStatusLabel,
  inputClass,
  linkClass,
  primaryButtonClass,
  secondaryButtonClass,
  type LoadErrorState,
} from '../../../components/catalog-ui/CatalogUi';
import { useAuth } from '../../../lib/auth-context';
import { useI18n } from '../../../lib/i18n-context';
import AdminManualItemSupplierList from '../components/AdminManualItemSupplierList';
import AdminRequestItemsEditor from '../components/AdminRequestItemsEditor';
import QuotationRequestImportPanel from '../components/QuotationRequestImportPanel';
import SupplierCommunicationPanel from '../components/SupplierCommunicationPanel';
import BulkSupplierCommunicationDialog from '../components/BulkSupplierCommunicationDialog';
import { QuotationRequestGuide } from '../components/QuotationRequestGuide';
import {
  assignQuotationRequest,
  getAdminQuotationRequest,
  updateQuotationRequestStatus,
  type QuotationRequestDetailResult,
  type QuotationRequestStatus,
} from '../api/quotationAdminApi';

const STATUS_ACTIONS: Partial<
  Record<
    QuotationRequestStatus,
    Array<{ status: QuotationRequestStatus; label: string; destructive?: boolean }>
  >
> = {
  NEW: [
    { status: 'CONTACTING_SUPPLIER', label: 'Start supplier contact' },
    { status: 'CANCELLED', label: 'Cancel request', destructive: true },
  ],
  CONTACTING_SUPPLIER: [
    { status: 'SUPPLIER_RESPONSE_PENDING', label: 'Awaiting responses' },
    { status: 'PREPARING_QUOTATION', label: 'Ready to prepare quote' },
    { status: 'CANCELLED', label: 'Cancel request', destructive: true },
  ],
  SUPPLIER_RESPONSE_PENDING: [
    { status: 'CONTACTING_SUPPLIER', label: 'Contacting again' },
    { status: 'PREPARING_QUOTATION', label: 'Ready to prepare quote' },
    { status: 'CANCELLED', label: 'Cancel request', destructive: true },
  ],
  PREPARING_QUOTATION: [
    { status: 'CANCELLED', label: 'Cancel request', destructive: true },
  ],
  QUOTATION_SENT: [
    { status: 'CUSTOMER_REVIEWING', label: 'Customer reviewing' },
    { status: 'ACCEPTED', label: 'Mark accepted' },
    { status: 'REJECTED', label: 'Mark rejected' },
    { status: 'EXPIRED', label: 'Mark expired' },
    { status: 'CANCELLED', label: 'Cancel request', destructive: true },
  ],
  CUSTOMER_REVIEWING: [
    { status: 'CHANGE_REQUESTED', label: 'Changes requested' },
    { status: 'ACCEPTED', label: 'Mark accepted' },
    { status: 'REJECTED', label: 'Mark rejected' },
    { status: 'EXPIRED', label: 'Mark expired' },
    { status: 'CANCELLED', label: 'Cancel request', destructive: true },
  ],
  CHANGE_REQUESTED: [
    { status: 'PREPARING_QUOTATION', label: 'Prepare revision' },
    { status: 'CANCELLED', label: 'Cancel request', destructive: true },
  ],
  EXPIRED: [{ status: 'PREPARING_QUOTATION', label: 'Prepare new version' }],
};

function formatDateTime(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/** One fact in the request masthead. */
function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0 bg-plate px-4 py-3">
      <dt className="text-[11px] font-medium text-muted">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-semibold text-ink">{value}</dd>
    </div>
  );
}

/** Contact detail with a quiet icon tile. */
function ContactRow({
  Icon,
  label,
  children,
}: {
  Icon: IconType;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-paper text-primary ring-1 ring-inset ring-rule">
        <Icon aria-hidden="true" className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-muted">{label}</p>
        <div className="mt-0.5 break-words text-sm leading-relaxed text-ink">{children}</div>
      </div>
    </div>
  );
}

export default function QuotationRequestDetailPage() {
  const { requestId } = useParams<{ requestId: string }>();
  const id = Number(requestId);
  const { admin } = useAuth();
  const { t } = useI18n();
  const location = useLocation();

  const [detail, setDetail] = useState<QuotationRequestDetailResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadErrorState | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [assignmentId, setAssignmentId] = useState('');
  const [assignmentBusy, setAssignmentBusy] = useState(false);
  const [statusBusy, setStatusBusy] = useState<QuotationRequestStatus | null>(null);
  const [bulkContactOpen, setBulkContactOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(() => {
    const state = location.state as { notice?: string } | null;
    return state?.notice ?? null;
  });

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!Number.isInteger(id) || id <= 0) {
        setLoading(false);
        setLoadError({ message: 'That quotation request number is not valid.', needsLogin: false });
        return;
      }

      setLoading(true);
      setLoadError(null);
      const response = await getAdminQuotationRequest(id);

      if (cancelled) return;

      if (response.success && response.data) {
        setDetail(response.data);
        setAssignmentId(
          response.data.quotation_request.assigned_admin
            ? String(response.data.quotation_request.assigned_admin.id)
            : '',
        );
      } else {
        setDetail(null);
        setLoadError(describeLoadError(response, 'this quotation request'));
      }

      setLoading(false);
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [id, reloadToken]);

  const refresh = () => setReloadToken((token) => token + 1);

  const saveAssignment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detail) return;

    setActionError(null);
    setNotice(null);
    setAssignmentBusy(true);
    const result = await assignQuotationRequest(
      detail.quotation_request.id,
      assignmentId === '' ? null : Number(assignmentId),
    );
    setAssignmentBusy(false);

    if (!result.success) {
      setActionError(result.message ?? 'The assignment could not be updated.');
      return;
    }

    setNotice('Request assignment updated.');
    refresh();
  };

  const changeStatus = async (
    nextStatus: QuotationRequestStatus,
    label: string,
    destructive = false,
  ) => {
    if (!detail) return;

    const confirmed = window.confirm(
      destructive
        ? `${label}? This changes the request to ${formatStatusLabel(nextStatus)}.`
        : `Move this request to ${formatStatusLabel(nextStatus)}?`,
    );
    if (!confirmed) return;

    setActionError(null);
    setNotice(null);
    setStatusBusy(nextStatus);
    const result = await updateQuotationRequestStatus(detail.quotation_request.id, nextStatus);
    setStatusBusy(null);

    if (!result.success) {
      setActionError(result.message ?? 'The request status could not be updated.');
      return;
    }

    setNotice(`Request moved to ${formatStatusLabel(nextStatus)}.`);
    refresh();
  };

  if (loading && !detail) {
    return <LoadingPanel label="Loading quotation request" />;
  }

  if (loadError || !detail) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Quotation request</h1>
        <Alert tone="error">
          <p>{loadError?.message ?? 'The quotation request could not be loaded.'}</p>
          {loadError?.needsLogin ? (
            <Link to="/admin/login" className={`${linkClass} mt-2`}>
              Sign in again
            </Link>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={refresh} className={secondaryButtonClass}>
                Try again
              </button>
              <Link to="/admin/quotations" className={secondaryButtonClass}>
                Back to queue
              </Link>
            </div>
          )}
        </Alert>
      </div>
    );
  }

  const request = detail.quotation_request;
  const statusActions = STATUS_ACTIONS[request.status] ?? [];
  const latestVersion = request.quotations.reduce<(typeof request.quotations)[number] | null>(
    (latest, entry) => (!latest || entry.version > latest.version ? entry : latest),
    null,
  );
  const assignmentUnchanged =
    (request.assigned_admin?.id ?? null) === (assignmentId === '' ? null : Number(assignmentId));
  const deliveryAddress = [request.delivery_address, request.city, request.township]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      {/* Request masthead: number, state and the two actions that matter. */}
      <section className="relative overflow-hidden rounded-2xl border border-rule bg-plate shadow-sm">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-accent to-primary/30"
        />
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                  Quotation request
                </span>
                <StatusBadge status={request.status} />
                <span className="inline-flex items-center rounded-full bg-paper px-2.5 py-1 text-[11px] font-medium text-muted ring-1 ring-inset ring-rule">
                  {request.source === 'admin' ? 'Compiled by admin' : 'Submitted by customer'}
                </span>
                {request.intake_channel === 'excel' ? (
                  <span className="inline-flex items-center rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-800 ring-1 ring-inset ring-sky-200">
                    {t('excelUploadSourceBadge')}
                  </span>
                ) : null}
                {request.import_data_deleted ? (
                  <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                    {t('excelUploadDataDeleted')}
                  </span>
                ) : null}
              </div>
              <h1 className="mt-2 font-mono text-2xl font-semibold tabular-nums tracking-tight text-ink sm:text-[28px]">
                {request.quotation_number}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <FiCalendar aria-hidden="true" className="h-3.5 w-3.5" />
                  Received {formatDateTime(request.created_at)}
                </span>
                {request.source === 'admin' && request.created_by_admin ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Compiled by {request.created_by_admin.name}</span>
                  </>
                ) : null}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <QuotationRequestGuide />
              <Link
                to={
                  latestVersion
                    ? `/admin/quotation-requests/${request.id}/versions/${latestVersion.id}`
                    : `/admin/quotation-requests/${request.id}/versions/new`
                }
                className={primaryButtonClass}
              >
                {t('finalQuotation')}
              </Link>
              <Link to="/admin/quotations" className={secondaryButtonClass}>
                Back to queue
              </Link>
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-rule bg-rule sm:grid-cols-4">
            <Fact
              label="Customer"
              value={
                <span className="inline-flex items-center gap-1.5">
                  <FiUser aria-hidden="true" className="h-3.5 w-3.5 text-muted" />
                  {request.customer_name}
                </span>
              }
            />
            <Fact label="Items" value={request.items.length} />
            <Fact label="Suppliers" value={request.suppliers.length} />
            <Fact
              label="Required delivery"
              value={
                request.required_delivery_date
                  ? formatDate(request.required_delivery_date)
                  : 'Not set'
              }
            />
          </dl>
        </div>
      </section>

      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {actionError ? <Alert tone="error">{actionError}</Alert> : null}

      <QuotationRequestImportPanel
        request={request}
        onChanged={refresh}
        onError={setActionError}
      />

      {request.status === 'CHANGE_REQUESTED' ? (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/30 bg-warning-soft p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-white/70 text-warning ring-1 ring-inset ring-warning/20">
              <FiMessageSquare aria-hidden="true" className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-ink">Customer requested changes</h2>
              <p className="mt-1 text-sm leading-relaxed text-gray-700">
                The items added in this change request are saved on the request. Create the
                next version to include them, then confirm prices and quantities.
              </p>
            </div>
          </div>
          <Link
            to={`/admin/quotation-requests/${request.id}/versions/new`}
            className={primaryButtonClass}
          >
            Create next version
          </Link>
        </section>
      ) : null}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          {/* Customer and delivery snapshot. */}
          <section className="rounded-2xl border border-rule bg-plate p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary/70 text-base font-semibold text-white shadow-sm">
                  {request.customer_name.trim().charAt(0)}
                </span>
                <div>
                  <h2 className="text-lg font-semibold leading-snug text-ink">
                    {request.customer_name}
                  </h2>
                  <p className="mt-0.5 text-sm text-muted">
                    {request.company_name || 'Customer'}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <ContactRow Icon={FiPhone} label="Phone">
                <a href={`tel:${request.phone}`} className="hover:text-primary">
                  {request.phone}
                </a>
              </ContactRow>
              <ContactRow Icon={FiMail} label="Email">
                {request.email ?? '—'}
              </ContactRow>
            </div>

            <div className="mt-4 rounded-xl bg-paper/80 p-3.5">
              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-white text-primary ring-1 ring-inset ring-rule">
                  <FiMapPin aria-hidden="true" className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[11px] font-medium text-muted">Delivery address</p>
                  <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink">
                    {deliveryAddress}
                    {request.landmark ? ` (near ${request.landmark})` : ''}
                  </p>
                </div>
              </div>
            </div>

            {request.customer_note ? (
              <div className="mt-3 rounded-xl border border-rule bg-white p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
                  <FiMessageSquare aria-hidden="true" className="h-3.5 w-3.5" />
                  Customer note
                </p>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-gray-700">
                  {request.customer_note}
                </p>
              </div>
            ) : null}
          </section>

          {request.can_edit_items ? (
            <AdminRequestItemsEditor
              request={request}
              onChanged={refresh}
              onError={setActionError}
            />
          ) : request.items.some((item) => item.is_manual) ? (
            <AdminManualItemSupplierList
              request={request}
              onChanged={refresh}
              onError={setActionError}
            />
          ) : null}

          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-ink">Supplier contact</h2>
                <p className="mt-1 text-sm text-muted">
                  Items are grouped by supplier. Contact entries are append-only.
                </p>
              </div>
              {request.suppliers.length > 0 ? (
                <button
                  type="button"
                  className={secondaryButtonClass}
                  onClick={() => setBulkContactOpen(true)}
                  aria-haspopup="dialog"
                >
                  {t('logContactAll')}
                </button>
              ) : null}
            </div>

            <BulkSupplierCommunicationDialog
              open={bulkContactOpen && request.suppliers.length > 0}
              requestId={request.id}
              groups={request.suppliers}
              onLogged={(count) => {
                setBulkContactOpen(false);
                setNotice(
                  t('bulkContactLogged', {
                    count,
                    groups: count === 1 ? t('supplierGroup') : t('supplierGroups'),
                  }),
                );
                setActionError(null);
                refresh();
              }}
              onClose={() => setBulkContactOpen(false)}
            />

            {request.suppliers.length === 0 ? (
              <Alert tone="warning">
                No supplier group could be derived from this request yet. Choose a supplier for
                the manual items above, or contact suppliers outside the system and price the
                lines in the quotation version.
              </Alert>
            ) : (
              request.suppliers.map((group) => (
                <SupplierCommunicationPanel
                  key={group.supplier.id}
                  requestId={request.id}
                  group={group}
                  onLogged={() => {
                    setNotice('Supplier contact logged.');
                    setActionError(null);
                    refresh();
                  }}
                  onError={setActionError}
                />
              ))
            )}
          </section>
        </div>

        {/* Action rail: assignment and the next workflow move. */}
        <aside className="space-y-4 lg:sticky lg:top-24">
          <section className="rounded-2xl border border-rule bg-plate p-5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-ink">Assignment</h2>
                <p className="mt-1 text-xs text-muted">Who owns this request.</p>
              </div>
              {admin ? (
                <button
                  type="button"
                  disabled={assignmentBusy || assignmentId === String(admin.id)}
                  onClick={() => setAssignmentId(String(admin.id))}
                  className="text-xs font-semibold text-primary hover:text-primary-hover disabled:text-subtle"
                >
                  Assign to me
                </button>
              ) : null}
            </div>

            <form onSubmit={saveAssignment} className="mt-3 space-y-3">
              <label htmlFor="assigned-admin" className="sr-only">
                Responsible Admin
              </label>
              <select
                id="assigned-admin"
                value={assignmentId}
                onChange={(event) => setAssignmentId(event.target.value)}
                className={inputClass(false)}
              >
                <option value="">Unassigned</option>
                {detail.admins.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                    {admin?.id === option.id ? ' (you)' : ''}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                disabled={assignmentBusy || assignmentUnchanged}
                className={`${assignmentUnchanged ? secondaryButtonClass : primaryButtonClass} w-full`}
              >
                {assignmentBusy ? 'Saving…' : 'Save assignment'}
              </button>
            </form>

            <p className="mt-3 text-xs text-muted">
              {request.assigned_admin
                ? `Currently assigned to ${request.assigned_admin.name}.`
                : 'Currently unassigned.'}
            </p>
          </section>

          <section className="rounded-2xl border border-rule bg-plate p-5 shadow-sm">
            <h2 className="text-base font-semibold text-ink">Next step</h2>
            <div className="mt-2 flex items-center gap-2">
              <span className="text-xs text-muted">Current status</span>
              <StatusBadge status={request.status} />
            </div>

            {statusActions.length > 0 ? (
              <div className="mt-4 space-y-2">
                {statusActions.map((action, index) => {
                  const isPrimary = !action.destructive && index === 0;

                  return (
                    <button
                      key={action.status}
                      type="button"
                      disabled={statusBusy !== null}
                      onClick={() =>
                        void changeStatus(action.status, action.label, action.destructive)
                      }
                      className={`w-full ${
                        action.destructive
                          ? 'inline-flex items-center justify-center rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50'
                          : isPrimary
                            ? primaryButtonClass
                            : secondaryButtonClass
                      }`}
                    >
                      {statusBusy === action.status ? 'Updating…' : action.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">No further workflow actions.</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
