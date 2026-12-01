/**
 * Supplier routing for manual lines on a customer-submitted request.
 *
 * The customer's item snapshot stays immutable; the Admin only chooses who to
 * contact, which lets the normal supplier communication groups work.
 */
import { useEffect, useState } from 'react';
import {
  inputClass,
  panelClass,
} from '../../../components/catalog-ui/CatalogUi';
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
    <section className={`${panelClass} p-5`}>
      <h2 className="text-base font-semibold text-ink">Manual items</h2>
      <p className="mt-1 text-sm text-gray-600">
        These lines are described in the customer&apos;s own words. Choose the supplier you will
        contact; the customer&apos;s item, quantity and price are not changed.
      </p>

      <ul className="mt-4 divide-y divide-rule">
        {manualItems.map((item) => (
          <li
            key={item.id}
            className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">{item.product_name_snapshot}</p>
              <p className="mt-0.5 text-xs text-gray-500">
                {[
                  `Qty ${item.quantity}`,
                  item.unit,
                  item.sku,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>

            <div className="w-full sm:w-64">
              <label
                htmlFor={`manual-supplier-${item.id}`}
                className="block text-xs font-medium text-gray-600"
              >
                Supplier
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
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
