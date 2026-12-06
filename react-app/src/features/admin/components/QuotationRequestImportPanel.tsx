/**
 * Reference rows from a customer's Excel/CSV upload.
 *
 * The panel loads lazily on first expand. A super admin may hard-delete the
 * row data once the request is accepted; the request itself, its items and
 * its quotation workflow stay intact.
 */
import { useEffect, useState } from 'react';
import { FiChevronDown, FiChevronUp, FiFileText, FiTrash2 } from 'react-icons/fi';
import {
  Alert,
  LoadingPanel,
  secondaryButtonClass,
} from '../../../components/catalog-ui/CatalogUi';
import { useI18n } from '../../../lib/i18n-context';
import {
  deleteQuotationRequestImport,
  getQuotationRequestImport,
  type AdminQuotationRequest,
  type QuotationRequestImportResult,
} from '../api/quotationAdminApi';

function formatDateTime(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export default function QuotationRequestImportPanel({
  request,
  onChanged,
  onError,
}: {
  request: AdminQuotationRequest;
  onChanged: () => void;
  onError: (message: string) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<QuotationRequestImportResult | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setOpen(false);
    setResult(null);
    setLoadError(null);
    setNotice(null);
  }, [request.id]);

  if (request.intake_channel !== 'excel') return null;

  const load = async () => {
    if (result !== null || loading) return;

    setLoading(true);
    setLoadError(null);
    const response = await getQuotationRequestImport(request.id);
    setLoading(false);

    if (!response.success || !response.data) {
      setLoadError(response.message ?? t('excelImportLoadFailed'));
      return;
    }

    setResult(response.data);
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);

    if (next) {
      void load();
    }
  };

  const remove = async () => {
    if (!window.confirm(t('excelImportDeleteConfirm', { number: request.quotation_number }))) {
      return;
    }

    setDeleting(true);
    setNotice(null);
    const response = await deleteQuotationRequestImport(request.id);
    setDeleting(false);

    if (!response.success) {
      onError(response.message ?? t('excelImportDeleteFailed'));
      return;
    }

    setResult({
      import: null,
      import_data_deleted: true,
      file_name: request.source_file_name,
      import_row_count: request.import_row_count,
    });
    setOpen(false);
    setNotice(t('excelImportDeletedSuccess'));
    onChanged();
  };

  const imported = result ? result.import : (request.import ?? null);
  const deleted = result ? result.import_data_deleted : request.import_data_deleted;
  const fileName = result?.file_name ?? request.source_file_name;
  const rowCount = result?.import_row_count ?? request.import_row_count;

  return (
    <section className="rounded-2xl border border-rule bg-plate p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200">
            <FiFileText aria-hidden="true" className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-ink">{t('excelImportData')}</h2>
              <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800 ring-1 ring-inset ring-sky-200">
                {t('excelUploadSourceBadge')}
              </span>
              {deleted ? (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                  {t('excelUploadDataDeleted')}
                </span>
              ) : null}
              {request.unmatched_item_count > 0 ? (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                  {t('needsReviewCount', { count: request.unmatched_item_count })}
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-muted">{t('excelImportDataHint')}</p>
            <p className="mt-1 break-words text-xs text-gray-500">
              {fileName ?? '—'}
              {rowCount != null ? ` · ${rowCount} ${t('excelRows').toLowerCase()}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={toggle} className={secondaryButtonClass}>
            {open ? (
              <FiChevronUp aria-hidden="true" className="mr-1.5 inline h-4 w-4" />
            ) : (
              <FiChevronDown aria-hidden="true" className="mr-1.5 inline h-4 w-4" />
            )}
            {open ? t('close') : t('show')}
          </button>
          {request.can_delete_import && !deleted ? (
            <button
              type="button"
              onClick={() => void remove()}
              disabled={deleting}
              className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              <FiTrash2 aria-hidden="true" className="mr-1.5 h-4 w-4" />
              {deleting ? t('deleting') : t('excelImportDelete')}
            </button>
          ) : null}
        </div>
      </div>

      {notice ? (
        <div className="mt-3">
          <Alert tone="success">{notice}</Alert>
        </div>
      ) : null}

      {loadError ? (
        <div className="mt-3">
          <Alert tone="error">{loadError}</Alert>
        </div>
      ) : null}

      {open ? (
        <div className="mt-4 border-t border-rule pt-4">
          {loading ? <LoadingPanel label={t('loading')} /> : null}

          {!loading && deleted ? (
            <Alert tone="warning">{t('excelImportDeleted')}</Alert>
          ) : null}

          {!loading && !deleted && imported ? (
            <div className="space-y-3">
              <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                <div className="rounded-lg bg-paper px-3 py-2">
                  <dt className="text-[11px] font-medium text-muted">{t('excelParsedRows')}</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                    {imported.parsed_row_count}
                  </dd>
                </div>
                <div className="rounded-lg bg-paper px-3 py-2">
                  <dt className="text-[11px] font-medium text-muted">{t('excelAcceptedRows')}</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                    {imported.accepted_row_count}
                  </dd>
                </div>
                <div className="rounded-lg bg-paper px-3 py-2">
                  <dt className="text-[11px] font-medium text-muted">{t('excelSkippedRows')}</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                    {imported.skipped_row_count}
                  </dd>
                </div>
                <div className="rounded-lg bg-paper px-3 py-2">
                  <dt className="text-[11px] font-medium text-muted">{t('excelFile')}</dt>
                  <dd className="mt-0.5 truncate text-xs text-ink" title={imported.file_name}>
                    {imported.file_name}
                  </dd>
                </div>
              </dl>

              <p className="text-xs text-gray-500">
                {t('excelImportUploadedAt', { date: formatDateTime(imported.created_at) })}
              </p>

              {imported.rows && imported.rows.length > 0 ? (
                <div className="overflow-x-auto rounded-lg border border-rule">
                  <table className="min-w-full text-sm">
                    <thead className="bg-gray-50 text-left text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                      <tr>
                        <th className="px-3 py-2">{t('excelImportRowColumn')}</th>
                        <th className="px-3 py-2">{t('excelImportNameColumn')}</th>
                        <th className="px-3 py-2">{t('excelImportSkuColumn')}</th>
                        <th className="px-3 py-2">{t('excelImportQuantityColumn')}</th>
                        <th className="px-3 py-2">{t('excelImportUnitColumn')}</th>
                        <th className="px-3 py-2">{t('excelImportMatchColumn')}</th>
                        <th className="px-3 py-2">{t('excelImportStatusColumn')}</th>
                        <th className="px-3 py-2">{t('excelImportProblemColumn')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {imported.rows.map((row) => (
                        <tr key={row.id}>
                          <td className="px-3 py-2 text-xs tabular-nums text-gray-500">
                            {row.row_number}
                          </td>
                          <td className="px-3 py-2">{row.product_name ?? '—'}</td>
                          <td className="px-3 py-2 text-xs text-gray-500">{row.sku ?? '—'}</td>
                          <td className="px-3 py-2 tabular-nums">{row.quantity ?? '—'}</td>
                          <td className="px-3 py-2">{row.unit ?? '—'}</td>
                          <td className="min-w-48 px-3 py-2 text-xs">
                            {row.match_status === 'matched' ? (
                              <span className="font-medium text-emerald-800">
                                {t('matchMatched')}: {row.matched_product_name ?? '—'}
                              </span>
                            ) : row.suggested_products.length > 0 ? (
                              <span className="text-amber-800">
                                {row.match_status === 'possible'
                                  ? t('matchPossible')
                                  : t('matchAmbiguous')}
                                : {row.suggested_products.map((product) => product.name).join(', ')}
                              </span>
                            ) : (
                              <span className="text-amber-800">{t('excelImportNoMatch')}</span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                                row.status === 'accepted'
                                  ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                                  : 'bg-amber-50 text-amber-800 ring-amber-200'
                              }`}
                            >
                              {row.status === 'accepted'
                                ? t('excelImportStatusAccepted')
                                : t('excelImportStatusSkipped')}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-xs text-gray-600">
                            {row.error_message ?? '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-gray-500">{t('excelImportNoRows')}</p>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
