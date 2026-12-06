/**
 * Quotation Request Form (Task 06).
 *
 * The customer-side half of LogicFlow §5. Contact fields prefill from the
 * customer profile but are editable — whatever is in them at submit time is
 * what gets snapshotted. Delivery chooses between a saved address book entry
 * and manual entry (which can opt into the address book). The item summary is
 * the browser cart plus any free-text manual lines the customer adds for
 * items that are not in the catalog, and the POST happens through
 * `submitQuotationRequest` so the cart is cleared strictly on success.
 *
 * Every required state from the Definition of Done is handled: profile /
 * address loading (with retry), an empty cart with manual entry, local +
 * server field errors, and 401/403 permission problems that send the buyer to
 * `/login`.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiTrash2 } from 'react-icons/fi';
import {
  Alert,
  Field,
  LoadingPanel,
  PageHeader,
  StatusBadge,
  describeCustomerLoadError,
  inputClass,
  joinIds,
  primaryButtonClass,
  secondaryButtonClass,
  type LoadErrorState,
} from '../../../components/catalog-ui/CatalogUi';
import { getCustomerProfile } from '../../customer/api/profileApi';
import {
  listCustomerAddresses,
  type CustomerAddress,
} from '../../customer/api/addressesApi';
import { useAuth, type User } from '../../../lib/auth-context';
import { useCart } from '../../../lib/cart-context';
import { useI18n, type TranslationKey, type Translator } from '../../../lib/i18n-context';
import { formatMMK } from '../../../lib/money';
import { lineKey, needsSupplierConfirmation, type CartItem } from '../../../lib/cart-storage';
import {
  matchQuotationImport,
  type ImportMatchResult,
  type QuotationRequest,
  type QuotationRequestImportInput,
} from '../api/quotationsApi';
import ExcelImportCard from '../components/ExcelImportCard';
import { ProductThumb } from '../../../components/catalog-ui/ProductThumb';
import {
  buildQuotationRequestPayload,
  emptyManualQuotationItem,
  prefillManualFromAddress,
  splitServerErrors,
  todayISODate,
  type AddressMode,
  type ManualAddressState,
  type ManualQuotationItemState,
  type QuotationContactState,
} from '../lib/quotationForm';
import {
  downloadImportTemplate,
  ImportFileError,
  parseImportFile,
  type ImportFileErrorCode,
  type ParsedImport,
} from '../lib/quotationItemImport';
import { submitQuotationRequest } from '../lib/submitQuotationRequest';

const ADDRESS_PAGE_SIZE = 50; // the picker never pages; 50 covers MVP books

/** Request-time contact state prefilled from the signed-in user while loading. */
function contactFromUser(user: User | null): QuotationContactState {
  return {
    name: user?.name ?? '',
    phone: user?.phone ?? '',
    company_name: user?.company_name ?? '',
    email: user?.email ?? '',
  };
}

const MANUAL_FIELDS: Array<{
  key: keyof ManualAddressState;
  labelKey: TranslationKey;
  required: boolean;
  type?: string;
}> = [
  { key: 'contact_name', labelKey: 'contactDelivery', required: true },
  { key: 'phone', labelKey: 'deliveryPhone', required: true, type: 'tel' },
  { key: 'city', labelKey: 'city', required: true },
  { key: 'township', labelKey: 'township', required: false },
  { key: 'ward', labelKey: 'ward', required: false },
  { key: 'street', labelKey: 'street', required: false },
  { key: 'building_no', labelKey: 'buildingNumber', required: false },
  { key: 'landmark', labelKey: 'landmark', required: false },
];

export default function QuotationRequestFormPage({
  requestMode = 'cart',
}: {
  /** `excel` is the Excel/CSV-only request page. */
  requestMode?: 'cart' | 'excel';
}) {
  const { t } = useI18n();
  const { items, clear } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const isExcelMode = requestMode === 'excel';

  // Load state
  const [addresses, setAddresses] = useState<CustomerAddress[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadErrorState | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  // Form state
  const [contact, setContact] = useState<QuotationContactState>(() => contactFromUser(user));
  const [mode, setMode] = useState<AddressMode>('saved');
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [manual, setManual] = useState<ManualAddressState>(prefillManualFromAddress(null));
  const manualDirtyRef = useRef(false);
  const [saveToAddressBook, setSaveToAddressBook] = useState(false);
  const [requiredDeliveryDate, setRequiredDeliveryDate] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [manualItems, setManualItems] = useState<ManualQuotationItemState[]>([]);

  // Excel-only request mode: parsed file reference rows plus the editable
  // accepted rows that become request items.
  const [parsedImport, setParsedImport] = useState<ParsedImport | null>(null);
  const [excelRows, setExcelRows] = useState<ManualQuotationItemState[]>([]);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importMatches, setImportMatches] = useState<Record<number, ImportMatchResult>>({});
  const [matchBusy, setMatchBusy] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const matchRequestRef = useRef(0);

  // Submit state
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<QuotationRequest | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string[]>>({});
  const [addressFieldErrors, setAddressFieldErrors] = useState<Record<string, string[]>>({});
  const [itemErrors, setItemErrors] = useState<Array<{ key: string; message: string }>>([]);

  // Profile prefill is a nicety — the picker and the submit path must still
  // work if it fails — so the profile is fetched permissively here.
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setIsLoading(true);
      setLoadError(null);

      const [profileResponse, addressesResponse] = await Promise.all([
        getCustomerProfile(),
        listCustomerAddresses({ page: 1, per_page: ADDRESS_PAGE_SIZE }),
      ]);

      if (cancelled) return;

      if (profileResponse.success && profileResponse.data) {
        const customer = profileResponse.data.customer;
        setContact({
          name: customer.name,
          phone: customer.phone,
          company_name: customer.company_name ?? '',
          email: customer.email ?? '',
        });
      }

      if (addressesResponse.success && addressesResponse.data) {
        const loaded = addressesResponse.data.addresses;
        const fallback =
          loaded.find((address) => address.is_default) ?? loaded[0] ?? null;

        setAddresses(loaded);
        if (loaded.length > 0 && fallback) {
          setMode('saved');
          setSelectedAddressId(fallback.id);
        } else {
          setMode('manual');
        }
        setIsLoading(false);
        return;
      }

      // The address book must be readable to submit; the profile is not.
      setLoadError(describeCustomerLoadError(addressesResponse, t('addressBookLoadSubject')));
      setIsLoading(false);
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [reloadToken, t]);

  const selectedAddress =
    addresses?.find((address) => address.id === selectedAddressId) ?? null;

  const switchMode = (next: AddressMode) => {
    setMode(next);

    if (next === 'manual' && !manualDirtyRef.current) {
      // "Prefills from defaults when empty": starting manual entry seeds it
      // with the address that was about to be used.
      setManual(prefillManualFromAddress(selectedAddress));
    }
  };

  const changeManualField = (key: keyof ManualAddressState, value: string) => {
    manualDirtyRef.current = true;
    setManual((current) => ({ ...current, [key]: value }));
  };

  const errorFor = (key: string): string[] | null =>
    formErrors[key] ?? addressFieldErrors[key] ?? null;

  const addManualItem = () => {
    setManualItems((current) => [...current, emptyManualQuotationItem()]);
  };

  const updateManualItem = (
    key: string,
    patch: Partial<ManualQuotationItemState>,
  ) => {
    setManualItems((current) =>
      current.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
  };

  const removeManualItem = (key: string) => {
    setManualItems((current) => current.filter((item) => item.key !== key));
  };

  const updateExcelRow = (key: string, patch: Partial<ManualQuotationItemState>) => {
    setExcelRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );

    // A changed name/SKU invalidates the preflight suggestion for that row.
    if (patch.product_name !== undefined || patch.sku !== undefined) {
      setImportMatches({});
    }
  };

  const removeExcelRow = (key: string) => {
    setExcelRows((current) => current.filter((row) => row.key !== key));
  };

  const handleSelectImportFile = async (file: File) => {
    setImportBusy(true);
    setImportError(null);
    setItemErrors([]);
    setBanner(null);
    setImportMatches({});
    setMatchError(null);
    matchRequestRef.current += 1;
    const requestToken = matchRequestRef.current;

    let parsed: ParsedImport;

    try {
      parsed = await parseImportFile(file);
    } catch (error) {
      setParsedImport(null);
      setExcelRows([]);
      setImportBusy(false);
      setImportError(
        error instanceof ImportFileError
          ? importErrorMessage(error.code, t)
          : t('excelImportReadFailed'),
      );
      return;
    }

    setParsedImport(parsed);
    setExcelRows(
      parsed.acceptedRows.map((row) => ({
        key: `excel-${row.rowNumber}-${Math.random().toString(36).slice(2, 8)}`,
        product_name: row.productName,
        sku: row.sku,
        sourceRowNumber: row.rowNumber,
        quantity: String(row.quantity ?? 1),
        unit: row.unit,
      })),
    );
    setImportBusy(false);
    setMatchBusy(true);

    try {
      const matchResponse = await matchQuotationImport(
        parsed.rows.map((row) => ({
          row_number: row.rowNumber,
          product_name: row.productName === '' ? null : row.productName,
          sku: row.sku === '' ? null : row.sku,
        })),
      );

      if (requestToken !== matchRequestRef.current) return;

      if (matchResponse.success && matchResponse.data) {
        const matches: Record<number, ImportMatchResult> = {};
        for (const match of matchResponse.data.matches) {
          matches[match.row_number] = match;
        }
        setImportMatches(matches);
      } else {
        setMatchError(t('excelCatalogUnavailable'));
      }
    } catch {
      if (requestToken === matchRequestRef.current) {
        setMatchError(t('excelCatalogUnavailable'));
      }
    } finally {
      if (requestToken === matchRequestRef.current) {
        setMatchBusy(false);
      }
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setBanner(null);
    setFormErrors({});
    setAddressFieldErrors({});
    setItemErrors([]);
    setImportError(null);

    if (isExcelMode && (!parsedImport || excelRows.length === 0)) {
      setImportError(t('excelImportRequired'));
      setBanner(t('excelImportRequired'));
      window.scrollTo(0, 0);
      return;
    }

    const importMeta: QuotationRequestImportInput | null =
      isExcelMode && parsedImport
        ? {
            file_name: parsedImport.fileName.slice(0, 255),
            file_type: parsedImport.fileType,
            rows: parsedImport.rows.map((row) => ({
              row_number: row.rowNumber,
              product_name:
                row.productName === '' ? null : row.productName.slice(0, 255),
              sku: row.sku === '' ? null : row.sku.slice(0, 100),
              quantity: row.quantity,
              unit: row.unit === '' ? null : row.unit.slice(0, 50),
            })),
          }
        : null;

    const built = buildQuotationRequestPayload({
      contact,
      selectedAddressId,
      mode,
      manual,
      addresses: addresses ?? [],
      items,
      manualItems: isExcelMode ? excelRows : manualItems,
      importMeta,
      requiredDeliveryDate,
      customerNote,
      t,
      saveToAddressBook: mode === 'manual' && saveToAddressBook,
    });

    if (!built.ok || !built.payload) {
      setFormErrors(built.fieldErrors);
      setAddressFieldErrors(built.addressErrors);
      setItemErrors(built.itemErrors);
      setBanner(itemErrorsFallbackMessage(built, t('correctHighlighted'), t));
      window.scrollTo(0, 0);
      return;
    }

    setSubmitting(true);

    const result = await submitQuotationRequest({
      payload: built.payload,
      addressInput: built.addressInput,
      t,
      // Cart clearing is isolated inside the helper and only fires on 201.
      // Both request modes own the browser cart once order-list items are
      // included.
      clearCart: clear,
    });

    if (result.ok) {
      setSubmitted(result.quotationRequest);
      window.scrollTo(0, 0);
      setSubmitting(false);
      return;
    }

    setSubmitting(false);

    if (result.needsLogin) {
      navigate('/login');
      return;
    }

    if (result.stage === 'request') {
      const split = splitServerErrors(result.errors ?? {});
      setFormErrors(split.fieldErrors);
      setItemErrors(split.itemErrors);
    } else {
      setAddressFieldErrors({ ...(result.errors ?? {}) });
    }

    setBanner(result.message);
    window.scrollTo(0, 0);
  };

  // ---------- Early states ----------

  if (submitted) {
    return <SubmittedView quotation={submitted} t={t} isExcel={isExcelMode} />;
  }

  if (loadError && (loadError.needsLogin || addresses === null)) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t(isExcelMode ? 'excelRequestTitle' : 'requestQuotationTitle')}
        />
        <div className="rounded-lg border border-red-200 bg-red-50 p-6" role="alert">
          <h2 className="text-lg font-semibold text-red-800">
            {t('quotationFormUnavailable')}
          </h2>
          <p className="mt-1 text-sm text-red-700">{loadError.message}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setReloadToken((token) => token + 1)}
              className={primaryButtonClass}
            >
              {t('tryAgain')}
            </button>
            {loadError.needsLogin ? (
              <button
                type="button"
                onClick={() => navigate('/login')}
                className={secondaryButtonClass}
              >
                {t('goToLogin')}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t(isExcelMode ? 'excelRequestTitle' : 'requestQuotationTitle')}
        />
        <LoadingPanel label={t('preparingQuotationRequest')} />
      </div>
    );
  }

  const itemCount = items.reduce((total, item) => total + item.quantity, 0);
  const subtotal = items.reduce((total, item) => total + item.unit_price * item.quantity, 0);
  const hasSupplierConfirmationLines = items.some((item) =>
    needsSupplierConfirmation(item.stock_status),
  );

  // ---------- Submitted form ----------

  return (
    <form onSubmit={handleSubmit} className="pb-28 space-y-6 sm:pb-0" aria-busy={submitting}>
      <PageHeader
        title={t(isExcelMode ? 'excelRequestTitle' : 'requestQuotationTitle')}
        description={t(
          isExcelMode ? 'excelRequestDescription' : 'quotationRequestDescription',
        )}
        action={
          <Link
            to={isExcelMode ? '/quotations/new' : '/quotations/new/excel'}
            className={secondaryButtonClass}
          >
            {t(isExcelMode ? 'cartModeSwitch' : 'excelModeSwitch')}
          </Link>
        }
      />

      {isExcelMode && items.length > 0 ? (
        <Alert tone="info">{t('excelCartIncluded', { count: items.length })}</Alert>
      ) : null}

      {banner ? (
        <Alert tone="error">
          {banner}
          {itemErrors.length > 0 ? (
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {itemErrors.map((error) => (
                <li key={error.key}>{error.message}</li>
              ))}
            </ul>
          ) : null}
        </Alert>
      ) : null}

      {isExcelMode ? (
        <>
          {items.length > 0 ? (
            <section className="space-y-3" aria-label={t('excelCartItemsTitle')}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold text-ink">
                  {t('excelCartItemsTitle')}
                </h2>
                <p className="text-xs text-gray-500">
                  {t('orderListSummaryCount', {
                    units: itemCount,
                    unitLabel: t(itemCount === 1 ? 'unit' : 'units'),
                    lines: items.length,
                    lineLabel: t(items.length === 1 ? 'line' : 'lines'),
                  })}
                </p>
              </div>
              <CartLineCards items={items} itemErrors={itemErrors} />
            </section>
          ) : null}

          <ExcelImportCard
            parsed={parsedImport}
            rows={excelRows}
            matches={importMatches}
            busy={importBusy}
            matchBusy={matchBusy}
            matchError={matchError}
            error={importError}
            itemErrors={itemErrors}
            itemIndexOffset={items.length}
            onSelectFile={(file) => void handleSelectImportFile(file)}
            onUpdateRow={updateExcelRow}
            onRemoveRow={removeExcelRow}
            onDownloadTemplate={downloadImportTemplate}
          />
        </>
      ) : (
        <>
      {/* Order summary derived from the cart snapshot lines, one card per line. */}
      <section className="space-y-3" aria-label={t('orderListSummary')}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-ink">{t('orderListSummary')}</h2>
          {items.length + manualItems.length > 0 ? (
            <p className="text-xs text-gray-500">
              {t('orderListSummaryCount', {
                units: itemCount,
                unitLabel: t(itemCount === 1 ? 'unit' : 'units'),
                lines: items.length + manualItems.length,
                lineLabel: t(
                  items.length + manualItems.length === 1 ? 'line' : 'lines',
                ),
              })}
            </p>
          ) : null}
        </div>

        <CartLineCards items={items} itemErrors={itemErrors} />

        <div className="rounded-xl border border-rule bg-plate p-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink">{t('manualItemTitle')}</h3>
              <p className="mt-1 text-xs text-gray-500">{t('manualItemHint')}</p>
            </div>
            <button type="button" onClick={addManualItem} className={secondaryButtonClass}>
              + {t('addManualItem')}
            </button>
          </div>

          {items.length === 0 && manualItems.length === 0 ? (
            <p className="mt-3 rounded-md bg-paper px-3 py-2 text-xs text-gray-600">
              {t('manualItemRequired')}
            </p>
          ) : null}

          {manualItems.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {manualItems.map((item, index) => {
                const lineIndex = items.length + index;
                const nameError = itemErrors.find(
                  (error) => error.key === `items.${lineIndex}.product_name`,
                );
                const quantityError = itemErrors.find(
                  (error) => error.key === `items.${lineIndex}.quantity`,
                );

                return (
                  <li
                    key={item.key}
                    className="grid gap-2 rounded-lg border border-rule bg-white p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_110px_auto]"
                  >
                    <div>
                      <label className="block text-xs font-medium text-gray-700">
                        {t('manualItemName')}
                      </label>
                      <input
                        type="text"
                        maxLength={255}
                        value={item.product_name}
                        onChange={(event) =>
                          updateManualItem(item.key, { product_name: event.target.value })
                        }
                        className={`${inputClass(Boolean(nameError))} mt-1`}
                        placeholder={t('manualItemNamePlaceholder')}
                      />
                      {nameError ? (
                        <p className="mt-1 text-xs text-red-600">{nameError.message}</p>
                      ) : null}
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700">
                        {t('manualItemUnit')}
                      </label>
                      <input
                        type="text"
                        maxLength={50}
                        value={item.unit}
                        onChange={(event) =>
                          updateManualItem(item.key, { unit: event.target.value })
                        }
                        className={`${inputClass(false)} mt-1`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700">
                        {t('quantity')}
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(event) =>
                          updateManualItem(item.key, { quantity: event.target.value })
                        }
                        className={`${inputClass(Boolean(quantityError))} mt-1`}
                      />
                      {quantityError ? (
                        <p className="mt-1 text-xs text-red-600">{quantityError.message}</p>
                      ) : null}
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={() => removeManualItem(item.key)}
                        aria-label={t('removeManualItem')}
                        title={t('removeManualItem')}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-white text-red-600 hover:border-red-200 hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-1"
                      >
                        <FiTrash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        <div className="rounded-xl border border-rule bg-plate shadow-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-3 px-4 py-3">
            <p className="text-sm font-medium text-gray-600">{t('subtotalDisplayPrice')}</p>
            <p className="text-lg font-semibold text-ink tabular-nums">
              {formatMMK(subtotal)} {t('mmk')}
            </p>
          </div>
          <p className="border-t border-rule px-4 py-3 text-xs text-gray-500">
            {t('orderListSummaryNotice')}
          </p>
          {hasSupplierConfirmationLines ? (
            <p className="border-t border-purple-100 bg-purple-50/60 px-4 py-2 text-xs text-purple-800">
              {t('someLinesNeedSupplierConfirmation')}
            </p>
          ) : null}
        </div>
      </section>
        </>
      )}

      {/* Contact details (request-time snapshot). */}
      <section className="rounded-xl border border-rule bg-plate p-4 shadow-sm sm:p-6" aria-label={t('contactDetails')}>
        <h2 className="text-base font-semibold text-ink">{t('contactDetails')}</h2>
        <p className="mt-1 text-xs text-gray-500">
          {t('contactDetailsHint')}
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t('yourName')} htmlFor="qt-name" required error={errorFor('name')}>
            <input
              id="qt-name"
              type="text"
              autoComplete="name"
              value={contact.name}
              onChange={(event) =>
                setContact((current) => ({ ...current, name: event.target.value }))
              }
              aria-invalid={(errorFor('name')?.length ?? 0) > 0 || undefined}
              aria-describedby={joinIds(errorFor('name') ? 'qt-name-error' : null)}
              className={inputClass(Boolean(errorFor('name')))}
            />
          </Field>

          <Field label={t('phoneNumber')} htmlFor="qt-phone" required error={errorFor('phone')}>
            <input
              id="qt-phone"
              type="tel"
              autoComplete="tel"
              value={contact.phone}
              onChange={(event) =>
                setContact((current) => ({ ...current, phone: event.target.value }))
              }
              aria-invalid={(errorFor('phone')?.length ?? 0) > 0 || undefined}
              aria-describedby={joinIds(errorFor('phone') ? 'qt-phone-error' : null)}
              className={inputClass(Boolean(errorFor('phone')))}
            />
          </Field>

          <Field label={t('companyName')} htmlFor="qt-company" error={errorFor('company_name')}>
            <input
              id="qt-company"
              type="text"
              autoComplete="organization"
              value={contact.company_name}
              onChange={(event) =>
                setContact((current) => ({ ...current, company_name: event.target.value }))
              }
              aria-invalid={(errorFor('company_name')?.length ?? 0) > 0 || undefined}
              aria-describedby={joinIds(errorFor('company_name') ? 'qt-company-error' : null)}
              className={inputClass(Boolean(errorFor('company_name')))}
            />
          </Field>

          <Field
            label={t('email')}
            htmlFor="qt-email"
            error={errorFor('email')}
            hint={t('emailQuotationHint')}
            hintId="qt-email-hint"
          >
            <input
              id="qt-email"
              type="email"
              autoComplete="email"
              value={contact.email}
              onChange={(event) =>
                setContact((current) => ({ ...current, email: event.target.value }))
              }
              aria-invalid={(errorFor('email')?.length ?? 0) > 0 || undefined}
              aria-describedby={joinIds(
                'qt-email-hint',
                errorFor('email') ? 'qt-email-error' : null,
              )}
              className={inputClass(Boolean(errorFor('email')))}
            />
          </Field>
        </div>
      </section>

      {/* Delivery address: saved entries or manual entry. */}
      <section className="rounded-xl border border-rule bg-plate p-4 shadow-sm sm:p-6" aria-label={t('deliveryAddress')}>
        <h2 className="text-base font-semibold text-ink">{t('deliveryAddress')}</h2>
        <p className="mt-1 text-sm text-gray-600">
          {addresses && addresses.length > 0
            ? t('deliveryAddressHintSaved')
            : t('deliveryAddressHintManual')}
        </p>
        {errorFor('delivery_address') ? (
          <p role="alert" id="qt-delivery-address-error" className="mt-2 text-sm text-red-600">
            {errorFor('delivery_address')![0]}
          </p>
        ) : null}

        {addresses && addresses.length > 0 ? (
          <div className="mt-4 grid gap-3" role="radiogroup" aria-label={t('deliveryAddressOptions')}>
            {addresses.map((address) => (
              <label
                key={address.id}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 motion-safe:transition-colors ${
                  mode === 'saved' && selectedAddressId === address.id
                    ? 'border-ink ring-1 ring-ink'
                    : 'border-gray-300 hover:border-gray-400'
                }`}
              >
                <input
                  type="radio"
                  name="qt-address-mode"
                  value={`saved-${address.id}`}
                  checked={mode === 'saved' && selectedAddressId === address.id}
                  onChange={() => {
                    setSelectedAddressId(address.id);
                    switchMode('saved');
                  }}
                  disabled={submitting}
                  className="mt-1 h-4 w-4 flex-none border-gray-300 text-primary focus:ring-accent"
                />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-gray-900">
                      {address.contact_name}
                    </span>
                    {address.is_default ? (
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600 ring-1 ring-inset ring-gray-500/20">
                        {t('default')}
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-sm text-gray-700">
                    {address.phone} · {address.city}
                    {address.township ? `, ${address.township}` : ''}
                  </span>
                  <span className="mt-1 block text-xs text-gray-500">{address.full_address}</span>
                </span>
              </label>
            ))}

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 motion-safe:transition-colors ${
                mode === 'manual'
                  ? 'border-ink ring-1 ring-ink'
                  : 'border-gray-300 hover:border-gray-400'
              }`}
            >
              <input
                type="radio"
                name="qt-address-mode"
                value="manual"
                checked={mode === 'manual'}
                onChange={() => switchMode('manual')}
                disabled={submitting}
                className="mt-1 h-4 w-4 flex-none border-gray-300 text-primary focus:ring-accent"
              />
              <span className="text-sm font-semibold text-gray-900">
                {t('useDifferentAddress')}
              </span>
            </label>
          </div>
        ) : null}

        {mode === 'manual' ? (
          <div className="mt-4 rounded-lg border border-gray-200 p-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {MANUAL_FIELDS.map((field) => {
                const addressError =
                  addressFieldErrors[field.key] ?? formErrors[field.key] ?? null;
                const hasError = (addressError?.length ?? 0) > 0;
                // The address-book API requires a township, while a
                // one-off manual delivery address does not.
                const isRequired =
                  field.required || (saveToAddressBook && field.key === 'township');

                return (
                  <Field
                    key={field.key}
                    label={t(field.labelKey)}
                    htmlFor={`qt-manual-${field.key}`}
                    required={isRequired}
                    error={addressError}
                  >
                    <input
                      id={`qt-manual-${field.key}`}
                      type={field.type ?? 'text'}
                      value={manual[field.key]}
                      onChange={(event) => changeManualField(field.key, event.target.value)}
                      disabled={submitting}
                      aria-invalid={hasError || undefined}
                      aria-describedby={joinIds(
                        addressError ? `qt-manual-${field.key}-error` : null,
                      )}
                      className={inputClass(hasError)}
                    />
                  </Field>
                );
              })}

              <Field
                label={t('fullAddressOptional')}
                htmlFor="qt-manual-full_address"
                error={errorFor('full_address')}
                hint={t('fullAddressHint')}
                hintId="qt-manual-full_address-hint"
              >
                <textarea
                  id="qt-manual-full_address"
                  rows={2}
                  value={manual.full_address}
                  onChange={(event) => changeManualField('full_address', event.target.value)}
                  disabled={submitting}
                  aria-invalid={(errorFor('full_address')?.length ?? 0) > 0 || undefined}
                  aria-describedby={joinIds(
                    'qt-manual-full_address-hint',
                    errorFor('full_address') ? 'qt-manual-full_address-error' : null,
                  )}
                  className={inputClass(Boolean(errorFor('full_address')))}
                />
              </Field>
            </div>

            <label className="mt-3 flex items-start gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={saveToAddressBook}
                onChange={(event) => setSaveToAddressBook(event.target.checked)}
                disabled={submitting}
                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-primary focus:ring-accent"
              />
              <span>
                {t('saveAddress')}
                <span className="sr-only">
                  {' '}
                  {t('saveAddressRequired')}
                </span>
              </span>
            </label>
            {saveToAddressBook ? (
              <p className="mt-1 text-xs text-gray-500">
                {t('saveAddressHint')}
              </p>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Delivery preferences. */}
      <section className="rounded-xl border border-rule bg-plate p-4 shadow-sm sm:p-6" aria-label={t('deliveryPreferences')}>
        <h2 className="text-base font-semibold text-ink">{t('deliveryPreferences')}</h2>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label={t('requiredDeliveryDate')}
            htmlFor="qt-date"
            error={errorFor('required_delivery_date')}
            hint={t('requiredDeliveryDateHint')}
            hintId="qt-date-hint"
          >
            <input
              id="qt-date"
              type="date"
              min={todayISODate()}
              value={requiredDeliveryDate}
              onChange={(event) => setRequiredDeliveryDate(event.target.value)}
              disabled={submitting}
              aria-invalid={(errorFor('required_delivery_date')?.length ?? 0) > 0 || undefined}
              aria-describedby={joinIds(
                'qt-date-hint',
                errorFor('required_delivery_date') ? 'qt-date-error' : null,
              )}
              className={inputClass(Boolean(errorFor('required_delivery_date')))}
            />
          </Field>

          <Field
            label={t('noteSalesTeam')}
            htmlFor="qt-note"
            error={errorFor('customer_note')}
            hint={t('noteSalesTeamHint')}
            hintId="qt-note-hint"
          >
            <textarea
              id="qt-note"
              rows={3}
              value={customerNote}
              onChange={(event) => setCustomerNote(event.target.value)}
              disabled={submitting}
              aria-invalid={(errorFor('customer_note')?.length ?? 0) > 0 || undefined}
              aria-describedby={joinIds(
                'qt-note-hint',
                errorFor('customer_note') ? 'qt-note-error' : null,
              )}
              className={inputClass(Boolean(errorFor('customer_note')))}
            />
          </Field>
        </div>
      </section>

      {/* Sticky mobile / static desktop submit area, mirroring the cart page. */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-rule bg-plate/95 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:static sm:rounded-lg sm:border sm:border-rule sm:bg-plate sm:p-6 sm:pb-6">
        <button
          type="submit"
          disabled={submitting}
          className={`${primaryButtonClass} w-full`}
        >
          {submitting ? t('submitting') : t('submitQuotationRequest')}
        </button>
        <p className="mt-2 text-xs text-gray-500">
          {submitting
            ? t('submittingRequestHint')
            : isExcelMode
              ? t('excelSubmitHint')
              : t('cartClearAfterSubmit')}
        </p>
      </div>
    </form>
  );
}

function CartLineCards({
  items,
  itemErrors,
}: {
  items: CartItem[];
  itemErrors: Array<{ key: string; message: string }>;
}) {
  const { t, displayName } = useI18n();

  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {items.map((item, index) => {
        const quantityError = itemErrors.find(
          (error) => error.key === `items.${index}.quantity`,
        );

        return (
          <li
            key={lineKey(item)}
            className="flex h-full flex-col rounded-xl border border-rule bg-plate p-3.5 shadow-sm motion-safe:transition-all hover:border-primary/30 hover:shadow-md"
          >
            <div className="flex items-start gap-3">
              <ProductThumb
                src={item.photo_url}
                name={item.name_en || item.name_mm}
                alt={displayName(item)}
                initialClassName="text-xl"
                className="h-14 w-14 flex-none rounded-lg object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-snug text-gray-900">
                  {displayName(item)}
                </p>
                {item.variant_label ? (
                  <p className="mt-0.5 text-xs font-medium text-accent">
                    {item.variant_label}
                  </p>
                ) : null}
                <p className="mt-0.5 truncate text-xs text-gray-500">
                  {item.supplier_name ?? t('supplierDefault')}
                  {item.sku ? ` · ${t('sku', { sku: item.sku })}` : ''}
                </p>
              </div>
              <span className="flex-none rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary tabular-nums">
                ×{item.quantity}
              </span>
            </div>

            <div className="mt-3 border-t border-rule pt-3">
              <p className="text-[11px] text-gray-500">
                {t('displayPrice')} · {formatMMK(item.unit_price)} {t('mmk')}
                {item.unit ? ` / ${item.unit}` : ''}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-ink">
                {formatMMK(item.unit_price * item.quantity)} {t('mmk')}
              </p>
            </div>

            {needsSupplierConfirmation(item.stock_status) ? (
              <p className="mt-2 rounded-md bg-purple-50 px-2 py-1 text-xs text-purple-800">
                {t('lineSupplierConfirmation')}
              </p>
            ) : null}
            {quantityError ? (
              <p role="alert" className="mt-2 text-xs text-red-600">
                {quantityError.message}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function importErrorMessage(code: ImportFileErrorCode, t: Translator): string {
  switch (code) {
    case 'unsupported_type':
      return t('excelImportUnsupported');
    case 'too_large':
      return t('excelImportTooLarge');
    case 'too_many_rows':
      return t('excelImportTooManyRows');
    case 'too_many_accepted':
      return t('excelImportTooManyAccepted');
    case 'no_valid_rows':
      return t('excelImportNoValidRows');
    case 'read_failed':
    default:
      return t('excelImportReadFailed');
  }
}

function itemErrorsFallbackMessage(
  built: ReturnType<typeof buildQuotationRequestPayload>,
  fallback: string,
  t: Translator,
): string {
  if (built.itemErrors.length === 0) return fallback;

  const hasNameIssue = built.itemErrors.some(
    (error) => error.key === 'items' || error.key.endsWith('.product_name'),
  );

  return hasNameIssue ? t('correctHighlighted') : t('quantitiesNeedAttention');
}

/** Post-submit success state (LogicFlow §5: show the quotation number). */
function SubmittedView({
  quotation,
  t,
  isExcel,
}: {
  quotation: QuotationRequest;
  t: Translator;
  isExcel: boolean;
}) {
  return (
    <div className="space-y-6">
      <Alert tone="success">{t('quotationSubmitted')}</Alert>

      <section
        className="rounded-xl border border-rule bg-plate p-6 shadow-sm"
        aria-label={t('quotationRequestConfirmation')}
      >
        <h1 className="text-base font-medium text-gray-600">
          {t('quotationRequestId', { number: quotation.quotation_number })}
        </h1>
        <p className="mt-2 flex items-center gap-2 text-sm text-gray-700">
          {t('status')}: <StatusBadge status={quotation.status} />
        </p>

        <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-rule pt-4 sm:grid-cols-2">
          <div>
            <dt className="text-sm font-medium text-gray-500">{t('contact')}</dt>
            <dd className="mt-1 text-sm text-gray-900">
              {quotation.customer_name} · {quotation.phone}
            </dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-gray-500">{t('deliverTo')}</dt>
            <dd className="mt-1 text-sm text-gray-900">
              {quotation.city}
              {quotation.township ? `, ${quotation.township}` : ''}
              <span className="block text-xs text-gray-500">{quotation.delivery_address}</span>
            </dd>
          </div>
        </dl>

        <ul className="mt-6 grid grid-cols-1 gap-3 border-t border-rule pt-4 sm:grid-cols-2">
          {quotation.items.map((item, index) => (
            <li
              key={`${item.product_id}-${index}`}
              className="flex h-full flex-col rounded-xl border border-rule bg-gray-50/60 p-3.5"
            >
              <p className="text-sm font-semibold text-gray-900">
                {item.product_name_snapshot}
              </p>
              {item.specification_snapshot ? (
                <p className="mt-0.5 text-xs text-gray-500">{item.specification_snapshot}</p>
              ) : null}

              <div className="mt-auto flex items-end justify-between gap-2 border-t border-rule pt-2.5">
                <p className="text-xs text-gray-500">{t('lineTotal')}</p>
                <p className="text-sm font-medium tabular-nums text-ink">
                  {item.quantity} × {formatMMK(item.display_price)} {t('mmk')}
                </p>
              </div>

              {item.stock_status === 'SUPPLIER_CONFIRMATION_REQUIRED' ? (
                <p className="mt-2 text-xs text-purple-700">
                  {t('supplierConfirmationRequired')}
                </p>
              ) : null}
            </li>
          ))}
        </ul>

        <p className="mt-6 border-t border-rule pt-4 text-sm text-gray-600">
          {isExcel ? t('excelRequestSubmittedHint') : t('cartClearedSuccess')}
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/quotations" className={primaryButtonClass}>
            {t('viewMyQuotations')}
          </Link>
          <Link to="/products" className={secondaryButtonClass}>
            {t('browseProducts')}
          </Link>
        </div>
      </section>
    </div>
  );
}
