/**
 * Admin AI support transcript (Task 17).
 *
 * Read-only transcript plus metadata. Deleting removes the SDK conversation,
 * its messages and the sidecar, and writes an audit entry.
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FiArrowLeft, FiTrash2 } from 'react-icons/fi';
import { useI18n } from '../../../lib/i18n-context';
import { formatLocalDate } from '../../../lib/localization';
import {
  Alert,
  LoadingPanel,
  PageHeader,
  describeLoadError,
  secondaryButtonClass,
  type LoadErrorState,
} from '../../../components/catalog-ui/CatalogUi';
import {
  deleteSupportConversation,
  getSupportConversation,
  type SupportConversationDetail,
} from '../api/supportAdminApi';

export default function AdminSupportConversationDetailPage() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const { locale, t } = useI18n();
  const navigate = useNavigate();

  const [detail, setDetail] = useState<SupportConversationDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadErrorState | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setIsLoading(true);
      setLoadError(null);

      const response = await getSupportConversation(conversationId ?? '');

      if (cancelled) return;

      if (response.success && response.data) {
        setDetail(response.data);
      } else {
        setLoadError(describeLoadError(response, t('aiChatTranscript'), t));
      }

      setIsLoading(false);
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  const remove = async () => {
    if (!window.confirm(t('aiChatDeleteConfirm'))) return;

    setIsDeleting(true);
    setDeleteError(null);

    const response = await deleteSupportConversation(conversationId ?? '');

    setIsDeleting(false);

    if (response.success) {
      navigate('/admin/support');
    } else {
      setDeleteError(response.message ?? t('aiChatDeleteFailed'));
    }
  };

  const conversation = detail?.conversation;

  return (
    <div>
      <PageHeader
        title={t('aiChatTranscript')}
        description={conversation?.conversation_id}
        action={
          <div className="flex flex-wrap gap-2">
            <Link to="/admin/support" className={secondaryButtonClass}>
              <FiArrowLeft aria-hidden="true" className="h-4 w-4" />
              {t('aiChatBack')}
            </Link>
            <button
              type="button"
              onClick={() => void remove()}
              disabled={isDeleting || !conversation}
              className="inline-flex items-center gap-2 rounded-xl border border-error/30 bg-error-soft px-4 py-2 text-sm font-semibold text-error hover:bg-error/10 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <FiTrash2 aria-hidden="true" className="h-4 w-4" />
              {isDeleting ? t('loading') : t('aiChatDelete')}
            </button>
          </div>
        }
      />

      {deleteError ? <Alert tone="error">{deleteError}</Alert> : null}

      {isLoading ? <LoadingPanel label={t('loading')} /> : null}

      {loadError ? <Alert tone="error">{loadError.message}</Alert> : null}

      {!isLoading && conversation ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
          <section className="rounded-2xl border border-rule bg-white p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-ink">{t('aiChatMessages')}</h2>

            {detail.messages.length === 0 ? (
              <p className="mt-3 text-sm text-muted">{t('aiChatNoMessages')}</p>
            ) : (
              <ol className="mt-4 space-y-3">
                {detail.messages.map((message) => (
                  <li
                    key={message.id}
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      message.role === 'user'
                        ? 'ml-auto bg-primary text-white'
                        : 'bg-slate-100 text-ink'
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words">{message.content}</p>
                    <p
                      className={`mt-1 text-[10px] ${
                        message.role === 'user' ? 'text-white/70' : 'text-subtle'
                      }`}
                    >
                      {message.role} · {formatLocalDate(message.created_at, locale, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }) ?? ''}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <aside className="space-y-3">
            <dl className="rounded-2xl border border-rule bg-white p-4 text-sm">
              <div className="flex justify-between gap-3 py-1">
                <dt className="text-muted">{t('aiChatCustomer')}</dt>
                <dd className="text-right font-medium text-ink">
                  {conversation.customer?.name ?? t('aiChatGuest')}
                </dd>
              </div>
              <div className="flex justify-between gap-3 py-1">
                <dt className="text-muted">{t('aiChatMessagesCount')}</dt>
                <dd className="font-medium text-ink">{conversation.message_count}</dd>
              </div>
              <div className="flex justify-between gap-3 py-1">
                <dt className="text-muted">{t('aiChatOutcome')}</dt>
                <dd className="font-medium text-ink">{conversation.last_outcome ?? '—'}</dd>
              </div>
              <div className="flex justify-between gap-3 py-1">
                <dt className="text-muted">{t('aiChatHandoff')}</dt>
                <dd className="font-medium text-ink">
                  {conversation.needs_handoff ? t('aiChatYes') : t('aiChatNo')}
                </dd>
              </div>
              <div className="flex justify-between gap-3 py-1">
                <dt className="text-muted">{t('aiChatIpAddress')}</dt>
                <dd className="font-medium text-ink">{conversation.ip_address ?? '—'}</dd>
              </div>
              <div className="flex justify-between gap-3 py-1">
                <dt className="text-muted">{t('aiChatLastActivity')}</dt>
                <dd className="text-right font-medium text-ink">
                  {formatLocalDate(conversation.last_activity_at, locale, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }) ?? '—'}
                </dd>
              </div>
            </dl>

            <p className="text-xs leading-relaxed text-muted">{t('aiChatDeleteHint')}</p>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
