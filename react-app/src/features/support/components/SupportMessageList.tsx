import { Link } from 'react-router-dom';
import { FiAlertCircle, FiArrowUpRight, FiRefreshCw } from 'react-icons/fi';
import { useI18n, type TranslationKey } from '../../../lib/i18n-context';
import type { SupportErrorCode } from '../api/supportApi';
import type { SupportChatMessage } from '../lib/supportChatState';
import { SupportAvatar } from './SupportAvatar';

interface SupportMessageListProps {
  messages: SupportChatMessage[];
  typing: boolean;
  error: SupportErrorCode | null;
  onRetry?: () => void;
  retrying?: boolean;
  onSuggestion?: (text: string) => void;
  suggestionTargetId?: string | null;
  suggestionsDisabled?: boolean;
}

const ERROR_KEYS: Record<SupportErrorCode, TranslationKey> = {
  invalid_session: 'supportError',
  not_found: 'supportError',
  validation_failed: 'supportValidationError',
  rate_limited: 'supportRateLimited',
  limit_reached: 'supportLimitReached',
  server_error: 'supportServerError',
  network_error: 'supportNetworkError',
};

function ProductChips({ message }: { message: SupportChatMessage }) {
  const { t } = useI18n();
  if (message.products.length === 0) return null;

  return (
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {message.products.map((product) => (
        <li key={product.id}>
          <Link
            to={product.url}
            aria-label={t('supportProductLink', { name: product.name })}
            className="group inline-flex max-w-full items-center gap-1.5 rounded-xl border border-[#dbe7f1] bg-white py-1 pl-1 pr-2 text-[11px] font-medium text-ink shadow-sm hover:border-primary/40 hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 motion-safe:transition-colors"
          >
            <span
              aria-hidden="true"
              className="grid h-5 min-w-5 place-items-center rounded-md bg-primary-light px-1 text-[8px] font-bold tabular-nums text-primary"
            >
              {product.id}
            </span>
            <span className="max-w-[14rem] truncate">{product.name}</span>
            <FiArrowUpRight
              aria-hidden="true"
              className="h-3.5 w-3.5 flex-none text-subtle group-hover:text-primary"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function SuggestionChips({
  suggestions,
  onSelect,
  disabled = false,
}: {
  suggestions: string[];
  onSelect?: (text: string) => void;
  disabled?: boolean;
}) {
  if (!onSelect || suggestions.length === 0) return null;

  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {suggestions.map((suggestion) => (
        <button
          key={suggestion}
          type="button"
          onClick={() => onSelect(suggestion)}
          disabled={disabled}
          className="inline-flex max-w-full items-center rounded-full border border-primary/25 bg-primary-light px-2.5 py-1 text-left text-[11px] font-medium leading-snug text-primary hover:border-primary/50 hover:bg-primary hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 motion-safe:transition-colors"
        >
          {suggestion}
        </button>
      ))}
    </div>
  );
}

export function SupportMessageList({
  messages,
  typing,
  error,
  onRetry,
  retrying = false,
  onSuggestion,
  suggestionTargetId = null,
  suggestionsDisabled = false,
}: SupportMessageListProps) {
  const { t } = useI18n();
  const hasContent = messages.length > 0 || typing || error !== null;
  if (!hasContent) return null;

  return (
    <div
      role="log"
      aria-live="polite"
      aria-relevant="additions text"
      aria-label={t('supportChatLabel')}
      className="space-y-4"
    >
      {messages.map((message) =>
        message.role === 'user' ? (
          <div key={message.id} className="flex justify-end">
            <div className="max-w-[84%] rounded-2xl rounded-br-md bg-gradient-to-br from-primary to-[#58b9ef] px-3.5 py-2.5 text-left text-[13px] leading-relaxed text-white shadow-[0_12px_24px_-16px_rgba(0,142,204,0.85)]">
              <span className="sr-only">{t('supportYou')}: </span>
              <p className="whitespace-pre-wrap break-words">{message.content}</p>
            </div>
          </div>
        ) : (
          <div key={message.id} className="flex items-start gap-2.5">
            <SupportAvatar size="sm" />
            <div className="min-w-0 max-w-[85%]">
              <p className="mb-1 text-[10px] font-semibold text-primary">{t('supportAssistantName')}</p>
              <div className="rounded-2xl rounded-tl-md border border-[#dbe7f1] bg-white px-3.5 py-2.5 text-[13px] leading-relaxed text-ink shadow-sm">
                <p className="whitespace-pre-wrap break-words">{message.content}</p>
                <ProductChips message={message} />
                <SuggestionChips
                  suggestions={message.suggestions}
                  onSelect={message.id === suggestionTargetId ? onSuggestion : undefined}
                  disabled={suggestionsDisabled}
                />
              </div>
            </div>
          </div>
        ),
      )}

      {typing ? (
        <div className="flex items-start gap-2.5" role="status" aria-label={t('supportTyping')}>
          <SupportAvatar size="sm" />
          <div className="max-w-[85%]">
            <p className="mb-1 text-[10px] font-semibold text-primary">{t('supportAssistantName')}</p>
            <div className="flex items-center gap-2 rounded-2xl rounded-tl-md border border-[#dbe7f1] bg-white px-3.5 py-3 shadow-sm">
              <span className="flex items-center gap-1" aria-hidden="true">
                {[0, 1, 2].map((dot) => (
                  <span
                    key={dot}
                    className={`h-1.5 w-1.5 rounded-full bg-primary/70 motion-safe:animate-bounce motion-reduce:animate-none ${
                      dot === 1 ? '[animation-delay:120ms]' : dot === 2 ? '[animation-delay:240ms]' : ''
                    }`}
                  />
                ))}
              </span>
              <span className="text-[10.5px] text-muted">{t('supportTyping')}</span>
            </div>
          </div>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-2xl border border-error/25 bg-error-soft px-3 py-2.5 text-xs text-error shadow-sm"
        >
          <span className="flex min-w-0 items-start gap-2">
            <FiAlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 flex-none" />
            <span className="leading-relaxed">{t(ERROR_KEYS[error])}</span>
          </span>

          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              disabled={retrying}
              className="inline-flex flex-none items-center gap-1 rounded-lg px-1.5 py-1 font-semibold text-error hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-error disabled:cursor-not-allowed disabled:opacity-60"
            >
              <FiRefreshCw
                aria-hidden="true"
                className={`h-3.5 w-3.5 ${retrying ? 'motion-safe:animate-spin' : ''}`}
              />
              {t('supportRetry')}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
