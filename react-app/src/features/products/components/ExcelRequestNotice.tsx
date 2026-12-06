/**
 * "Have a list already?" promo for the public catalog.
 *
 * Points customers at the Excel/CSV request page so they can send a whole
 * item list without adding products one by one. No API calls; the page owns
 * the upload flow.
 */
import { Link } from 'react-router-dom';
import { FiFileText, FiUpload } from 'react-icons/fi';
import { primaryButtonClass } from '../../../components/catalog-ui/CatalogUi';
import { useI18n } from '../../../lib/i18n-context';

export function ExcelRequestNotice() {
  const { t } = useI18n();

  return (
    <section
      aria-label={t('excelProductsPromoTitle')}
      className="rounded-xl border border-primary/20 bg-gradient-to-r from-accent-soft/60 via-plate to-plate px-4 py-3.5 shadow-sm sm:px-5"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span
          aria-hidden="true"
          className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-primary/10 text-primary"
        >
          <FiFileText className="h-5 w-5" />
        </span>

        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-ink">{t('excelProductsPromoTitle')}</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-gray-600">
            {t('excelProductsPromoBody')}
          </p>
        </div>

        <Link
          to="/quotations/new/excel"
          className={`${primaryButtonClass} w-full justify-center sm:w-auto`}
        >
          <FiUpload aria-hidden="true" className="mr-1.5 h-4 w-4" />
          {t('excelProductsPromoCta')}
        </Link>
      </div>
    </section>
  );
}
