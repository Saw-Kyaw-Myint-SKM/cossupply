/**
 * Supplier routing for manual lines on a customer-submitted request.
 *
 * The customer's item snapshot stays immutable; the Admin only chooses who to
 * contact, which lets the normal supplier communication groups work.
 */
import { useEffect, useState } from 'react';
import { FiEdit3 } from 'react-icons/fi';
import { inputClass } from '../../../components/catalog-ui/CatalogUi';
import { listSuppliers, type Supplier } from '../api/suppliersApi';
import {
  updateQuotationRequestItemSupplier,
  type AdminQuotationItem,
  type AdminQuotationRequest,
} from '../api/quotationAdminApi';

interface Props {
  request: AdminQuotationRequest;
  onChanged: () => void;
  onError: (message: string | null) => void;
}

export default function AdminManualItemSupplierList({ request, onChanged, onError }: Props) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [busyId, setBusyId] = useState<number | null>(null);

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

  const manualItems = request.items.filter((item) => item.is_manual);

  if (manualItems.length === 0) return null;

  const assign = async (item: AdminQuotationItem, supplierId: string) => {
    setBusyId(item.id);
    onError(null);

    const response = await updateQuotationRequestItemSupplier(
      request.id,
      item.id,
      supplierId === '' ? null : Number(supplierId),
    );

    setBusyId(null);

    if (!response.success) {
      onError(response.message ?? 'The supplier could not be updated.');
      return;
    }

    onChanged();
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-rule bg-plate shadow-sm">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-rule bg-white/60 px-5 py-4">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-accent-soft text-primary ring-1 ring-inset ring-primary/15">
            <FiEdit3 aria-hidden="true" className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-ink">Manual items</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              These lines are in the customer&apos;s own words. Choose the supplier you will
              contact; the item, quantity and price stay untouched.
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-paper px-2.5 py-1 text-[11px] font-medium text-muted ring-1 ring-inset ring-rule">
          {manualItems.length} {manualItems.length === 1 ? 'item' : 'items'}
        </span>
      </header>

      <ul className="divide-y divide-rule">
        {manualItems.map((item) => (
          <li
            key={item.id}
            className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_15rem] sm:items-center sm:gap-6"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium leading-relaxed text-ink">
                {item.product_name_snapshot}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                {[
                  `Qty ${item.quantity}`,
                  item.unit,
                  item.sku ? `Ref ${item.sku}` : null,
                  'Free-text item',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>

            <div>
              <label
                htmlFor={`manual-supplier-${item.id}`}
                className="block text-[11px] font-medium text-muted"
              >
                Supplier to contact
              </label>
              <select
                id={`manual-supplier-${item.id}`}
                value={item.supplier_id ?? ''}
                disabled={busyId === item.id}
                onChange={(event) => void assign(item, event.target.value)}
                className={`${inputClass(false)} mt-1`}
              >
                <option value="">No supplier yet</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.shop_name}
                  </option>
                ))}
              </select>
              {item.supplier_id === null ? (
                <p className="mt-1 text-[11px] leading-relaxed text-amber-700">
                  Pick a supplier so this item joins a contact group.
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
