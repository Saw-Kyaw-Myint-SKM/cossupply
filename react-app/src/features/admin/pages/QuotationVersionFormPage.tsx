/**
 * Create or edit a Final Quotation draft (Task 07).
 *
 * Lines come from the original customer request; the Admin adds confirmed
 * supplier pricing, discounts, delivery and notes. The server remains the
 * authority for every total and for the fee snapshot.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FiTrash2 } from 'react-icons/fi';
import {
  Alert,
  LoadingPanel,
  PageHeader,
  describeLoadError,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  type LoadErrorState,
} from '../../../components/catalog-ui/CatalogUi';
import { ProductThumb } from '../../../components/catalog-ui/ProductThumb';
import { useI18n } from '../../../lib/i18n-context';
import { formatMMK } from '../../../lib/money';
import { useToast } from '../../../components/ui/Toast';
import type { Product } from '../api/productsApi';
import {
  createQuotationVersion,
  getAdminQuotationRequest,
  getQuotationVersion,
  updateQuotationVersion,
  type AdminQuotationItem,
  type QuotationRequestDetailResult,
  type QuotationVersion,
  type QuotationVersionInput,
} from '../api/quotationAdminApi';
import { QuotationVersionGuide } from '../components/QuotationVersionGuide';
import { CatalogProductPickerDialog } from '../components/CatalogProductPickerDialog';
import {
  buildVersionPayload,
  createManualLine,
  createVersionFormState,
  editVersionFormState,
  localVersionErrors,
  missingRequestItemLines,
  parseWhole,
  previewTotals,
  type VersionFormState,
  type VersionLineState,
} from '../lib/quotationVersionForm';

interface FormContext {
  requestId: number;
  quotationNumber: string;
  customerName: string;
  serviceFeeDefault: number;
  validityDays: number;
  requestItems: AdminQuotationItem[];
}

/** Turn a catalog product into a new editable quotation line. */
function catalogVersionLine(product: Product): VersionLineState {
  const price = product.price;
  const retail = price?.retail_price ?? 0;
  const discount = price?.discount_price ?? null;
  const displayPrice =
    discount !== null && discount > 0 && discount < retail ? discount : retail;

  return {
    key: `catalog-${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    product_id: product.id,
    product_name: product.name_en ?? product.name_mm,
    specification: product.specification ?? '',
    sku: product.sku,
    unit: product.unit,
    supplier_name: product.supplier?.shop_name ?? null,
    photo_url: product.photo_url,
    is_manual: false,
    quantity: '1',
    unit_price: displayPrice > 0 ? String(displayPrice) : '',
    discount: '0',
    delivery_date: '',
    warranty_note: '',
    supplier_note: '',
  };
}

export default function QuotationVersionFormPage() {
  const { requestId, quotationId } = useParams<{
    requestId?: string;
    quotationId?: string;
  }>();
  const editingId = quotationId ? Number(quotationId) : null;
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { t } = useI18n();

  const [form, setForm] = useState<VersionFormState | null>(null);
  const [context, setContext] = useState<FormContext | null>(null);
  const [editingQuotation, setEditingQuotation] = useState<QuotationVersion | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadErrorState | null>(null);
  const [saving, setSaving] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [itemsNotice, setItemsNotice] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [catalogOpen, setCatalogOpen] = useState(false);
  const catalogTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setLoadError(null);

      if (editingId !== null) {
        if (!Number.isInteger(editingId) || editingId <= 0) {
          setLoading(false);
          setLoadError({ message: 'That quotation version number is not valid.', needsLogin: false });
          return;
        }

        const versionResponse = await getQuotationVersion(editingId);

        if (cancelled) return;

        if (!versionResponse.success || !versionResponse.data) {
          setLoading(false);
          setLoadError(describeLoadError(versionResponse, 'this quotation version'));
          return;
        }

        const quotation = versionResponse.data.quotation;
        setEditingQuotation(quotation);
        setForm(editVersionFormState(quotation));

        const requestResponse = await getAdminQuotationRequest(quotation.quotation_request_id);

        if (cancelled) return;

        setContext(
          requestResponse.success && requestResponse.data
            ? {
                requestId: quotation.quotation_request_id,
                quotationNumber: quotation.quotation_number,
                customerName: requestResponse.data.quotation_request.customer_name,
                serviceFeeDefault:
                  requestResponse.data.service_fee_default_percentage,
                validityDays: requestResponse.data.quotation_validity_days,
                requestItems: requestResponse.data.quotation_request.items,
              }
            : {
                requestId: quotation.quotation_request_id,
                quotationNumber: quotation.quotation_number,
                customerName: 'Customer',
                serviceFeeDefault: quotation.service_fee_percentage,
                validityDays: 7,
                requestItems: [],
              },
        );

        setLoading(false);
        return;
      }

      const numericRequestId = Number(requestId);

      if (!Number.isInteger(numericRequestId) || numericRequestId <= 0) {
        setLoading(false);
        setLoadError({ message: 'That quotation request number is not valid.', needsLogin: false });
        return;
      }

      const response = await getAdminQuotationRequest(numericRequestId);

      if (cancelled) return;

      if (!response.success || !response.data) {
        setLoading(false);
        setLoadError(describeLoadError(response, 'this quotation request'));
        return;
      }

      const requestData: QuotationRequestDetailResult = response.data;
      const nextForm = createVersionFormState(
        requestData.quotation_request,
        requestData.service_fee_default_percentage,
        requestData.quotation_validity_days,
      );
      nextForm.delivery_fee = String(requestData.default_delivery_fee);

      setForm(nextForm);
      setContext({
        requestId: requestData.quotation_request.id,
        quotationNumber: requestData.quotation_request.quotation_number,
        customerName: requestData.quotation_request.customer_name,
        serviceFeeDefault: requestData.service_fee_default_percentage,
        validityDays: requestData.quotation_validity_days,
        requestItems: requestData.quotation_request.items,
      });
      setLoading(false);
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [editingId, requestId]);

  const updateForm = (patch: Partial<VersionFormState>) => {
    clearFieldErrors(Object.keys(patch));
    setForm((current) => (current ? { ...current, ...patch } : current));
  };

  const updateLine = (key: string, patch: Partial<VersionLineState>) => {
    const index = form?.items.findIndex((item) => item.key === key) ?? -1;

    if (index >= 0) {
      clearFieldErrors(Object.keys(patch).map((field) => `items.${index}.${field}`));
    }

    setForm((current) =>
      current
        ? {
            ...current,
            items: current.items.map((item) =>
              item.key === key ? { ...item, ...patch } : item,
            ),
          }
        : current,
    );
  };

  const removeLine = (key: string) => {
    clearItemErrors();
    setForm((current) =>
      current
        ? { ...current, items: current.items.filter((item) => item.key !== key) }
        : current,
    );
  };

  const addManualLine = () => {
    setItemsNotice(null);
    clearItemErrors();
    setForm((current) =>
      current ? { ...current, items: [...current.items, createManualLine()] } : current,
    );
  };

  const addCatalogProduct = (product: Product) => {
    setItemsNotice(null);
    clearItemErrors();

    setForm((current) => {
      if (!current) return current;

      const existing = current.items.find((line) => line.product_id === product.id);

      if (existing) {
        setItemsNotice(
          t('versionAlreadyInDraft', {
            name: product.name_en ?? product.name_mm,
          }),
        );

        return {
          ...current,
          items: current.items.map((line) =>
            line.key === existing.key
              ? { ...line, quantity: String(parseWhole(line.quantity) + 1) }
              : line,
          ),
        };
      }

      return { ...current, items: [...current.items, catalogVersionLine(product)] };
    });
  };

  const closeCatalogPicker = () => {
    setCatalogOpen(false);
    window.requestAnimationFrame(() => catalogTriggerRef.current?.focus());
  };

  const selectCatalogProduct = (product: Product) => {
    addCatalogProduct(product);
    closeCatalogPicker();
  };

  const addMissingRequestItems = () => {
    if (!form || !context) return;

    const missingLines = missingRequestItemLines(context.requestItems, form.items);

    if (missingLines.length === 0) {
      setItemsNotice(t('versionAllRequestItemsIncluded'));
      return;
    }

    setItemsNotice(
      t('versionAddedMissingItems', {
        count: missingLines.length,
        itemLabel: t(missingLines.length === 1 ? 'item' : 'itemsPlural'),
      }),
    );
    clearItemErrors();
    setForm((current) =>
      current ? { ...current, items: [...current.items, ...missingLines] } : current,
    );
  };

  const fieldError = (key: string): string | null => fieldErrors[key]?.[0] ?? null;

  const clearFieldErrors = (keys: string[]) => {
    if (keys.length === 0) return;

    setFieldErrors((current) => {
      let changed = false;
      const next = { ...current };

      for (const key of keys) {
        if (key in next) {
          delete next[key];
          changed = true;
        }
      }

      return changed ? next : current;
    });
  };

  const clearItemErrors = () => {
    setFieldErrors((current) => {
      const next: Record<string, string[]> = {};

      for (const [key, messages] of Object.entries(current)) {
        if (!key.startsWith('items.')) next[key] = messages;
      }

      return next;
    });
  };

  const fieldIdForError = (key: string): string | null => {
    if (!form) return null;

    if (key.startsWith('items.')) {
      const [, indexText, field] = key.split('.');
      const index = Number(indexText);
      const item = form.items[index];

      if (!item || !field) return null;

      const ids: Record<string, string> = {
        product_name: `name-${item.key}`,
        unit: `unit-${item.key}`,
        sku: `sku-${item.key}`,
        quantity: `quantity-${item.key}`,
        unit_price: `unit-price-${item.key}`,
        discount: `line-discount-${item.key}`,
        delivery_date: `delivery-date-${item.key}`,
        warranty_note: `warranty-${item.key}`,
        supplier_note: `supplier-note-${item.key}`,
      };

      return ids[field] ?? null;
    }

    const ids: Record<string, string> = {
      service_fee_percentage: 'service-fee',
      valid_until: 'valid-until',
      discount: 'quotation-discount',
      delivery_fee: 'delivery-fee',
      payment_terms: 'payment-terms',
      admin_note: 'admin-note',
    };

    return ids[key] ?? null;
  };

  const focusFirstError = (errors: Record<string, string[]>) => {
    const firstKey = Object.keys(errors)[0];
    if (!firstKey) return;

    requestAnimationFrame(() => {
      const id = fieldIdForError(firstKey);
      const element = id ? document.getElementById(id) : null;

      if (!element) return;

      element.scrollIntoView({ block: 'center', behavior: 'smooth' });
      element.focus({ preventScroll: true });
    });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form || !context) return;

    setGeneralError(null);
    setFieldErrors({});

    const localErrors = localVersionErrors(form);
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      setGeneralError(null);
      focusFirstError(localErrors);
      return;
    }

    const payload: QuotationVersionInput = buildVersionPayload(form);
    setSaving(true);

    const response =
      editingId !== null
        ? await updateQuotationVersion(editingId, payload)
        : await createQuotationVersion(context.requestId, payload);

    setSaving(false);

    if (!response.success) {
      const errors = response.errors ?? {};
      setFieldErrors(errors);
      setGeneralError(
        response.errors
          ? null
          : response.message ?? 'The quotation draft could not be saved.',
      );
      focusFirstError(errors);
      return;
    }

    showToast({
      tone: 'success',
      title:
        editingId !== null
          ? `Draft version ${editingQuotation?.version ?? ''} updated.`
          : 'Quotation draft created.',
      description: `Quotation ${context.quotationNumber} for ${context.customerName}.`,
    });

    navigate(`/admin/quotation-requests/${context.requestId}`);
  };

  if (loading) {
    return <LoadingPanel label="Loading quotation draft" />;
  }

  if (loadError || !form || !context) {
    return (
      <div className="space-y-4">
        <PageHeader title="Quotation draft" />
        <Alert tone="error">
          <p>{loadError?.message ?? 'The quotation draft could not be loaded.'}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {loadError?.needsLogin ? (
              <Link to="/admin/login" className={secondaryButtonClass}>
                Sign in again
              </Link>
            ) : null}
            {requestId ? (
              <Link to={`/admin/quotation-requests/${requestId}`} className={secondaryButtonClass}>
                Back to request
              </Link>
            ) : (
              <Link to="/admin/quotations" className={secondaryButtonClass}>
                Back to queue
              </Link>
            )}
          </div>
        </Alert>
      </div>
    );
  }

  if (editingQuotation && editingQuotation.status !== 'DRAFT') {
    return (
      <div className="space-y-4">
        <PageHeader title={`Version ${editingQuotation.version}`} />
        <Alert tone="warning">
          Sent and historical quotation versions are immutable. Create a new version to make
          changes.
        </Alert>
        <Link
          to={`/admin/quotation-requests/${context.requestId}`}
          className={secondaryButtonClass}
        >
          Back to request
        </Link>
      </div>
    );
  }

  const totals = previewTotals(form);
  const missingRequestItemCount = missingRequestItemLines(context.requestItems, form.items).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          editingId !== null
            ? `Edit draft version ${editingQuotation?.version ?? ''}`
            : 'New quotation version'
        }
        description={`${context.quotationNumber} · ${context.customerName}`}
        action={
          <div className="flex items-center gap-2">
            <QuotationVersionGuide />
            <Link
              to={`/admin/quotation-requests/${context.requestId}`}
              className={secondaryButtonClass}
            >
              Cancel
            </Link>
          </div>
        }
      />

      {generalError ? <Alert tone="error">{generalError}</Alert> : null}
      {itemsNotice ? <Alert tone="success">{itemsNotice}</Alert> : null}

      {Object.keys(fieldErrors).length > 0 ? (
        <Alert tone="error">
          <p>Please correct the highlighted fields and save again.</p>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            {Object.entries(fieldErrors).map(([key, messages]) =>
              messages.map((message, index) => (
                <li key={`${key}-${index}`}>
                  <span className="font-medium">{key}:</span> {message}
                </li>
              )),
            )}
          </ul>
        </Alert>
      ) : null}

      <form onSubmit={submit} className="space-y-6">
        <section className="overflow-hidden rounded-lg border border-rule bg-plate">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-rule bg-gray-50 px-4 py-3">
            <div>
              <h2 className="text-base font-semibold text-ink">{t('versionConfirmedLines')}</h2>
              <p className="mt-1 text-xs text-gray-600">{t('versionConfirmedLinesHint')}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                ref={catalogTriggerRef}
                type="button"
                onClick={() => setCatalogOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={catalogOpen}
                className={secondaryButtonClass}
              >
                <span aria-hidden="true" className="mr-1 text-base leading-none">
                  +
                </span>
                {t('versionAddCatalogItem')}
              </button>
              <button type="button" onClick={addManualLine} className={secondaryButtonClass}>
                <span aria-hidden="true" className="mr-1 text-base leading-none">
                  +
                </span>
                {t('versionAddManualLine')}
              </button>
              <button
                type="button"
                onClick={addMissingRequestItems}
                disabled={missingRequestItemCount === 0}
                title={
                  missingRequestItemCount === 0
                    ? t('versionAllRequestItemsIncluded')
                    : t('versionAddMissingItemsHint')
                }
                className={secondaryButtonClass}
              >
                <span aria-hidden="true" className="mr-1 text-base leading-none">
                  +
                </span>
                {t('versionAddMissingItems')}
                {missingRequestItemCount > 0 ? ` (${missingRequestItemCount})` : ''}
              </button>
              <p className="text-xs text-gray-500">
                {t('versionLineCount', {
                  count: form.items.length,
                  lineLabel: t(form.items.length === 1 ? 'line' : 'lines'),
                })}
              </p>
            </div>
          </div>

          {form.items.length === 0 ? (
            <div className="p-6">
              <Alert tone="warning">
                No quotation lines remain. Reload this page to restore the request items.
              </Alert>
            </div>
          ) : (
            <div className="divide-y divide-rule">
              {form.items.map((item, index) => (
                <div key={item.key} className="space-y-4 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-3">
                      <ProductThumb
                        src={item.photo_url}
                        name={item.product_name}
                        alt={item.product_name || 'Product'}
                        initialClassName="text-xl"
                        className="h-14 w-14 flex-none rounded-lg border border-rule bg-gray-50 object-cover"
                      />
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-ink">
                          {item.product_name || t('versionManualLine')}
                          {item.is_manual ? (
                            <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                              {t('versionManualBadge')}
                            </span>
                          ) : null}
                        </h3>
                        <p className="mt-1 text-xs text-gray-500">
                          {[item.sku, item.unit ? `Unit: ${item.unit}` : null, item.supplier_name, item.specification]
                            .filter(Boolean)
                            .join(' · ') || 'No item metadata'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeLine(item.key)}
                      aria-label="Remove line"
                      title="Remove line"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-white text-red-600 hover:border-red-200 hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-1"
                    >
                      <FiTrash2 aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </div>

                  {item.is_manual ? (
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="sm:col-span-1">
                        <label
                          htmlFor={`name-${item.key}`}
                          className="block text-sm font-medium text-gray-900"
                        >
                          Product name
                        </label>
                        <input
                          id={`name-${item.key}`}
                          type="text"
                          maxLength={255}
                          value={item.product_name}
                          onChange={(event) =>
                            updateLine(item.key, { product_name: event.target.value })
                          }
                          className={`${inputClass(Boolean(fieldError(`items.${index}.product_name`)))} mt-1`}
                          placeholder="Item name from the customer list"
                        />
                        {fieldError(`items.${index}.product_name`) ? (
                          <p className="mt-1 text-sm text-red-600">
                            {fieldError(`items.${index}.product_name`)}
                          </p>
                        ) : null}
                      </div>
                      <div>
                        <label
                          htmlFor={`unit-${item.key}`}
                          className="block text-sm font-medium text-gray-900"
                        >
                          Unit
                        </label>
                        <input
                          id={`unit-${item.key}`}
                          type="text"
                          maxLength={50}
                          value={item.unit}
                          onChange={(event) => updateLine(item.key, { unit: event.target.value })}
                          aria-invalid={Boolean(fieldError(`items.${index}.unit`)) || undefined}
                          aria-describedby={
                            fieldError(`items.${index}.unit`)
                              ? `unit-error-${item.key}`
                              : undefined
                          }
                          className={`${inputClass(Boolean(fieldError(`items.${index}.unit`)))} mt-1`}
                          placeholder="e.g. bag, pcs"
                        />
                        {fieldError(`items.${index}.unit`) ? (
                          <p
                            id={`unit-error-${item.key}`}
                            role="alert"
                            className="mt-1 text-sm text-red-600"
                          >
                            {fieldError(`items.${index}.unit`)}
                          </p>
                        ) : null}
                      </div>
                      <div>
                        <label
                          htmlFor={`sku-${item.key}`}
                          className="block text-sm font-medium text-gray-900"
                        >
                          Reference / SKU
                        </label>
                        <input
                          id={`sku-${item.key}`}
                          type="text"
                          maxLength={100}
                          value={item.sku ?? ''}
                          onChange={(event) =>
                            updateLine(item.key, { sku: event.target.value || null })
                          }
                          aria-invalid={Boolean(fieldError(`items.${index}.sku`)) || undefined}
                          aria-describedby={
                            fieldError(`items.${index}.sku`)
                              ? `sku-error-${item.key}`
                              : undefined
                          }
                          className={`${inputClass(Boolean(fieldError(`items.${index}.sku`)))} mt-1`}
                        />
                        {fieldError(`items.${index}.sku`) ? (
                          <p
                            id={`sku-error-${item.key}`}
                            role="alert"
                            className="mt-1 text-sm text-red-600"
                          >
                            {fieldError(`items.${index}.sku`)}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label
                        htmlFor={`quantity-${item.key}`}
                        className="block text-sm font-medium text-gray-900"
                      >
                        Quantity
                      </label>
                      <input
                        id={`quantity-${item.key}`}
                        type="number"
                        min={1}
                        step={1}
                        value={item.quantity}
                        onChange={(event) =>
                          updateLine(item.key, { quantity: event.target.value })
                        }
                        className={`${inputClass(Boolean(fieldError(`items.${index}.quantity`)))} mt-1`}
                      />
                      {fieldError(`items.${index}.quantity`) ? (
                        <p className="mt-1 text-sm text-red-600">
                          {fieldError(`items.${index}.quantity`)}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor={`unit-price-${item.key}`}
                        className="block text-sm font-medium text-gray-900"
                      >
                        Confirmed unit price (MMK)
                      </label>
                      <input
                        id={`unit-price-${item.key}`}
                        type="number"
                        min={1}
                        step={1}
                        value={item.unit_price}
                        onChange={(event) =>
                          updateLine(item.key, { unit_price: event.target.value })
                        }
                        className={`${inputClass(Boolean(fieldError(`items.${index}.unit_price`)))} mt-1`}
                      />
                      {fieldError(`items.${index}.unit_price`) ? (
                        <p className="mt-1 text-sm text-red-600">
                          {fieldError(`items.${index}.unit_price`)}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor={`line-discount-${item.key}`}
                        className="block text-sm font-medium text-gray-900"
                      >
                        Line discount (MMK)
                      </label>
                      <input
                        id={`line-discount-${item.key}`}
                        type="number"
                        min={0}
                        step={1}
                        value={item.discount}
                        onChange={(event) =>
                          updateLine(item.key, { discount: event.target.value })
                        }
                        className={`${inputClass(Boolean(fieldError(`items.${index}.discount`)))} mt-1`}
                      />
                      {fieldError(`items.${index}.discount`) ? (
                        <p className="mt-1 text-sm text-red-600">
                          {fieldError(`items.${index}.discount`)}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor={`line-total-${item.key}`}
                        className="block text-sm font-medium text-gray-900"
                      >
                        Line total
                      </label>
                      <p
                        id={`line-total-${item.key}`}
                        className="mt-2 text-base font-semibold tabular-nums text-ink"
                      >
                        {formatMMK(totals.lineTotals[index] ?? 0)} MMK
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor={`delivery-date-${item.key}`}
                        className="block text-sm font-medium text-gray-900"
                      >
                        Supplier delivery date
                      </label>
                      <input
                        id={`delivery-date-${item.key}`}
                        type="date"
                        value={item.delivery_date}
                        onChange={(event) =>
                          updateLine(item.key, { delivery_date: event.target.value })
                        }
                        className={`${inputClass(Boolean(fieldError(`items.${index}.delivery_date`)))} mt-1`}
                      />
                      {fieldError(`items.${index}.delivery_date`) ? (
                        <p className="mt-1 text-sm text-red-600">
                          {fieldError(`items.${index}.delivery_date`)}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor={`warranty-${item.key}`}
                        className="block text-sm font-medium text-gray-900"
                      >
                        Warranty note
                      </label>
                      <input
                        id={`warranty-${item.key}`}
                        type="text"
                        maxLength={1000}
                        value={item.warranty_note}
                        onChange={(event) =>
                          updateLine(item.key, { warranty_note: event.target.value })
                        }
                        aria-invalid={
                          Boolean(fieldError(`items.${index}.warranty_note`)) || undefined
                        }
                        aria-describedby={
                          fieldError(`items.${index}.warranty_note`)
                            ? `warranty-error-${item.key}`
                            : undefined
                        }
                        className={`${inputClass(Boolean(fieldError(`items.${index}.warranty_note`)))} mt-1`}
                      />
                      {fieldError(`items.${index}.warranty_note`) ? (
                        <p
                          id={`warranty-error-${item.key}`}
                          role="alert"
                          className="mt-1 text-sm text-red-600"
                        >
                          {fieldError(`items.${index}.warranty_note`)}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor={`supplier-note-${item.key}`}
                        className="block text-sm font-medium text-gray-900"
                      >
                        Supplier note
                      </label>
                      <input
                        id={`supplier-note-${item.key}`}
                        type="text"
                        maxLength={1000}
                        value={item.supplier_note}
                        onChange={(event) =>
                          updateLine(item.key, { supplier_note: event.target.value })
                        }
                        aria-invalid={
                          Boolean(fieldError(`items.${index}.supplier_note`)) || undefined
                        }
                        aria-describedby={
                          fieldError(`items.${index}.supplier_note`)
                            ? `supplier-note-error-${item.key}`
                            : undefined
                        }
                        className={`${inputClass(Boolean(fieldError(`items.${index}.supplier_note`)))} mt-1`}
                      />
                      {fieldError(`items.${index}.supplier_note`) ? (
                        <p
                          id={`supplier-note-error-${item.key}`}
                          role="alert"
                          className="mt-1 text-sm text-red-600"
                        >
                          {fieldError(`items.${index}.supplier_note`)}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="grid gap-4 lg:grid-cols-3">
          <section className="space-y-4 rounded-lg border border-rule bg-plate p-4 lg:col-span-2">
            <h2 className="text-base font-semibold text-ink">Quotation terms</h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="service-fee"
                  className="block text-sm font-medium text-gray-900"
                >
                  Service fee percentage
                </label>
                <p className="text-xs text-gray-500">
                  Master Setting default: {context.serviceFeeDefault}%. You can override it for
                  this version.
                </p>
                <input
                  id="service-fee"
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={form.service_fee_percentage}
                  onChange={(event) =>
                    updateForm({ service_fee_percentage: event.target.value })
                  }
                  className={`${inputClass(Boolean(fieldError('service_fee_percentage')))} mt-1`}
                />
                {fieldError('service_fee_percentage') ? (
                  <p className="mt-1 text-sm text-red-600">
                    {fieldError('service_fee_percentage')}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="valid-until"
                  className="block text-sm font-medium text-gray-900"
                >
                  Valid until
                </label>
                <p className="text-xs text-gray-500">
                  Default validity: {context.validityDays} days.
                </p>
                <input
                  id="valid-until"
                  type="date"
                  value={form.valid_until}
                  onChange={(event) => updateForm({ valid_until: event.target.value })}
                  className={`${inputClass(Boolean(fieldError('valid_until')))} mt-1`}
                />
                {fieldError('valid_until') ? (
                  <p className="mt-1 text-sm text-red-600">{fieldError('valid_until')}</p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="quotation-discount"
                  className="block text-sm font-medium text-gray-900"
                >
                  Quotation discount (MMK)
                </label>
                <input
                  id="quotation-discount"
                  type="number"
                  min={0}
                  step={1}
                  value={form.discount}
                  onChange={(event) => updateForm({ discount: event.target.value })}
                  className={`${inputClass(Boolean(fieldError('discount')))} mt-1`}
                />
                {fieldError('discount') ? (
                  <p className="mt-1 text-sm text-red-600">{fieldError('discount')}</p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="delivery-fee"
                  className="block text-sm font-medium text-gray-900"
                >
                  Delivery fee (MMK)
                </label>
                <input
                  id="delivery-fee"
                  type="number"
                  min={0}
                  step={1}
                  value={form.delivery_fee}
                  onChange={(event) => updateForm({ delivery_fee: event.target.value })}
                  className={`${inputClass(Boolean(fieldError('delivery_fee')))} mt-1`}
                />
                {fieldError('delivery_fee') ? (
                  <p className="mt-1 text-sm text-red-600">{fieldError('delivery_fee')}</p>
                ) : null}
              </div>
            </div>

            <div>
              <label
                htmlFor="payment-terms"
                className="block text-sm font-medium text-gray-900"
              >
                Payment terms
              </label>
              <textarea
                id="payment-terms"
                rows={2}
                maxLength={1000}
                value={form.payment_terms}
                onChange={(event) => updateForm({ payment_terms: event.target.value })}
                className={`${inputClass(Boolean(fieldError('payment_terms')))} mt-1`}
              />
              {fieldError('payment_terms') ? (
                <p className="mt-1 text-sm text-red-600">{fieldError('payment_terms')}</p>
              ) : null}
              <p className="mt-1 text-xs text-gray-500">
                Payment method is fixed to Cash on Delivery.
              </p>
            </div>

            <div>
              <label
                htmlFor="admin-note"
                className="block text-sm font-medium text-gray-900"
              >
                Note to customer <span className="font-normal text-gray-500">(optional)</span>
              </label>
              <textarea
                id="admin-note"
                rows={3}
                maxLength={2000}
                value={form.admin_note}
                onChange={(event) => updateForm({ admin_note: event.target.value })}
                className={`${inputClass(Boolean(fieldError('admin_note')))} mt-1`}
                placeholder="Included in the PDF and email."
              />
              {fieldError('admin_note') ? (
                <p className="mt-1 text-sm text-red-600">{fieldError('admin_note')}</p>
              ) : null}
            </div>
          </section>

          <aside className="space-y-4">
            <section className="rounded-lg border border-rule bg-plate p-4">
              <h2 className="text-base font-semibold text-ink">Totals preview</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-gray-600">Subtotal</dt>
                  <dd className="tabular-nums text-ink">{formatMMK(totals.subtotal)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-gray-600">Discount</dt>
                  <dd className="tabular-nums text-ink">−{formatMMK(Number(form.discount) || 0)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-gray-600">Delivery fee</dt>
                  <dd className="tabular-nums text-ink">
                    {formatMMK(Number(form.delivery_fee) || 0)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-gray-600">
                    Service fee ({Number(form.service_fee_percentage) || 0}%)
                  </dt>
                  <dd className="tabular-nums text-ink">{formatMMK(totals.service_fee)}</dd>
                </div>
                <div className="flex justify-between gap-3 border-t border-rule pt-2 text-base font-semibold">
                  <dt className="text-ink">Total</dt>
                  <dd className="tabular-nums text-ink">{formatMMK(totals.total_amount)} MMK</dd>
                </div>
              </dl>
              <p className="mt-3 text-xs text-gray-500">
                Preview only. Saving recalculates these values on the server.
              </p>
            </section>

            <section className="rounded-lg border border-rule bg-plate p-4">
              <h2 className="text-base font-semibold text-ink">Save draft</h2>
              <p className="mt-1 text-xs text-gray-500">
                Drafts can be edited until sent. Sending locks the version and emails the
                customer.
              </p>
              <button
                type="submit"
                disabled={saving || form.items.length === 0}
                className={`${primaryButtonClass} mt-3 w-full`}
              >
                {saving ? 'Saving…' : editingId !== null ? 'Save draft changes' : 'Create draft'}
              </button>
              <Link
                to={`/admin/quotation-requests/${context.requestId}`}
                className={`${secondaryButtonClass} mt-2 w-full`}
              >
                Back to request
              </Link>
            </section>
          </aside>
        </div>
      </form>

      <CatalogProductPickerDialog
        open={catalogOpen}
        onClose={closeCatalogPicker}
        onSelect={selectCatalogProduct}
      />
    </div>
  );
}
