import { Link } from 'react-router-dom';
import { FiLogIn } from 'react-icons/fi';
import { useI18n } from '../../../lib/i18n-context';

/**
 * Guest asking about their own quotation. The API answers with a `guest`
 * handoff; the useful action is signing in, not a contact channel.
 */
export function SupportSignInCard() {
  const { t } = useI18n();

  return (
    <section
      aria-labelledby="support-signin-title"
      className="rounded-2xl border border-[#dbe7f1] bg-white px-4 py-4 shadow-sm"
    >
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="grid h-8 w-8 flex-none place-items-center rounded-xl bg-gradient-to-br from-primary to-[#5b6ff5] text-white shadow-[0_8px_16px_-10px_rgba(0,142,204,0.9)]"
        >
          <FiLogIn className="h-4 w-4" />
        </span>
        <h2 id="support-signin-title" className="text-[13px] font-semibold text-ink">
          {t('supportSignIn')}
        </h2>
      </div>

      <p className="mt-2.5 text-xs leading-relaxed text-muted">{t('supportSignInBody')}</p>

      <Link
        to="/login"
        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 py-2.5 text-[12px] font-semibold text-white shadow-[0_10px_20px_-12px_rgba(0,142,204,0.9)] hover:bg-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-safe:transition-colors"
      >
        <FiLogIn aria-hidden="true" className="h-3.5 w-3.5" />
        {t('supportSignIn')}
      </Link>
    </section>
  );
}
