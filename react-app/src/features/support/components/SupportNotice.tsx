import { useI18n } from '../../../lib/i18n-context';
import { SupportAvatar } from './SupportAvatar';

/**
 * Approved pre-chat notice. It is a gate, not a dismissible toast, but it is
 * voiced by the assistant so the first impression is a conversation rather
 * than a form.
 */
export function SupportNotice({ onAccept }: { onAccept: () => void }) {
  const { t } = useI18n();

  return (
    <section aria-labelledby="support-notice-title" className="flex items-start gap-2.5">
      <SupportAvatar size="sm" />
      <div className="min-w-0 max-w-[86%] rounded-2xl rounded-tl-md border border-[#dbe7f1] bg-white px-3.5 py-3 shadow-sm">
        <p className="text-[10px] font-semibold text-primary">{t('supportAssistantName')}</p>
        <h2 id="support-notice-title" className="mt-1 text-[12.5px] font-semibold text-ink">
          {t('supportNoticeTitle')}
        </h2>
        <p className="mt-1 text-[12px] leading-relaxed text-ink/75">{t('supportNotice')}</p>

        <button
          type="button"
          onClick={onAccept}
          className="mt-3 w-full rounded-xl bg-primary px-3.5 py-2.5 text-[12px] font-semibold text-white shadow-[0_10px_20px_-12px_rgba(0,142,204,0.9)] hover:bg-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-safe:transition-colors"
        >
          {t('supportAccept')}
        </button>
      </div>
    </section>
  );
}
