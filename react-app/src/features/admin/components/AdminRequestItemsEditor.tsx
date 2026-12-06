/**
 * Editable original item list for a request an Admin authored.
 *
 * Customer-submitted requests stay immutable; the detail page only mounts
 * this editor when the backend reports `can_edit_items`. Every add/edit/remove
 * is audited server-side and the parent reloads the canonical detail payload.
 */
import { useEffect, useState } from 'react';
import { FiList } from 'react-icons/fi';
import {
  Alert,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  smallButtonClass,
} from '../../../components/catalog-ui/CatalogUi';
import { ProductThumb } from '../../../components/catalog-ui/ProductThumb';
import { formatMMK } from '../../../lib/money';
import { listProducts, type Product } from '../api/productsApi';
import { listSuppliers, type Supplier } from '../api/suppliersApi';
import {
  addQuotationRequestItem,
  deleteQuotationRequestItem,
  updateQuotationRequestItem,
  type AdminQuotationItem,
  type AdminQuotationRequest,
} from '../api/quotationAdminApi';
import { parseWhole } from '../lib/quotationVersionForm';

interface Props {
  request: AdminQuotationRequest;
  onChanged: () => void;
  onError: (message: string | null) => void;
}

interface EditState {
  quantity: string;
  product_name: string;
  unit: string;
  sku: string;
  display_price: string;
  supplier_id: string;
}

function editState(item: AdminQuotationItem): EditState {
  return {
    quantity: String(item.quantity),
    product_name: item.product_name_snapshot,
    unit: item.unit ?? '',
    sku: item.sku ?? '',
    display_price: item.display_price !== null ? String(item.display_price) : '',
    supplier_id: item.supplier_id !== null ? String(item.supplier_id) : '',
  };
}

export default function AdminRequestItemsEditor({ request, onChanged, onError }: Props) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<EditState | null>(null);
  const [busy, setBusy] = useState(false);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  const [addOpen, setAddOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Product[] | null>(null);
  const [searching, setSearching] = useState(false);

  const [manual, setManual] = useState({
    product_name: '',
    unit: '',
    sku: '',
    quantity: '1',
    display_price: '',
  });

  useEffect(() => {
    let cancelled = false;

    listSuppliers({ per_page: 100, status: 'ACTIVE' }).then((response) => {
      if (cancelled) return;
      if (response.success && response.data) setSuppliers(response.data.suppliers);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const value = query.trim();

    if (value.length < 2) {
      setResults(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      const response = await listProducts({ search: value.slice(0, 100), per_page: 8 });

      if (cancelled) return;

      setSearching(false);
      setResults(response.success && response.data ? response.data.products : []);
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const beginEdit = (item: AdminQuotationItem) => {
    setEditingId(item.id);
    setForm(editState(item));
    onError(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm(null);
  };

  const saveEdit = async (item: AdminQuotationItem) => {
    if (!form) return;

    const payload =
      item.product_id === null
        ? {
            quantity: Math.max(1, parseWhole(form.quantity)),
            product_name: form.product_name.trim(),
            unit: form.unit.trim() || null,
            sku: form.sku.trim() || null,
            supplier_id: form.supplier_id === '' ? null : Number(form.supplier_id),
            display_price: form.display_price.trim() === '' ? null : parseWhole(form.display_price),
          }
        : {
            quantity: Math.max(1, parseWhole(form.quantity)),
            display_price: form.display_price.trim() === '' ? null : parseWhole(form.display_price),
          };

    setBusy(true);
    const response = await updateQuotationRequestItem(request.id, item.id, payload);
    setBusy(false);

    if (!response.success) {
      onError(response.message ?? 'The item could not be updated.');
      return;
    }

    cancelEdit();
    onChanged();
  };

  const remove = async (item: AdminQuotationItem) => {
    if (!window.confirm(`Remove “${item.product_name_snapshot}” from the request?`)) return;

    setBusy(true);
    const response = await deleteQuotationRequestItem(request.id, item.id);
    setBusy(false);

    if (!response.success) {
      onError(response.message ?? 'The item could not be removed.');
      return;
    }

    onChanged();
  };

  const addCatalog = async (product: Product) => {
    setBusy(true);
    const response = await addQuotationRequestItem(request.id, {
      kind: 'catalog',
      product_id: product.id,
      quantity: 1,
      display_price: product.price
        ? Math.trunc(
            product.price.discount_price !== null &&
              product.price.discount_price > 0 &&
              product.price.discount_price < product.price.retail_price
              ? product.price.discount_price
              : product.price.retail_price,
          )
        : null,
    });
    setBusy(false);

    if (!response.success) {
      onError(response.message ?? 'The product could not be added.');
      return;
    }

    setQuery('');
    setResults(null);
    onChanged();
  };

  const addManualLine = async () => {
    if (manual.product_name.trim() === '') {
      onError('Enter a product name for the manual line.');
      return;
    }

    setBusy(true);
    const response = await addQuotationRequestItem(request.id, {
      kind: 'manual',
      product_id: null,
      product_name: manual.product_name.trim(),
      unit: manual.unit.trim() || null,
      sku: manual.sku.trim() || null,
      quantity: Math.max(1, parseWhole(manual.quantity)),
      display_price: manual.display_price.trim() === '' ? null : parseWhole(manual.display_price),
    });
    setBusy(false);

    if (!response.success) {
      onError(response.message ?? 'The manual item could not be added.');
      return;
    }

    setManual({ product_name: '', unit: '', sku: '', quantity: '1', display_price: '' });
    onChanged();
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-rule bg-plate shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-rule bg-white/60 px-5 py-4">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-accent-soft text-primary ring-1 ring-inset ring-primary/15">
            <FiList aria-hidden="true" className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-ink">Request items</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              This request was compiled by an admin. Add, edit, or remove lines until the
              request is closed.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-paper px-2.5 py-1 text-[11px] font-medium text-muted ring-1 ring-inset ring-rule">
            {request.items.length} {request.items.length === 1 ? 'item' : 'items'}
          </span>
          <button
            type="button"
            onClick={() => setAddOpen((open) => !open)}
            className={secondaryButtonClass}
          >
            {addOpen ? 'Close add form' : '+ Add item'}
          </button>
        </div>
      </div>

      {addOpen ? (
        <div className="space-y-4 border-b border-rule bg-white p-4">
          <div>
            <label htmlFor="add-product-search" className="block text-sm font-medium text-gray-900">
              Add a catalog product
            </label>
            <input
              id="add-product-search"
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className={`${inputClass(false)} mt-1`}
              placeholder="Search by name, SKU, brand or model"
              autoComplete="off"
            />
            {searching ? (
              <p className="mt-2 text-xs text-gray-500">Searching…</p>
            ) : results ? (
              results.length === 0 ? (
                <p className="mt-2 text-xs text-gray-500">No published product matches.</p>
              ) : (
                <ul className="mt-2 divide-y divide-rule rounded-lg border border-rule">
                  {results.map((product) => (
                    <li key={product.id}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void addCatalog(product)}
                        className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-gray-50"
                      >
                        <ProductThumb
                          src={product.photo_url}
                          name={product.name_en || product.name_mm}
                          alt={product.name_en || product.name_mm}
                          initialClassName="text-sm"
                          className="h-8 w-8 rounded border border-rule object-cover"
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
                      </button>
                    </li>
                  ))}
                </ul>
              )
            ) : null}
          </div>

          <div className="rounded-lg border border-rule bg-gray-50 p-3">
            <h3 className="text-sm font-semibold text-ink">Or add a manual line</h3>
            <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="lg:col-span-2">
                <label htmlFor="manual-name" className="block text-sm font-medium text-gray-900">
                  Product name
                </label>
                <input
                  id="manual-name"
                  type="text"
                  value={manual.product_name}
                  onChange={(event) =>
                    setManual((current) => ({ ...current, product_name: event.target.value }))
                  }
                  className={`${inputClass(false)} mt-1`}
                />
              </div>
              <div>
                <label htmlFor="manual-unit" className="block text-sm font-medium text-gray-900">
                  Unit
                </label>
                <input
                  id="manual-unit"
                  type="text"
                  value={manual.unit}
                  onChange={(event) =>
                    setManual((current) => ({ ...current, unit: event.target.value }))
                  }
                  className={`${inputClass(false)} mt-1`}
                />
              </div>
              <div>
                <label htmlFor="manual-qty" className="block text-sm font-medium text-gray-900">
                  Quantity
                </label>
                <input
                  id="manual-qty"
                  type="number"
                  min={1}
                  value={manual.quantity}
                  onChange={(event) =>
                    setManual((current) => ({ ...current, quantity: event.target.value }))
                  }
                  className={`${inputClass(false)} mt-1`}
                />
              </div>
              <div>
                <label htmlFor="manual-price" className="block text-sm font-medium text-gray-900">
                  Unit price
                </label>
                <input
                  id="manual-price"
                  type="number"
                  min={0}
                  value={manual.display_price}
                  onChange={(event) =>
                    setManual((current) => ({ ...current, display_price: event.target.value }))
                  }
                  className={`${inputClass(false)} mt-1`}
                  placeholder="Optional"
                />
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void addManualLine()}
              className={`${primaryButtonClass} mt-3`}
            >
              Add manual line
            </button>
          </div>
        </div>
      ) : null}

      {request.items.length === 0 ? (
        <div className="p-4">
          <Alert tone="warning">This request has no items yet. Add the customer list above.</Alert>
        </div>
      ) : (
        <ul className="divide-y divide-rule">
          {request.items.map((item) => (
            <li key={item.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <ProductThumb
                    src={item.photo_url}
                    name={item.product_name_snapshot}
                    alt={item.product_name_snapshot}
                    initialClassName="text-lg"
                    className="h-11 w-11 flex-none rounded border border-rule object-cover"
                  />
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-ink">
                      {item.product_name_snapshot}
                      {item.is_manual ? (
                        <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                          Manual
                        </span>
                      ) : null}
                    </h3>
                    <p className="mt-1 text-xs text-gray-500">
                      {[item.sku, item.unit, item.supplier?.shop_name]
                        .filter(Boolean)
                        .join(' · ') || 'No item metadata'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-gray-600">
                    Qty {item.quantity}
                    {item.display_price !== null
                      ? ` · ${formatMMK(item.display_price)} MMK`
                      : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => beginEdit(item)}
                    className={smallButtonClass}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void remove(item)}
                    className={`${smallButtonClass} text-red-700`}
                  >
                    Remove
                  </button>
                </div>
              </div>

              {editingId === item.id && form ? (
                <div className="mt-3 rounded-lg border border-rule bg-gray-50 p-3">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {item.product_id === null ? (
                      <>
                        <div className="lg:col-span-2">
                          <label className="block text-sm font-medium text-gray-900">
                            Product name
                          </label>
                          <input
                            type="text"
                            value={form.product_name}
                            onChange={(event) =>
                              setForm((current) =>
                                current ? { ...current, product_name: event.target.value } : current,
                              )
                            }
                            className={`${inputClass(false)} mt-1`}
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-900">Unit</label>
                          <input
                            type="text"
                            value={form.unit}
                            onChange={(event) =>
                              setForm((current) =>
                                current ? { ...current, unit: event.target.value } : current,
                              )
                            }
                            className={`${inputClass(false)} mt-1`}
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-900">SKU</label>
                          <input
                            type="text"
                            value={form.sku}
                            onChange={(event) =>
                              setForm((current) =>
                                current ? { ...current, sku: event.target.value } : current,
                              )
                            }
                            className={`${inputClass(false)} mt-1`}
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-900">
                            Supplier
                          </label>
                          <select
                            value={form.supplier_id}
                            onChange={(event) =>
                              setForm((current) =>
                                current
                                  ? { ...current, supplier_id: event.target.value }
                                  : current,
                              )
                            }
                            className={`${inputClass(false)} mt-1`}
                          >
                            <option value="">No supplier</option>
                            {suppliers.map((supplier) => (
                              <option key={supplier.id} value={supplier.id}>
                                {supplier.shop_name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </>
                    ) : null}

                    <div>
                      <label className="block text-sm font-medium text-gray-900">Quantity</label>
                      <input
                        type="number"
                        min={1}
                        value={form.quantity}
                        onChange={(event) =>
                          setForm((current) =>
                            current ? { ...current, quantity: event.target.value } : current,
                          )
                        }
                        className={`${inputClass(false)} mt-1`}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-900">
                        Indicative price
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={form.display_price}
                        onChange={(event) =>
                          setForm((current) =>
                            current ? { ...current, display_price: event.target.value } : current,
                          )
                        }
                        className={`${inputClass(false)} mt-1`}
                        placeholder="Optional"
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void saveEdit(item)}
                      className={primaryButtonClass}
                    >
                      {busy ? 'Saving…' : 'Save item'}
                    </button>
                    <button type="button" onClick={cancelEdit} className={secondaryButtonClass}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
