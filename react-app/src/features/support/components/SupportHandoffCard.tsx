import type { IconType } from 'react-icons';
import { FiHeadphones, FiRefreshCw } from 'react-icons/fi';
import { FaEnvelope, FaPhone } from 'react-icons/fa6';
import { SiTelegram, SiViber } from 'react-icons/si';
import { useI18n, type TranslationKey } from '../../../lib/i18n-context';
import {
  CONTACT_DETAILS,
  type ContactChannelId,
} from '../../content/contactDetails';
import type { SupportHandoff } from '../api/supportApi';
import {
  resolveSupportChannels,
  SUPPORT_HANDOFF_REASON_KEYS,
} from '../lib/supportChannels';

/** Real brand tiles, matching the storefront contact cards. */
const CHANNEL_VISUALS: Record<ContactChannelId, { Icon: IconType; tileClass: string }> = {
  viber: {
    Icon: SiViber,
    tileClass: 'bg-[#7360f2] shadow-[0_8px_16px_-10px_rgba(115,96,242,0.9)]',
  },
  telegram: {
    Icon: SiTelegram,
    tileClass: 'bg-[#229ed9] shadow-[0_8px_16px_-10px_rgba(34,158,217,0.9)]',
  },
  email: {
    Icon: FaEnvelope,
    tileClass: 'bg-emerald-500 shadow-[0_8px_16px_-10px_rgba(16,185,129,0.9)]',
  },
  phone: {
    Icon: FaPhone,
    tileClass: 'bg-primary shadow-[0_8px_16px_-10px_rgba(0,142,204,0.9)]',
  },
};

const CHANNEL_LABEL_KEYS: Record<ContactChannelId, TranslationKey> = {
  viber: 'contactViberTitle',
  telegram: 'contactTelegramTitle',
  email: 'contactEmailTitle',
  phone: 'contactPhoneTitle',
};

interface SupportHandoffCardProps {
  handoff: SupportHandoff;
  onNewChat?: () => void;
  onRetry?: () => void;
  retrying?: boolean;
  /** Overrides used by the rate-limit state, which is not a model handoff. */
  title?: string;
  titleClassName?: string;
  body?: string;
  showReason?: boolean;
}

export function SupportHandoffCard({
  handoff,
  onNewChat,
  onRetry,
  retrying = false,
  title,
  titleClassName,
  body,
  showReason = true,
}: SupportHandoffCardProps) {
  const { t } = useI18n();
  const channels = resolveSupportChannels(handoff.channels);
  const isCap = handoff.reason === 'cap';
  const isProviderError = handoff.reason === 'provider_error';

  return (
    <section
      aria-labelledby="support-handoff-title"
      className="rounded-2xl border border-[#dbe7f1] bg-white px-4 py-4 shadow-sm"
    >
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="grid h-8 w-8 flex-none place-items-center rounded-xl bg-gradient-to-br from-primary to-[#5b6ff5] text-white shadow-[0_8px_16px_-10px_rgba(0,142,204,0.9)]"
        >
          <FiHeadphones className="h-4 w-4" />
        </span>
        <h2
          id="support-handoff-title"
          className={`text-[13px] font-semibold ${titleClassName || 'text-ink'}`}
        >
          {title ?? t('supportHandoff')}
        </h2>
      </div>

      {showReason ? (
        <p className="mt-2 text-[10px] font-semibold text-primary">
          {t(SUPPORT_HANDOFF_REASON_KEYS[handoff.reason])}
        </p>
      ) : null}

      <p className="mt-1.5 text-xs leading-relaxed text-muted">
        {body ?? (isCap ? t('supportLimitReachedBody') : t('supportHandoffBody'))}
      </p>

      <p className="mt-3 text-[9.5px] font-semibold text-subtle">
        {t('supportContactChannels')}
      </p>

      <ul className="mt-1.5 grid grid-cols-2 gap-2">
        {channels.map((channel) => {
          const detail = CONTACT_DETAILS[channel];
          const { Icon, tileClass } = CHANNEL_VISUALS[channel];
          const label = t(CHANNEL_LABEL_KEYS[channel]);
          const external = detail.href.startsWith('http');

          return (
            <li key={channel}>
              <a
                href={detail.href}
                aria-label={t('supportOpenChannel', { channel: label })}
                {...(external
                  ? { target: '_blank', rel: 'noopener noreferrer' }
                  : {})}
                className="flex h-full items-center gap-2 rounded-xl border border-[#dbe7f1] bg-white px-2.5 py-2 text-ink shadow-sm hover:border-primary/40 hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 motion-safe:transition-colors"
              >
                <span
                  aria-hidden="true"
                  className={`grid h-7 w-7 flex-none place-items-center rounded-lg text-white ${tileClass}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[11px] font-semibold leading-tight">{label}</span>
                  <span className="block truncate text-[10px] leading-tight text-muted">
                    {detail.handle}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>

      {onNewChat ? (
        <button
          type="button"
          onClick={onNewChat}
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white shadow-[0_10px_20px_-12px_rgba(0,142,204,0.9)] hover:bg-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-safe:transition-colors"
        >
          <FiRefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
          {t('supportNewChat')}
        </button>
      ) : null}

      {isProviderError && onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-[#dbe7f1] bg-white px-3.5 py-2 text-xs font-semibold text-ink shadow-sm hover:border-primary/40 hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 motion-safe:transition-colors"
        >
          <FiRefreshCw
            aria-hidden="true"
            className={`h-3.5 w-3.5 ${retrying ? 'motion-safe:animate-spin' : ''}`}
          />
          {t('supportRetry')}
        </button>
      ) : null}
    </section>
  );
}
