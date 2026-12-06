import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { FiSearch } from 'react-icons/fi';
import { useI18n } from '../../../lib/i18n-context';
import { listSuppliers, type Supplier, type SupplierStatus } from '../api/suppliersApi';
import type { PaginationMeta } from '../api/catalogApiUtils';
import {
  Alert,
  LoadingPanel,
  PageHeader,
  Pagination,
  StatusBadge,
  describeLoadError,
  filterSelectClass,
  inputClass,
  linkClass,
  primaryButtonClass,
  secondaryButtonClass,
  type LoadErrorState,
} from '../../../components/catalog-ui/CatalogUi';
import { TableActions } from '../../../components/ui/TableActions';
import { MobileRecordCard, MobileRecordList } from '../../../components/admin-ui/MobileRecordList';
import {
  AdminFilterBackdrop,
  AdminFilterButton,
  AdminFilterSheetFooter,
  AdminFilterSheetHandle,
  adminFilterSheetClass,
  useAdminFilterSheet,
} from '../../../components/admin-ui/AdminFilterDialog';

const PER_PAGE = 15;

type StatusFilter = '' | SupplierStatus;
type SortOption = 'shop_name:asc' | 'created_at:desc' | 'created_at:asc';

const SORT_PARAMS: Record<
  SortOption,
  { sort_by: 'shop_name' | 'created_at'; sort_direction: 'asc' | 'desc' }
> = {
  'shop_name:asc': { sort_by: 'shop_name', sort_direction: 'asc' },
  'created_at:desc': { sort_by: 'created_at', sort_direction: 'desc' },
  'created_at:asc': { sort_by: 'created_at', sort_direction: 'asc' },
};

/**
 * Admin supplier list: search, status filter, pagination, and edit links.
 *
 * Suppliers are never deleted (the API has no delete endpoint); they are
 * deactivated by changing `status` Inactive/Suspended on the edit page.
 */
export default function SupplierListPage() {
  const { t } = useI18n();
  const [suppliers, setSuppliers] = useState<Supplier[] | null>(null);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadErrorState | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('');
  const [sort, setSort] = useState<SortOption>('shop_name:asc');
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useAdminFilterSheet(filtersOpen, () => setFiltersOpen(false));

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setIsLoading(true);
      setLoadError(null);

      const response = await listSuppliers({
        page,
        per_page: PER_PAGE,
        search: search || undefined,
        status: status || undefined,
        ...SORT_PARAMS[sort],
      });

      if (cancelled) return;

      if (response.success && response.data) {
        setSuppliers(response.data.suppliers);
        setMeta(response.data.meta);
      } else {
        setLoadError(describeLoadError(response, t('suppliers'), t));
      }

      setIsLoading(false);
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [page, search, status, sort, reloadToken]);

  const hasFilters = search !== '' || status !== '';

  const clearFilters = () => {
    setSearchInput('');
    setSearch('');
    setStatus('');
    setSort('shop_name:asc');
    setPage(1);
  };

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const handleStatusChange = (value: string) => {
    setStatus(value as StatusFilter);
    setPage(1);
  };

  const handleSortChange = (value: string) => {
    setSort(value as SortOption);
    setPage(1);
  };

  const header = (
    <PageHeader
      title={t('suppliers')}
      description={t('supplierDescription')}
      action={
        <Link to="/admin/suppliers/new" className={primaryButtonClass}>
          {t('newSupplier')}
        </Link>
      }
    />
  );

  if (loadError && (loadError.needsLogin || suppliers === null)) {
    return (
      <div className="space-y-6">
        {header}
        <div className="rounded-lg border border-red-200 bg-red-50 p-6" role="alert">
          <h2 className="text-lg font-semibold text-red-800">{t('suppliersUnavailable')}</h2>
          <p className="mt-1 text-sm text-red-700">{loadError.message}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setReloadToken((token) => token + 1)}
              className={primaryButtonClass}
            >
              Try again
            </button>
            {loadError.needsLogin ? (
              <Link to="/admin/login" className={linkClass}>
                {t('goToAdminLogin')}
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  if (isLoading && suppliers === null) {
    return (
      <div className="space-y-6">
        {header}
        <LoadingPanel label={t('loadingSuppliers')} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}

      <div className="flex flex-wrap items-center gap-2 lg:hidden">
        <form
          onSubmit={handleSearchSubmit}
          className="flex min-w-0 flex-1 items-center gap-2"
          role="search"
          aria-label={t('search')}
        >
          <input
            id="supplier-search-mobile"
            type="search"
            aria-label={t('search')}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder={t('supplierSearchPlaceholder')}
            className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-sm text-ink shadow-sm placeholder:text-subtle focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
          <button
            type="submit"
            aria-label={t('search')}
            className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-primary text-white shadow-sm hover:bg-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <FiSearch aria-hidden="true" className="h-4 w-4" />
          </button>
        </form>
        <AdminFilterButton
          activeCount={[search, status].filter(Boolean).length}
          onClick={() => setFiltersOpen(true)}
        />
      </div>

      <AdminFilterBackdrop open={filtersOpen} onClose={() => setFiltersOpen(false)} />

      <section className={adminFilterSheetClass(filtersOpen, 'rounded-lg bg-white p-4 shadow sm:p-6')}>
        <AdminFilterSheetHandle />
        <form
          onSubmit={handleSearchSubmit}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          role="search"
          aria-label={t('filterSuppliers')}
        >
          <div className="lg:col-span-2">
            <label htmlFor="supplier-search" className="block text-sm font-medium text-gray-700">
              {t('search')}
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="supplier-search"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder={t('supplierSearchPlaceholder')}
                className={`${inputClass(false)} min-w-0 flex-1`}
              />
              <button type="submit" className={secondaryButtonClass}>
                {t('search')}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="supplier-status-filter"
              className="block text-sm font-medium text-gray-700"
            >
              {t('status')}
            </label>
            <select
              id="supplier-status-filter"
              value={status}
              onChange={(event) => handleStatusChange(event.target.value)}
              className={`${filterSelectClass} mt-1`}
            >
              <option value="">{t('allStatuses')}</option>
              <option value="ACTIVE">{t('active')}</option>
              <option value="INACTIVE">{t('inactive')}</option>
              <option value="SUSPENDED">{t('suspended')}</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="supplier-sort"
              className="block text-sm font-medium text-gray-700"
            >
              {t('sortBy')}
            </label>
            <select
              id="supplier-sort"
              value={sort}
              onChange={(event) => handleSortChange(event.target.value)}
              className={`${filterSelectClass} mt-1`}
            >
              <option value="shop_name:asc">{t('nameAscending')}</option>
              <option value="created_at:desc">{t('newestFirst')}</option>
              <option value="created_at:asc">{t('oldestFirst')}</option>
            </select>
          </div>
        </form>
        <AdminFilterSheetFooter
          onClose={() => setFiltersOpen(false)}
          onClear={clearFilters}
          activeCount={[search, status].filter(Boolean).length}
        />
      </section>

      <section
        className="overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-sm"
        aria-busy={isLoading || undefined}
      >
        {loadError ? (
          <Alert tone="warning" className="rounded-b-none border-x-0 border-t-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-medium">{loadError.message}</p>
              <button
                type="button"
                onClick={() => setReloadToken((token) => token + 1)}
                className={secondaryButtonClass}
              >
                {t('tryAgain')}
              </button>
            </div>
          </Alert>
        ) : null}

        {isLoading ? (
          <div
            className="flex items-center gap-2 border-b border-gray-100 px-4 py-2 text-sm text-gray-500"
            role="status"
          >
            <span
              className="h-3 w-3 animate-spin rounded-full border-2 border-gray-300 border-t-gray-600 motion-reduce:animate-none"
              aria-hidden="true"
            />
            {t('updatingList')}
          </div>
        ) : null}

        {suppliers !== null && suppliers.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <h2 className="text-base font-semibold text-gray-900">
              {hasFilters ? t('noSuppliersMatch') : t('noSuppliersYet')}
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              {hasFilters ? t('supplierFilterHint') : t('supplierEmptyHint')}
            </p>
            <div className="mt-4">
              {hasFilters ? (
                <button type="button" onClick={clearFilters} className={secondaryButtonClass}>
                  {t('clearFilters')}
                </button>
              ) : (
                <Link to="/admin/suppliers/new" className={primaryButtonClass}>
                  {t('newSupplier')}
                </Link>
              )}
            </div>
          </div>
        ) : null}

        {suppliers !== null && suppliers.length > 0 ? (
          <>
            <div className="hidden lg:block">
              <div className="overflow-x-auto">
                <table className="admin-table min-w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-gray-600">
                      {t('supplier')}
                    </th>
                    <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-gray-600">
                      {t('contact')}
                    </th>
                    <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-gray-600">
                      {t('location')}
                    </th>
                    <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-gray-600">
                      {t('products')}
                    </th>
                    <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-gray-600">
                      {t('status')}
                    </th>
                    <th
                      scope="col"
                      className="w-24 whitespace-nowrap px-4 py-3 text-right text-xs font-semibold text-gray-600"
                    >
                      {t('actions')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {suppliers.map((supplier) => (
                    <tr key={supplier.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {supplier.logo_url ? (
                            <img
                              src={supplier.logo_url}
                              alt=""
                              className="h-10 w-10 flex-none rounded-md object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="flex h-10 w-10 flex-none items-center justify-center rounded-md bg-gray-100 text-sm font-medium text-gray-400"
                            >
                              {supplier.shop_name.charAt(0).toUpperCase() || '#'}
                            </span>
                          )}
                          <div className="min-w-0">
                            <Link
                              to={`/admin/suppliers/${supplier.id}/edit`}
                              className="truncate text-sm font-medium text-accent hover:text-accent/80"
                              aria-label={t('editSupplierAria', { supplier: supplierLabel(supplier, t) })}
                            >
                              {supplier.shop_name}
                            </Link>
                            {supplier.company_name ? (
                              <p className="truncate text-sm text-gray-500">
                                {supplier.company_name}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="whitespace-nowrap text-sm text-gray-900">
                          {supplier.contact_person}
                        </p>
                        <p className="whitespace-nowrap text-sm text-gray-500">{supplier.phone}</p>
                        {supplier.viber_phone ? (
                          <p className="whitespace-nowrap text-xs text-gray-400">
                            {t('viber')} {supplier.viber_phone}
                          </p>
                        ) : (
                          <p className="whitespace-nowrap text-xs font-medium text-amber-700">
                            {t('noViberNumber')}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-600">
                        {supplier.city}
                        {supplier.township ? (
                          <span className="block text-xs text-gray-400">{supplier.township}</span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-600">
                        {supplier.products_count !== undefined ? supplier.products_count : t('noData')}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge status={supplier.status} />
                        {supplier.verified ? (
                          <span className="mt-1 block w-fit rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent ring-1 ring-inset ring-accent/40">
                            {t('verifiedSupplier')}
                          </span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right align-middle">
                        <TableActions
                          label={t('editSupplierAria', { supplier: supplierLabel(supplier, t) })}
                          primary={
                            <Link
                              to={`/admin/suppliers/${supplier.id}/edit`}
                              className={linkClass}
                              aria-label={t('editSupplierAria', { supplier: supplierLabel(supplier, t) })}
                            >
                              {t('edit')}
                            </Link>
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>

            <MobileRecordList label="Suppliers">
              {suppliers.map((supplier) => (
                <MobileRecordCard
                  key={supplier.id}
                  leading={
                    supplier.logo_url ? (
                      <img
                        src={supplier.logo_url}
                        alt=""
                        className="h-10 w-10 rounded-md object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 items-center justify-center rounded-md bg-gray-100 text-sm font-medium text-gray-400"
                      >
                        {supplier.shop_name.charAt(0).toUpperCase() || '#'}
                      </span>
                    )
                  }
                  title={
                    <Link
                      to={`/admin/suppliers/${supplier.id}/edit`}
                      className="text-accent hover:text-accent/80"
                      aria-label={t('editSupplierAria', {
                        supplier: supplierLabel(supplier, t),
                      })}
                    >
                      {supplier.shop_name}
                    </Link>
                  }
                  subtitle={supplier.company_name || undefined}
                  badges={
                    <>
                      <StatusBadge status={supplier.status} />
                      {supplier.verified ? (
                        <span className="w-fit rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent ring-1 ring-inset ring-accent/40">
                          {t('verifiedSupplier')}
                        </span>
                      ) : null}
                    </>
                  }
                  meta={[
                    {
                      label: t('contact'),
                      value: (
                        <>
                          <span className="block">{supplier.contact_person}</span>
                          <span className="block font-normal text-gray-500">{supplier.phone}</span>
                          <span className="block text-xs font-normal text-gray-400">
                            {supplier.viber_phone
                              ? `${t('viber')} ${supplier.viber_phone}`
                              : t('noViberNumber')}
                          </span>
                        </>
                      ),
                    },
                    {
                      label: t('location'),
                      value: (
                        <>
                          <span className="block">{supplier.city}</span>
                          {supplier.township ? (
                            <span className="block text-xs font-normal text-gray-400">
                              {supplier.township}
                            </span>
                          ) : null}
                        </>
                      ),
                    },
                    {
                      label: t('products'),
                      value:
                        supplier.products_count !== undefined
                          ? supplier.products_count
                          : t('noData'),
                    },
                  ]}
                  footer={
                    <Link
                      to={`/admin/suppliers/${supplier.id}/edit`}
                      className={secondaryButtonClass}
                    >
                      {t('edit')}
                    </Link>
                  }
                />
              ))}
            </MobileRecordList>

            <p className="border-t border-gray-100 px-4 py-3 text-xs text-gray-500">
              {t('supplierListDeactivationHint')}
            </p>

            {meta ? <Pagination meta={meta} onPage={setPage} disabled={isLoading} /> : null}
          </>
        ) : null}
      </section>
    </div>
  );
}

function supplierLabel(supplier: Supplier, t: ReturnType<typeof useI18n>['t']): string {
  return supplier.shop_name || supplier.company_name || t('supplierNumber', { id: supplier.id });
}
