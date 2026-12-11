import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import type { IconType } from 'react-icons';
import { FiArrowUp, FiCreditCard, FiFileText, FiSearch, FiTruck, FiX } from 'react-icons/fi';
import { useI18n, type TranslationKey } from '../../../lib/i18n-context';
import type { SupportChatController } from '../hooks/useSupportChat';
import {
  canComposeSupportMessage,
  supportLimitReached,
} from '../lib/supportChatState';
import { SupportAvatar } from './SupportAvatar';
import { SupportHandoffCard } from './SupportHandoffCard';
import { SupportMessageList } from './SupportMessageList';
import { SupportNotice } from './SupportNotice';
import { SupportSignInCard } from './SupportSignInCard';

const STARTERS: Array<{ key: TranslationKey; Icon: IconType }> = [
  { key: 'supportStarterProducts', Icon: FiSearch },
  { key: 'supportStarterQuotation', Icon: FiFileText },
  { key: 'supportStarterDelivery', Icon: FiTruck },
  { key: 'supportStarterCod', Icon: FiCreditCard },
];

interface SupportPanelProps {
  chat: SupportChatController;
  onClose: () => void;
}

function HistorySkeleton() {
  const { t } = useI18n();

  return (
    <div role="status" aria-label={t('supportRestoring')} className="space-y-3">
      {[0, 1, 2].map((row) => (
        <div
          key={row}
          className={`flex ${row % 2 === 0 ? 'justify-start' : 'justify-end'} motion-safe:animate-pulse`}
        >
          <span
            className={`block h-10 rounded-2xl bg-white shadow-sm ${
              row % 2 === 0 ? 'w-3/5' : 'w-2/5'
            }`}
          />
        </div>
      ))}
      <span className="sr-only">{t('supportRestoring')}</span>
    </div>
  );
}

/** The static introduction that makes the panel read as an assistant, not a form. */
function Greeting({ onStarter }: { onStarter: (message: string) => void }) {
  const { t } = useI18n();

  return (
    <>
      <div className="flex items-start gap-2.5">
        <SupportAvatar size="sm" />
        <div className="min-w-0 max-w-[86%] rounded-2xl rounded-tl-md border border-[#dbe7f1] bg-white px-3.5 py-2.5 shadow-sm">
          <p className="text-[10px] font-semibold text-primary">{t('supportAssistantName')}</p>
          <p className="mt-1 text-[13px] leading-relaxed text-ink">{t('supportGreeting')}</p>
        </div>
      </div>

      <div className="mt-4">
        <p className="px-1 text-[10.5px] font-semibold text-muted">{t('supportStarters')}</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {STARTERS.map(({ key, Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => onStarter(t(key))}
              className="group flex min-h-[76px] flex-col items-start gap-2 rounded-2xl border border-[#dbe7f1] bg-white p-2.5 text-left shadow-sm hover:border-primary/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 motion-safe:transition-colors"
            >
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary-light text-primary group-hover:bg-primary group-hover:text-white motion-safe:transition-colors">
                <Icon aria-hidden="true" className="h-3.5 w-3.5" />
              </span>
              <span className="text-[11px] font-medium leading-snug text-ink group-hover:text-primary">
                {t(key)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

export function SupportPanel({ chat, onClose }: SupportPanelProps) {
  const { t } = useI18n();
  const { state } = chat;
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [draft, setDraft] = useState('');

  // Focus trap + Escape. The panel mounts only while open, so this runs once
  // per opening and restores focus to the launcher on close.
  useEffect(() => {
    const node = panelRef.current;
    if (!node) return;

    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusable = () =>
      Array.from(
        node.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0 || element === document.activeElement);

    const first = focusable()[0];
    (first ?? node).focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab') return;

      const items = focusable();
      if (items.length === 0) {
        event.preventDefault();
        node.focus();
        return;
      }

      const firstItem = items[0];
      const lastItem = items[items.length - 1];

      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault();
        firstItem.focus();
      }
    };

    node.addEventListener('keydown', onKeyDown);
    return () => {
      node.removeEventListener('keydown', onKeyDown);
      previous?.focus();
    };
  }, []);

  // Keep the newest reply in view; leave the greeting/starter slip at the top.
  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;

    if (state.messages.length === 0 && !state.typing) {
      node.scrollTop = 0;
      return;
    }

    node.scrollTop = node.scrollHeight;
  }, [
    state.messages.length,
    state.typing,
    state.error,
    state.handoff,
    state.rateLimited,
    state.noticeAccepted,
  ]);

  const limitReached = supportLimitReached(state);
  const showComposer = state.noticeAccepted && canComposeSupportMessage(state);
  const suggestionTargetId = useMemo(() => {
    for (let index = state.messages.length - 1; index >= 0; index -= 1) {
      const message = state.messages[index];
      if (message.role === 'assistant') return message.id;
    }
    return null;
  }, [state.messages]);
  const handoff = state.handoff;
  const signIn = handoff?.reason === 'guest';
  const capHandoff =
    handoff ??
    (limitReached
      ? { reason: 'cap' as const, channels: state.config?.channels ?? [] }
      : null);
  const canRetry =
    state.lastFailedMessage !== null &&
    (state.error === 'server_error' || state.error === 'network_error');
  const capTitle =
    state.limitReason === 'budget'
      ? t('supportBudgetReached')
      : t('supportDailyLimitReached');
  const capBody =
    state.limitReason === 'budget'
      ? t('supportBudgetReachedBody')
      : t('supportLimitReachedBody');

  const submit = () => {
    const message = draft.trim();
    if (!message || state.sending) return;
    setDraft('');
    void chat.send(message);
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submit();
  };

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      className="fixed inset-x-0 bottom-0 z-[60] flex h-[min(88dvh,720px)] w-full flex-col overflow-hidden rounded-t-3xl border border-[#cfdfea] bg-[#f2f7fb] shadow-glass outline-none motion-safe:animate-sheet-in sm:inset-x-auto sm:bottom-6 sm:right-6 sm:h-[min(620px,calc(100dvh_-_3rem))] sm:w-[380px] sm:rounded-3xl"
    >
      <div className="bg-[#082a43] pb-1 pt-1.5 sm:hidden">
        <span aria-hidden="true" className="mx-auto block h-1 w-10 rounded-full bg-[#5f9fbe]" />
      </div>

      <header className="relative flex items-center gap-3 bg-[linear-gradient(135deg,#082a43_0%,#0a557d_58%,#008ecc_100%)] px-4 pb-3 pt-2.5">
        <SupportAvatar size="md" />
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="truncate text-[15px] font-semibold tracking-tight text-white">
            {t('supportAssistantName')}
          </h2>
          <p className="flex min-w-0 items-center gap-1.5 text-[10.5px] font-medium text-[#bfe2f4]">
            <span aria-hidden="true" className="h-1.5 w-1.5 flex-none rounded-full bg-emerald-400" />
            <span className="truncate">
              {t('supportAiAssistant')} · {t('supportDeskOnline')}
            </span>
            {state.remainingMessages !== null ? (
              <>
                <span aria-hidden="true" className="flex-none">
                  ·
                </span>
                <span
                  className={`flex-none tabular-nums ${
                    state.remainingMessages > 0 ? '' : 'font-semibold text-[#fecaca]'
                  }`}
                  title={
                    state.remainingMessages > 0
                      ? t('supportMessagesLeftHint')
                      : t('supportLimitReached')
                  }
                >
                  {state.remainingMessages > 0
                    ? t('supportMessagesLeft', { count: state.remainingMessages })
                    : t('supportDailyLimitReached')}
                </span>
              </>
            ) : null}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('supportClose')}
          className="grid h-9 w-9 flex-none place-items-center rounded-xl text-[#c6e5f4] hover:bg-[#0c5b82] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a557d] motion-safe:transition-colors"
        >
          <FiX aria-hidden="true" className="h-[18px] w-[18px]" />
        </button>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain px-3 py-3">
        {state.historyStatus === 'loading' && state.messages.length === 0 ? (
          <HistorySkeleton />
        ) : null}

        {!state.noticeAccepted ? <SupportNotice onAccept={chat.acceptNotice} /> : null}

        {state.noticeAccepted ? (
          <div>
            <SupportMessageList
              messages={state.messages}
              typing={state.typing}
              error={state.rateLimited ? null : state.error}
              onSuggestion={(text) => {
                void chat.send(text);
              }}
              suggestionTargetId={suggestionTargetId}
              suggestionsDisabled={state.sending || !canComposeSupportMessage(state)}
              onRetry={
                canRetry
                  ? () => {
                      void chat.retry();
                    }
                  : undefined
              }
              retrying={state.sending}
            />

            {state.messages.length === 0 && !state.typing ? (
              <div className="mt-3">
                <Greeting
                  onStarter={(message) => {
                    void chat.send(message);
                  }}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {state.rateLimited ? (
          <div className="mt-3">
            <SupportHandoffCard
              handoff={{
                reason: 'needs_human',
                channels: state.config?.channels ?? [],
              }}
              title={t('supportRateLimited')}
              body={t('supportRateLimitedBody')}
              showReason={false}
            />
          </div>
        ) : null}

        {!state.rateLimited && signIn ? <div className="mt-3"><SupportSignInCard /></div> : null}

        {!state.rateLimited && !signIn && capHandoff ? (
          <div className="mt-3">
            <SupportHandoffCard
              handoff={capHandoff}
              title={capHandoff.reason === 'cap' ? capTitle : undefined}
              titleClassName={capHandoff.reason === 'cap' ? 'text-error' : undefined}
              body={capHandoff.reason === 'cap' ? capBody : undefined}
              showReason={capHandoff.reason !== 'cap'}
              onRetry={
                capHandoff.reason === 'provider_error' && state.lastFailedMessage
                  ? () => {
                      void chat.retry();
                    }
                  : undefined
              }
              retrying={state.sending}
            />
          </div>
        ) : null}
      </div>

      {showComposer ? (
        <form
          onSubmit={onSubmit}
          className="border-t border-[#d7e4ee] bg-white px-3 py-2.5"
        >
          <div className="flex items-end gap-2">
            <label className="sr-only" htmlFor={`${titleId}-input`}>
              {t('supportInputPlaceholder')}
            </label>
            <textarea
              id={`${titleId}-input`}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === 'Enter' &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  submit();
                }
              }}
              rows={1}
              maxLength={1000}
              placeholder={t('supportInputPlaceholder')}
              aria-label={t('supportInputPlaceholder')}
              className="max-h-24 min-h-[42px] flex-1 resize-none rounded-2xl border border-[#c9d9e6] bg-white px-3 py-2.5 text-[13px] leading-relaxed text-ink shadow-sm placeholder:text-subtle focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <button
              type="submit"
              disabled={!draft.trim() || state.sending}
              aria-label={t('supportSend')}
              className="grid h-10 w-10 flex-none place-items-center rounded-full bg-[linear-gradient(135deg,#008ecc,#5b6ff5)] text-white shadow-[0_10px_22px_-10px_rgba(0,142,204,0.95)] ring-1 ring-white/40 hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none motion-safe:transition-[filter,opacity]"
            >
              <FiArrowUp aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.4} />
            </button>
          </div>

          <p className="mt-1 text-center text-[10px] leading-relaxed text-muted">
            {t('supportAiDisclaimer')}
          </p>
        </form>
      ) : null}
    </div>
  );
}
