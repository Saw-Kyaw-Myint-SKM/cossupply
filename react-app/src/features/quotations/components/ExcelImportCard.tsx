/**
 * Excel/CSV item list for the customer Excel request page.
 *
 * The parsed file rows are reference data. The customer can edit or remove
 * accepted rows before submitting, but cannot add rows that were not in the
 * file (Excel-only request rule).
 */
import { useRef, type ChangeEvent } from 'react';
import { FiDownload, FiFileText, FiTrash2, FiUpload } from 'react-icons/fi';
import {
  Alert,
  inputClass,
  secondaryButtonClass,
} from '../../../components/catalog-ui/CatalogUi';
import { useI18n } from '../../../lib/i18n-context';
import type { ImportMatchResult } from '../api/quotationsApi';
import type { ManualQuotationItemState } from '../lib/quotationForm';
import type { ParsedImport } from '../lib/quotationItemImport';

export interface ExcelImportCardProps {
  parsed: ParsedImport | null;
  rows: ManualQuotationItemState[];
  matches: Record<number, ImportMatchResult>;
  busy: boolean;
  matchBusy: boolean;
  matchError: string | null;
  error: string | null;
  itemErrors: Array<{ key: string; message: string }>;
  /** Number of order-list lines that precede the file rows in `items`. */
  itemIndexOffset?: number;
  onSelectFile: (file: File) => void;
  onUpdateRow: (key: string, patch: Partial<ManualQuotationItemState>) => void;
  onRemoveRow: (key: string) => void;
  onDownloadTemplate: () => void;
}

function errorFor(
  itemErrors: Array<{ key: string; message: string }>,
  index: number,
  field: 'product_name' | 'quantity',
): string | null {
  return itemErrors.find((error) => error.key === `items.${index}.${field}`)?.message ?? null;
}

function matchLabel(match: ImportMatchResult, t: ReturnType<typeof useI18n>['t']): string {
  if (match.match_status === 'matched') {
    return t('excelCatalogMatched', {
      name: match.matched_product?.name ?? match.matched_product_name ?? '',
    });
  }

  if (match.match_status === 'possible') {
    const first = match.suggested_products[0]?.name ?? '';
    const extra = match.suggested_products.length - 1;

    return extra > 0
      ? `${t('excelCatalogPossible', { name: first })} (+${extra})`
      : t('excelCatalogPossible', { name: first });
  }

  if (match.match_status === 'ambiguous') {
    return t('excelCatalogAmbiguous');
  }

  return t('excelCatalogUnmatched');
}

export default function ExcelImportCard({
  parsed,
  rows,
  matches,
  busy,
  matchBusy,
  matchError,
  error,
  itemErrors,
  itemIndexOffset = 0,
  onSelectFile,
  onUpdateRow,
  onRemoveRow,
  onDownloadTemplate,
}: ExcelImportCardProps) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (file) onSelectFile(file);
  };

  const skipped = parsed?.rows.filter((row) => row.status === 'skipped') ?? [];

  return (
    <section className="space-y-3" aria-label={t('excelImportTitle')}>
      <div className="rounded-xl border border-rule bg-plate p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
              <FiFileText aria-hidden="true" className="h-4 w-4 text-primary" />
              {t('excelImportTitle')}
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-gray-600">{t('excelImportHint')}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onDownloadTemplate}
              className={secondaryButtonClass}
            >
              <FiDownload aria-hidden="true" className="mr-1.5 inline h-4 w-4" />
              {t('excelImportTemplate')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              className={secondaryButtonClass}
            >
              <FiUpload aria-hidden="true" className="mr-1.5 inline h-4 w-4" />
              {busy ? t('excelImportBusy') : t('excelImportChoose')}
            </button>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              onChange={chooseFile}
              className="sr-only"
              aria-label={t('excelImportChoose')}
            />
          </div>
        </div>

        {error ? (
          <div className="mt-3">
            <Alert tone="error">{error}</Alert>
          </div>
        ) : null}

        {parsed ? (
          <div className="mt-4 rounded-lg border border-rule bg-white p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 break-words text-sm font-medium text-ink">
                {parsed.fileName}
              </p>
              <p className="text-xs text-gray-500">
                {t('excelImportRowsSummary', {
                  parsed: parsed.parsedRowCount,
                  accepted: parsed.acceptedRowCount,
                  skipped: parsed.skippedRowCount,
                })}
              </p>
            </div>

            <p className="mt-1 text-xs text-gray-500">{t('excelImportSkuHint')}</p>

            {matchBusy ? (
              <p className="mt-2 text-xs text-gray-500">{t('excelCatalogChecking')}</p>
            ) : null}
            {matchError ? (
              <p className="mt-2 rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-800">
                {matchError}
              </p>
            ) : null}

            {rows.length === 0 ? (
              <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {t('excelImportNoRowsLeft')}
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="text-left text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                    <tr>
                      <th className="px-2 py-2">{t('excelImportRow')}</th>
                      <th className="px-2 py-2">{t('manualItemName')}</th>
                      <th className="px-2 py-2">{t('excelImportSkuColumn')}</th>
                      <th className="px-2 py-2">{t('quantity')}</th>
                      <th className="px-2 py-2">{t('excelImportUnitColumn')}</th>
                      <th className="px-2 py-2">{t('excelCatalogColumn')}</th>
                      <th className="px-2 py-2" aria-label={t('removeManualItem')} />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, index) => {
                      const nameError = errorFor(
                        itemErrors,
                        itemIndexOffset + index,
                        'product_name',
                      );
                      const quantityError = errorFor(
                        itemErrors,
                        itemIndexOffset + index,
                        'quantity',
                      );
                      const match = row.sourceRowNumber
                        ? matches[row.sourceRowNumber]
                        : undefined;

                      return (
                        <tr key={row.key} className="border-t border-rule align-top">
                          <td className="whitespace-nowrap px-2 py-2 text-xs text-gray-500">
                            {index + 1}
                          </td>
                          <td className="min-w-52 px-2 py-2">
                            <input
                              type="text"
                              maxLength={255}
                              value={row.product_name}
                              onChange={(event) =>
                                onUpdateRow(row.key, { product_name: event.target.value })
                              }
                              className={inputClass(Boolean(nameError))}
                              aria-label={t('manualItemName')}
                            />
                            {nameError ? (
                              <p className="mt-1 text-xs text-red-600">{nameError}</p>
                            ) : null}
                          </td>
                          <td className="w-36 px-2 py-2">
                            <input
                              type="text"
                              maxLength={100}
                              value={row.sku ?? ''}
                              onChange={(event) =>
                                onUpdateRow(row.key, { sku: event.target.value })
                              }
                              className={inputClass(false)}
                              aria-label={t('excelImportSku')}
                              placeholder={t('excelImportSku')}
                            />
                          </td>
                          <td className="w-28 px-2 py-2">
                            <input
                              type="number"
                              min={1}
                              value={row.quantity}
                              onChange={(event) =>
                                onUpdateRow(row.key, { quantity: event.target.value })
                              }
                              className={inputClass(Boolean(quantityError))}
                              aria-label={t('quantity')}
                            />
                            {quantityError ? (
                              <p className="mt-1 text-xs text-red-600">{quantityError}</p>
                            ) : null}
                          </td>
                          <td className="w-36 px-2 py-2">
                            <input
                              type="text"
                              maxLength={50}
                              value={row.unit}
                              onChange={(event) =>
                                onUpdateRow(row.key, { unit: event.target.value })
                              }
                              className={inputClass(false)}
                              aria-label={t('manualItemUnit')}
                            />
                          </td>
                          <td className="min-w-44 px-2 py-2">
                            {match ? (
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                                  match.match_status === 'matched'
                                    ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                                    : 'bg-amber-50 text-amber-800 ring-amber-200'
                                }`}
                              >
                                {matchLabel(match, t)}
                              </span>
                            ) : matchBusy ? (
                              <span className="text-xs text-gray-400">
                                {t('excelCatalogChecking')}
                              </span>
                            ) : (
                              <span className="text-xs text-gray-400">—</span>
                            )}
                          </td>
                          <td className="px-2 py-2">
                            <button
                              type="button"
                              onClick={() => onRemoveRow(row.key)}
                              aria-label={t('removeManualItem')}
                              title={t('removeManualItem')}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-red-600 hover:border-red-200 hover:bg-red-50"
                            >
                              <FiTrash2 aria-hidden="true" className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {skipped.length > 0 ? (
              <details className="mt-3 rounded-md bg-paper px-3 py-2">
                <summary className="cursor-pointer text-xs font-medium text-gray-700">
                  {t('excelImportSkippedTitle', { count: skipped.length })}
                </summary>
                <ul className="mt-2 space-y-1 text-xs text-gray-600">
                  {skipped.map((row) => (
                    <li key={row.rowNumber} className="break-words">
                      <span className="font-medium text-gray-700">
                        {t('excelImportRowNumber', { row: row.rowNumber })}
                      </span>
                      {row.productName ? ` · ${row.productName}` : ''} — {row.errorMessage}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>
        ) : (
          <p className="mt-4 rounded-md bg-paper px-3 py-2 text-sm text-gray-600">
            {t('excelImportEmpty')}
          </p>
        )}
      </div>
    </section>
  );
}
