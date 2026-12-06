/**
 * Admin-created quotation request (create on behalf).
 *
 * Staff receive a product list from a registered customer outside the cart
 * (Viber, phone, paper) and compile it here. Lines can come from the catalog,
 * a pasted/CSV list, or as free-text manual items. The server snapshots every
 * line and owns the quotation number.
 */
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Alert,
  PageHeader,
  describeRequestError,
  inputClass,
  panelClass,
  primaryButtonClass,
  secondaryButtonClass,
  smallButtonClass,
  textareaClass,
  type LoadErrorState,
} from '../../../components/catalog-ui/CatalogUi';
import { ProductThumb } from '../../../components/catalog-ui/ProductThumb';
import { formatMMK } from '../../../lib/money';
import { useToast } from '../../../components/ui/Toast';
import { listProducts, type Product } from '../api/productsApi';
import {
  getCustomer,
  listCustomers,
  type AdminCustomerProfile,
  type DirectoryCustomer,
} from '../api/customersApi';
import {
  createAdminQuotationRequest,
  type AdminQuotationRequestInput,
  type AdminQuotationRequestItemInput,
} from '../api/quotationAdminApi';
import { parseImportText, readFileAsText, type ImportRow } from '../lib/quotationRequestImport';
import { parseWhole } from '../lib/quotationVersionForm';

type LineKind = 'catalog' | 'manual';

interface DraftLine {
  key: string;
  kind: LineKind;
  product_id: number | null;
  product_name: string;
  unit: string;
  sku: string;
  supplier_name: string | null;
  photo_url: string | null;
  display_price: string;
  quantity: string;
}

interface ContactForm {
  name: string;
  phone: string;
  company_name: string;
  email: string;
  city: string;
  township: string;
  delivery_address: string;
  landmark: string;
  required_delivery_date: string;
  customer_note: string;
}

interface ImportState extends ImportRow {
  key: string;
  selected: number | 'manual';
  options: Product[];
  searching: boolean;
}

function emptyContact(customer?: AdminCustomerProfile): ContactForm {
  return {
    name: customer?.name ?? '',
    phone: customer?.phone ?? '',
    company_name: customer?.company_name ?? '',
    email: customer?.email ?? '',
    city: '',
    township: '',
    delivery_address: '',
    landmark: '',
    required_delivery_date: '',
    customer_note: '',
  };
}

/** Prefill delivery fields from the default (or first) saved address. */
function contactForCustomer(customer: AdminCustomerProfile): ContactForm {
  const contact = emptyContact(customer);
  const address =
    customer.addresses.find((entry) => entry.is_default) ?? customer.addresses[0];

  if (!address) return contact;

  return {
    ...contact,
    name: address.contact_name || contact.name,
    phone: address.phone || contact.phone,
    city: address.city,
    township: address.township,
    landmark: address.landmark ?? '',
    delivery_address: address.full_address,
  };
}

function productPrice(product: Product): string {
  const price = product.price;
  if (!price) return '';

  const retail = price.retail_price;
  const discount = price.discount_price;

  return String(
    discount !== null && discount > 0 && discount < retail ? discount : retail,
  );
}

function catalogLine(product: Product): DraftLine {
  return {
    key: `catalog-${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'catalog',
    product_id: product.id,
    product_name: product.name_en ?? product.name_mm,
    unit: product.unit,
    sku: product.sku ?? '',
    supplier_name: product.supplier?.shop_name ?? null,
    photo_url: product.photo_url,
    display_price: productPrice(product),
    quantity: '1',
  };
}

function manualLine(name = '', unit = '', price = ''): DraftLine {
  return {
    key: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'manual',
    product_id: null,
    product_name: name,
    unit,
    sku: '',
    supplier_name: null,
    photo_url: null,
    display_price: price,
    quantity: '1',
  };
}

function exactMatch(products: Product[], row: ImportRow): Product | null {
  const wanted = row.name.trim().toLowerCase();

  return (
    products.find((product) => product.sku !== null && product.sku.trim().toLowerCase() === wanted) ??
    products.find((product) => (product.name_en ?? '').trim().toLowerCase() === wanted) ??
    products.find((product) => product.name_mm.trim().toLowerCase() === wanted) ??
    null
  );
}

export default function AdminQuotationRequestCreatePage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [customerQuery, setCustomerQuery] = useState('');
  const [customerResults, setCustomerResults] = useState<DirectoryCustomer[] | null>(null);
  const [customerBusy, setCustomerBusy] = useState(false);
  const [customer, setCustomer] = useState<AdminCustomerProfile | null>(null);
  const [contact, setContact] = useState<ContactForm>(emptyContact());

  const [lineQuery, setLineQuery] = useState('');
  const [lineResults, setLineResults] = useState<Product[] | null>(null);
  const [lineBusy, setLineBusy] = useState(false);
  const [lines, setLines] = useState<DraftLine[]>([manualLine()]);

  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importRows, setImportRows] = useState<ImportState[] | null>(null);
  const [importBusy, setImportBusy] = useState(false);

  const [saving, setSaving] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [loadError, setLoadError] = useState<LoadErrorState | null>(null);

  // Customer search (debounced).
  useEffect(() => {
    const query = customerQuery.trim();

    if (query.length < 2) {
      setCustomerResults(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setCustomerBusy(true);
      const response = await listCustomers({
        search: query.slice(0, 100),
        per_page: 8,
        status: 'active',
      });

      if (cancelled) return;

      setCustomerBusy(false);
      setCustomerResults(response.success && response.data ? response.data.customers : []);
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [customerQuery]);

  // Catalog product search for adding a line (debounced).
  useEffect(() => {
    const query = lineQuery.trim();

    if (query.length < 2) {
      setLineResults(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLineBusy(true);
      const response = await listProducts({ search: query.slice(0, 100), per_page: 8 });

      if (cancelled) return;

      setLineBusy(false);
      setLineResults(response.success && response.data ? response.data.products : []);
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [lineQuery]);

  const selectCustomer = async (option: DirectoryCustomer) => {
    setCustomerResults(null);
    setCustomerQuery(`${option.name} · ${option.phone}`);
    setLoadError(null);

    const response = await getCustomer(option.id);

    if (!response.success || !response.data) {
      setLoadError({
        message: describeRequestError(response, 'The customer profile could not be loaded.'),
        needsLogin: response.status === 401,
      });
      return;
    }

    setCustomer(response.data.customer);
    setContact(contactForCustomer(response.data.customer));
  };

  const applyAddress = (addressId: string) => {
    const address = customer?.addresses.find((entry) => String(entry.id) === addressId);

    if (!address) return;

    setContact((current) => ({
      ...current,
      name: address.contact_name || current.name,
      phone: address.phone || current.phone,
      city: address.city,
      township: address.township,
      landmark: address.landmark ?? '',
      delivery_address: address.full_address,
    }));
  };

  const addProduct = (product: Product) => {
    setLines((current) => {
      const existing = current.find((line) => line.product_id === product.id);

      if (existing) {
        return current.map((line) =>
          line.key === existing.key
            ? { ...line, quantity: String(parseWhole(line.quantity) + 1) }
            : line,
        );
      }

      return [...current, catalogLine(product)];
    });
    setLineQuery('');
    setLineResults(null);
  };

  const updateLine = (key: string, patch: Partial<DraftLine>) => {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  };

  const removeLine = (key: string) => {
    setLines((current) => current.filter((line) => line.key !== key));
  };

  const previewImport = async () => {
    const parsed = parseImportText(importText);

    if (parsed.length === 0) {
      setGeneralError('Paste at least one line — for example "Cement, 50, 12000".');
      return;
    }

    setGeneralError(null);
    setImportBusy(true);

    const resolved = await Promise.all(
      parsed.map(async (row): Promise<ImportState> => {
        const response = await listProducts({ search: row.name.slice(0, 100), per_page: 10 });
        const options = response.success && response.data ? response.data.products : [];
        const match = exactMatch(options, row);

        return {
          ...row,
          key: `import-${row.raw}-${Math.random().toString(36).slice(2, 6)}`,
          selected: match ? match.id : 'manual',
          options,
          searching: false,
        };
      }),
    );

    setImportBusy(false);
    setImportRows(resolved);
  };

  const updateImportRow = (key: string, patch: Partial<ImportState>) => {
    setImportRows((current) =>
      current ? current.map((row) => (row.key === key ? { ...row, ...patch } : row)) : current,
    );
  };

  const applyImport = () => {
    if (!importRows) return;

    setLines((current) => {
      const next = [...current];

      for (const row of importRows) {
        if (row.selected === 'manual') {
          next.push({
            ...manualLine(row.name, '', row.unitPrice !== null ? String(row.unitPrice) : ''),
            quantity: String(row.quantity),
          });
          continue;
        }

        const product = row.options.find((entry) => entry.id === row.selected);

        if (!product) continue;

        const existing = next.find((line) => line.product_id === product.id);

        if (existing) {
          existing.quantity = String(parseWhole(existing.quantity) + row.quantity);
          continue;
        }

        next.push({ ...catalogLine(product), quantity: String(row.quantity) });
      }

      return next.filter(
        (line) => line.kind === 'catalog' || line.product_name.trim() !== '',
      );
    });

    setImportRows(null);
    setImportText('');
    setImportOpen(false);
  };

  const importManual = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    if (!file) return;

    void readFileAsText(file).then((text) => {
      setImportText(text);
      setImportRows(null);
    });

    event.target.value = '';
  };

  const fieldError = (key: string): string | null => fieldErrors[key]?.[0] ?? null;

  const itemPayload = (): AdminQuotationRequestItemInput[] =>
    lines.map((line) => {
      const quantity = Math.max(1, parseWhole(line.quantity));
      const displayPrice = line.display_price.trim() === '' ? null : parseWhole(line.display_price);

      if (line.kind === 'catalog' && line.product_id !== null) {
        return {
          kind: 'catalog',
          product_id: line.product_id,
          quantity,
          display_price: displayPrice,
        };
      }

      return {
        kind: 'manual',
        product_id: null,
        product_name: line.product_name.trim(),
        quantity,
        unit: line.unit.trim() || null,
        sku: line.sku.trim() || null,
        display_price: displayPrice,
      };
    });

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setGeneralError(null);
    setFieldErrors({});

    if (!customer) {
      setGeneralError('Select the registered customer first.');
      return;
    }

    const items = itemPayload();

    if (items.length === 0) {
      setGeneralError('Add at least one item to the request.');
      return;
    }

    if (items.some((item) => item.kind === 'manual' && !item.product_name)) {
      setGeneralError('Every manual line needs a product name.');
      return;
    }

    const payload: AdminQuotationRequestInput = {
      customer_id: customer.id,
      name: contact.name.trim(),
      phone: contact.phone.trim(),
      company_name: contact.company_name.trim() || null,
      email: contact.email.trim() || null,
      city: contact.city.trim(),
      township: contact.township.trim() || null,
      delivery_address: contact.delivery_address.trim(),
      landmark: contact.landmark.trim() || null,
      required_delivery_date: contact.required_delivery_date || null,
      customer_note: contact.customer_note.trim() || null,
      items,
    };

    setSaving(true);
    const response = await createAdminQuotationRequest(payload);
    setSaving(false);

    if (!response.success || !response.data) {
      setFieldErrors(response.errors ?? {});
      setGeneralError(
        response.errors ? null : response.message ?? 'The quotation request could not be created.',
      );
      return;
    }

    showToast({
      tone: 'success',
      title: 'Quotation request created.',
      description: `${response.data.quotation_request.quotation_number} for ${response.data.quotation_request.customer_name}.`,
    });

    navigate(`/admin/quotation-requests/${response.data.quotation_request.id}`, {
      state: { notice: 'Quotation request created from the customer list.' },
    });
  };

  const totalPreview = useMemo(
    () =>
      lines.reduce((sum, line) => {
        const price = parseWhole(line.display_price);
        return sum + price * Math.max(1, parseWhole(line.quantity));
      }, 0),
    [lines],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="New quotation request"
        description="Compile a request for a registered customer from a list they supplied outside the cart."
        action={
          <Link to="/admin/quotation-requests" className={secondaryButtonClass}>
            Back to queue
          </Link>
        }
      />

      {generalError ? <Alert tone="error">{generalError}</Alert> : null}
      {loadError ? (
        <Alert tone="error">
          <p>{loadError.message}</p>
        </Alert>
      ) : null}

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
        <section className={`${panelClass} p-5`}>
          <h2 className="text-base font-semibold text-ink">1. Customer</h2>
          <p className="mt-1 text-sm text-gray-600">
            Only an active registered customer can be selected.
          </p>

          <div className="mt-4">
            <label htmlFor="customer-search" className="block text-sm font-medium text-gray-900">
              Search customer
            </label>
            <input
              id="customer-search"
              type="text"
              value={customerQuery}
              onChange={(event) => {
                setCustomerQuery(event.target.value);
                if (customer) setCustomer(null);
              }}
              className={`${inputClass(false)} mt-1`}
              placeholder="Name, phone, email or company"
              autoComplete="off"
            />

            {customerBusy ? (
              <p className="mt-2 text-xs text-gray-500">Searching…</p>
            ) : customerResults ? (
              customerResults.length === 0 ? (
                <p className="mt-2 text-xs text-gray-500">No active customer matches that search.</p>
              ) : (
                <ul className="mt-2 divide-y divide-rule rounded-lg border border-rule bg-white">
                  {customerResults.map((option) => (
                    <li key={option.id}>
                      <button
                        type="button"
                        onClick={() => void selectCustomer(option)}
                        className="w-full px-3 py-2 text-left text-sm hover:bg-gray-50"
                      >
                        <span className="font-medium text-ink">{option.name}</span>
                        <span className="ml-2 text-gray-500">{option.phone}</span>
                        {option.company_name ? (
                          <span className="ml-2 text-xs text-gray-400">{option.company_name}</span>
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )
            ) : null}
          </div>

          {customer ? (
            <>
              <div className="mt-4 rounded-lg border border-accent-soft bg-accent-soft/40 px-3 py-2 text-sm">
                <span className="font-medium text-ink">{customer.name}</span>
                <span className="ml-2 text-gray-600">{customer.phone}</span>
                {customer.email ? <span className="ml-2 text-gray-500">{customer.email}</span> : null}
              </div>

              {customer.addresses.length > 0 ? (
                <div className="mt-4">
                  <label htmlFor="saved-address" className="block text-sm font-medium text-gray-900">
                    Use a saved address
                  </label>
                  <select
                    id="saved-address"
                    defaultValue=""
                    onChange={(event) => applyAddress(event.target.value)}
                    className={`${inputClass(false)} mt-1`}
                  >
                    <option value="">Choose one to prefill the delivery fields…</option>
                    {customer.addresses.map((address) => (
                      <option key={address.id} value={address.id}>
                        {address.is_default ? 'Default · ' : ''}
                        {address.full_address}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="contact-name" className="block text-sm font-medium text-gray-900">
                    Contact name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    value={contact.name}
                    onChange={(event) =>
                      setContact((current) => ({ ...current, name: event.target.value }))
                    }
                    className={`${inputClass(Boolean(fieldError('name')))} mt-1`}
                  />
                </div>
                <div>
                  <label htmlFor="contact-phone" className="block text-sm font-medium text-gray-900">
                    Phone
                  </label>
                  <input
                    id="contact-phone"
                    type="text"
                    value={contact.phone}
                    onChange={(event) =>
                      setContact((current) => ({ ...current, phone: event.target.value }))
                    }
                    className={`${inputClass(Boolean(fieldError('phone')))} mt-1`}
                  />
                </div>
                <div>
                  <label htmlFor="contact-company" className="block text-sm font-medium text-gray-900">
                    Company <span className="font-normal text-gray-500">(optional)</span>
                  </label>
                  <input
                    id="contact-company"
                    type="text"
                    value={contact.company_name}
                    onChange={(event) =>
                      setContact((current) => ({ ...current, company_name: event.target.value }))
                    }
                    className={`${inputClass(false)} mt-1`}
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className="block text-sm font-medium text-gray-900">
                    Email <span className="font-normal text-gray-500">(optional)</span>
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    value={contact.email}
                    onChange={(event) =>
                      setContact((current) => ({ ...current, email: event.target.value }))
                    }
                    className={`${inputClass(Boolean(fieldError('email')))} mt-1`}
                  />
                </div>
                <div>
                  <label htmlFor="contact-city" className="block text-sm font-medium text-gray-900">
                    City
                  </label>
                  <input
                    id="contact-city"
                    type="text"
                    value={contact.city}
                    onChange={(event) =>
                      setContact((current) => ({ ...current, city: event.target.value }))
                    }
                    className={`${inputClass(Boolean(fieldError('city')))} mt-1`}
                  />
                </div>
                <div>
                  <label htmlFor="contact-township" className="block text-sm font-medium text-gray-900">
                    Township <span className="font-normal text-gray-500">(optional)</span>
                  </label>
                  <input
                    id="contact-township"
                    type="text"
                    value={contact.township}
                    onChange={(event) =>
                      setContact((current) => ({ ...current, township: event.target.value }))
                    }
                    className={`${inputClass(false)} mt-1`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="contact-address"
                    className="block text-sm font-medium text-gray-900"
                  >
                    Delivery address
                  </label>
                  <textarea
                    id="contact-address"
                    rows={2}
                    value={contact.delivery_address}
                    onChange={(event) =>
                      setContact((current) => ({ ...current, delivery_address: event.target.value }))
                    }
                    className={`${textareaClass} mt-1`}
                  />
                </div>
                <div>
                  <label htmlFor="contact-landmark" className="block text-sm font-medium text-gray-900">
                    Landmark <span className="font-normal text-gray-500">(optional)</span>
                  </label>
                  <input
                    id="contact-landmark"
                    type="text"
                    value={contact.landmark}
                    onChange={(event) =>
                      setContact((current) => ({ ...current, landmark: event.target.value }))
                    }
                    className={`${inputClass(false)} mt-1`}
                  />
                </div>
                <div>
                  <label htmlFor="contact-date" className="block text-sm font-medium text-gray-900">
                    Required delivery date <span className="font-normal text-gray-500">(optional)</span>
                  </label>
                  <input
                    id="contact-date"
                    type="date"
                    value={contact.required_delivery_date}
                    onChange={(event) =>
                      setContact((current) => ({
                        ...current,
                        required_delivery_date: event.target.value,
                      }))
                    }
                    className={`${inputClass(false)} mt-1`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="contact-note" className="block text-sm font-medium text-gray-900">
                    Customer note <span className="font-normal text-gray-500">(optional)</span>
                  </label>
                  <textarea
                    id="contact-note"
                    rows={2}
                    value={contact.customer_note}
                    onChange={(event) =>
                      setContact((current) => ({ ...current, customer_note: event.target.value }))
                    }
                    className={`${textareaClass} mt-1`}
                    placeholder="Anything the customer said about the list."
                  />
                </div>
              </div>
            </>
          ) : null}
        </section>

        <section className={`${panelClass} p-5`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-ink">2. Item list</h2>
              <p className="mt-1 text-sm text-gray-600">
                Add catalog products, import a pasted/CSV list, or type manual items.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setImportOpen((open) => !open)}
                className={secondaryButtonClass}
              >
                {importOpen ? 'Close import' : 'Paste / CSV import'}
              </button>
              <button
                type="button"
                onClick={() => setLines((current) => [...current, manualLine()])}
                className={secondaryButtonClass}
              >
                + Manual item
              </button>
            </div>
          </div>

          <div className="mt-4">
            <label htmlFor="product-search" className="block text-sm font-medium text-gray-900">
              Add a catalog product
            </label>
            <input
              id="product-search"
              type="text"
              value={lineQuery}
              onChange={(event) => setLineQuery(event.target.value)}
              className={`${inputClass(false)} mt-1`}
              placeholder="Search by name, SKU, brand or model"
              autoComplete="off"
            />
            {lineBusy ? (
              <p className="mt-2 text-xs text-gray-500">Searching…</p>
            ) : lineResults ? (
              lineResults.length === 0 ? (
                <p className="mt-2 text-xs text-gray-500">
                  No published product matches. Add it as a manual item instead.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-rule rounded-lg border border-rule bg-white">
                  {lineResults.map((product) => (
                    <li key={product.id}>
                      <button
                        type="button"
                        onClick={() => addProduct(product)}
                        className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-gray-50"
                      >
                        <ProductThumb
                          src={product.photo_url}
                          name={product.name_en || product.name_mm}
                          alt={product.name_en || product.name_mm}
                          initialClassName="text-sm"
                          className="h-9 w-9 rounded border border-rule object-cover"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium text-ink">
                            {product.name_en ?? product.name_mm}
                          </span>
                          <span className="block text-xs text-gray-500">
                            {[product.sku, product.unit, product.supplier?.shop_name]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </span>
                        <span className="text-xs text-gray-600">
                          {formatMMK(Number(productPrice(product)) || 0)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )
            ) : null}
          </div>

          {importOpen ? (
            <div className="mt-4 rounded-lg border border-rule bg-white p-3">
              <label htmlFor="import-text" className="block text-sm font-medium text-gray-900">
                Paste the customer list
              </label>
              <p className="mt-1 text-xs text-gray-500">
                One item per line: <code>name, quantity, optional unit price</code>. CSV export
                from Excel works too.
              </p>
              <textarea
                id="import-text"
                rows={5}
                value={importText}
                onChange={(event) => {
                  setImportText(event.target.value);
                  setImportRows(null);
                }}
                className={`${textareaClass} mt-2`}
                placeholder={'Cement, 50, 12000\nSteel bar 12mm, 20'}
              />
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void previewImport()}
                  disabled={importBusy || importText.trim() === ''}
                  className={secondaryButtonClass}
                >
                  {importBusy ? 'Matching…' : 'Preview match'}
                </button>
                <label className={`${secondaryButtonClass} cursor-pointer`}>
                  Upload CSV
                  <input type="file" accept=".csv,text/csv,text/plain" onChange={importManual} className="sr-only" />
                </label>
              </div>

              {importRows ? (
                <div className="mt-3 overflow-x-auto">
                  <table className="admin-table min-w-full text-sm">
                    <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                      <tr>
                        <th className="px-3 py-2">From the list</th>
                        <th className="px-3 py-2">Qty</th>
                        <th className="px-3 py-2">Match</th>
                        <th className="px-3 py-2">Price</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {importRows.map((row) => (
                        <tr key={row.key}>
                          <td className="px-3 py-2">{row.name}</td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min={1}
                              value={row.quantity}
                              onChange={(event) =>
                                updateImportRow(row.key, {
                                  quantity: Math.max(1, Number(event.target.value) || 1),
                                })
                              }
                              className={`${inputClass(false)} w-20`}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={row.selected}
                              onChange={(event) =>
                                updateImportRow(row.key, {
                                  selected:
                                    event.target.value === 'manual'
                                      ? 'manual'
                                      : Number(event.target.value),
                                })
                              }
                              className={`${inputClass(false)} max-w-64`}
                            >
                              <option value="manual">Manual line — keep “{row.name}”</option>
                              {row.options.map((product) => (
                                <option key={product.id} value={product.id}>
                                  {product.sku ? `${product.sku} — ` : ''}
                                  {product.name_en ?? product.name_mm}
                                </option>
                              ))}
                            </select>
                            {row.selected === 'manual' ? (
                              <p className="mt-1 text-xs text-amber-700">
                                No catalog match — this will be saved as a manual item.
                              </p>
                            ) : null}
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min={0}
                              value={row.unitPrice ?? ''}
                              onChange={(event) =>
                                updateImportRow(row.key, {
                                  unitPrice:
                                    event.target.value === ''
                                      ? null
                                      : Math.max(0, Number(event.target.value) || 0),
                                })
                              }
                              className={`${inputClass(false)} w-28`}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={applyImport} className={primaryButtonClass}>
                      Add {importRows.length} {importRows.length === 1 ? 'line' : 'lines'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportRows(null)}
                      className={secondaryButtonClass}
                    >
                      Cancel import
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="mt-5 space-y-3">
            {lines.length === 0 ? (
              <Alert tone="warning">Add at least one item to the request.</Alert>
            ) : (
              lines.map((line, index) => (
                <div key={line.key} className="rounded-lg border border-rule bg-white p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-3">
                      <ProductThumb
                        src={line.photo_url}
                        name={line.product_name}
                        alt={line.product_name || 'Item'}
                        initialClassName="text-lg"
                        className="h-11 w-11 flex-none rounded border border-rule object-cover"
                      />
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-ink">
                          {line.product_name || 'Manual item'}
                          <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                            {line.kind === 'catalog' ? 'Catalog' : 'Manual'}
                          </span>
                        </h3>
                        <p className="mt-1 text-xs text-gray-500">
                          {[line.sku, line.unit, line.supplier_name].filter(Boolean).join(' · ') ||
                            'No item metadata'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeLine(line.key)}
                      className={`${smallButtonClass} text-red-700`}
                    >
                      Remove
                    </button>
                  </div>

                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {line.kind === 'manual' ? (
                      <div className="lg:col-span-2">
                        <label className="block text-sm font-medium text-gray-900">
                          Product name
                        </label>
                        <input
                          type="text"
                          value={line.product_name}
                          onChange={(event) =>
                            updateLine(line.key, { product_name: event.target.value })
                          }
                          className={`${inputClass(Boolean(fieldError(`items.${index}.product_name`)))} mt-1`}
                          placeholder="Item name from the customer list"
                        />
                      </div>
                    ) : null}

                    <div>
                      <label className="block text-sm font-medium text-gray-900">Quantity</label>
                      <input
                        type="number"
                        min={1}
                        value={line.quantity}
                        onChange={(event) => updateLine(line.key, { quantity: event.target.value })}
                        className={`${inputClass(Boolean(fieldError(`items.${index}.quantity`)))} mt-1`}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-900">
                        Indicative unit price (MMK)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={line.display_price}
                        onChange={(event) =>
                          updateLine(line.key, { display_price: event.target.value })
                        }
                        className={`${inputClass(false)} mt-1`}
                        placeholder="Optional"
                      />
                    </div>

                    {line.kind === 'manual' ? (
                      <>
                        <div>
                          <label className="block text-sm font-medium text-gray-900">Unit</label>
                          <input
                            type="text"
                            value={line.unit}
                            onChange={(event) => updateLine(line.key, { unit: event.target.value })}
                            className={`${inputClass(false)} mt-1`}
                            placeholder="e.g. bag, pcs"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-900">
                            Reference / SKU
                          </label>
                          <input
                            type="text"
                            value={line.sku}
                            onChange={(event) => updateLine(line.key, { sku: event.target.value })}
                            className={`${inputClass(false)} mt-1`}
                          />
                        </div>
                      </>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>

          <p className="mt-4 text-sm text-gray-600">
            Indicative total (before confirmed pricing):{' '}
            <span className="font-semibold text-ink">{formatMMK(totalPreview)} MMK</span>
          </p>
        </section>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Link to="/admin/quotation-requests" className={secondaryButtonClass}>
            Cancel
          </Link>
          <button type="submit" disabled={saving || !customer} className={primaryButtonClass}>
            {saving ? 'Creating…' : 'Create request'}
          </button>
        </div>
      </form>
    </div>
  );
}
