import { useEffect, useId } from 'react';
import { FiArrowUpRight } from 'react-icons/fi';
import { useI18n } from '../../../lib/i18n-context';
import { useSupportChat, type SupportChatController } from '../hooks/useSupportChat';
import { SupportAvatar } from './SupportAvatar';
import { SupportPanel } from './SupportPanel';

/**
 * Floating storefront assistant. Mounted once by the storefront layouts; hides
 * itself until `GET /support/config` says the feature is enabled.
 *
 * The launcher follows the storefront's glass language: a frosted white card
 * with the cyan brand tile, the same shadow and lift as the contact cards.
 */
export function SupportWidget() {
  const chat = useSupportChat();
  return <SupportWidgetView chat={chat} />;
}

export function SupportWidgetView({ chat }: { chat: SupportChatController }) {
  const { t } = useI18n();
  const { state } = chat;
  const traceId = useId().replace(/:/g, '');

  useEffect(() => {
    if (!state.isOpen || typeof window === 'undefined') return;
    if (!window.matchMedia('(max-width: 639px)').matches) return;

    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [state.isOpen]);

  if (state.configStatus !== 'ready' || !state.config?.enabled) return null;

  if (state.isOpen) {
    return (
      <>
        <div
          className="fixed inset-0 z-[55] bg-slate-950/25 backdrop-blur-[1px] sm:hidden"
          aria-hidden="true"
          onClick={chat.close}
        />
        <SupportPanel chat={chat} onClose={chat.close} />
      </>
    );
  }

  return (
    <button
      type="button"
      onClick={chat.open}
      aria-label={t('supportOpen')}
      aria-haspopup="dialog"
      className="group fixed bottom-20 right-4 z-[60] flex max-sm:h-14 max-sm:w-14 max-sm:justify-center max-sm:rounded-full max-sm:p-0 items-center gap-3 rounded-2xl border border-[#cfe2ef] bg-white py-2.5 pl-2.5 pr-4 text-left shadow-glass ring-1 ring-[#eef4f9] hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-glass-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:translate-y-0 motion-safe:transition-[transform,box-shadow,border-color] motion-safe:duration-200 motion-safe:ease-[var(--ease-settle)] motion-reduce:transition-none sm:bottom-6 sm:right-6"
    >
      <svg className="support-border-trace" aria-hidden="true">
        <defs>
          <linearGradient id={traceId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#22d3ee" />
            <stop offset="55%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#5b6ff5" />
          </linearGradient>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          rx="16"
          ry="16"
          pathLength={100}
          stroke={`url(#${traceId})`}
        />
      </svg>

      <span className="relative flex-none">
        <SupportAvatar size="lg" />
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-400"
        />
      </span>

      <span className="min-w-0 max-sm:hidden">
        <span className="block text-[12.5px] font-semibold leading-tight text-ink">
          {t('supportOpen')}
        </span>
        <span className="block text-[10px] leading-tight text-muted">
          {t('supportLauncherHint')}
        </span>
      </span>

      <FiArrowUpRight
        aria-hidden="true"
        className="hidden h-4 w-4 flex-none text-subtle group-hover:text-primary sm:block"
      />
    </button>
  );
}
