/**
 * Small "not in the catalog?" notice for the public product list.
 *
 * The item itself is added on the Request Quotation page as an "other item",
 * so this component only points the customer there. No API calls.
 */
import { Link } from 'react-router-dom';
import { FiInfo } from 'react-icons/fi';
import { useI18n } from '../../../lib/i18n-context';

export function OtherItemNotice({
  variant = 'subtle',
}: {
  variant?: 'subtle' | 'prominent';
}) {
  const { t } = useI18n();
  const prominent = variant === 'prominent';

  return (
    <div
      className={
        prominent
          ? 'mx-auto max-w-xl rounded-xl border border-primary/20 bg-white/85 px-4 py-3 text-center text-sm leading-relaxed shadow-sm'
          : 'flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-primary/15 bg-accent-soft/40 px-4 py-2.5 text-sm leading-relaxed text-gray-700'
      }
    >
      <span
        className={
          prominent
            ? 'inline-flex items-center justify-center gap-1.5 font-medium text-ink'
            : 'inline-flex items-center gap-1.5 text-gray-700'
        }
      >
        <FiInfo aria-hidden="true" className="h-4 w-4 flex-none text-primary" />
        {t('otherItemNotice')}
      </span>
      <Link
        to="/quotations/new"
        className={
          prominent
            ? 'mt-1.5 inline-block font-semibold text-primary hover:text-primary-hover'
            : 'font-semibold text-primary hover:text-primary-hover'
        }
      >
        {t('otherItemNoticeCta')}
      </Link>
    </div>
  );
}
