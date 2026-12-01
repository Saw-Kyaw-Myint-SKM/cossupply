/**
 * One notification row in the notification center.
 *
 * Unread state is a thin cyan rail plus a barely-there tint (the same language
 * as the header tray) instead of a full amber row, so a long list of new
 * events still scans calmly. The type icon and category label replace the raw
 * server type, which often repeats the title. Messages are shown in full: the
 * page is the place to read the whole event, not a preview tray.
 */
import { Link } from 'react-router-dom';
import { FiCheck, FiExternalLink, FiLoader, FiTrash2 } from 'react-icons/fi';
import { useI18n } from '../../../lib/i18n-context';
import type { AppNotification } from '../api/notificationsApi';
import { notificationTime } from '../lib/notificationTime';
import { notificationVisual } from '../lib/notificationVisual';

const iconButtonClass =
  'inline-flex h-6 w-6 items-center justify-center rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 motion-safe:transition-colors disabled:pointer-events-none disabled:opacity-50';

export default function NotificationRow({
  notification,
  href,
  onMarkRead,
  onDelete,
  isDeleting = false,
  isSelected,
  onToggleSelected,
}: {
  notification: AppNotification;
  /** Role-aware destination; null when the event has no record to open. */
  href: string | null;
  onMarkRead: (notification: AppNotification) => void;
  onDelete: (notification: AppNotification) => void;
  isDeleting?: boolean;
  isSelected: boolean;
  onToggleSelected: (notification: AppNotification) => void;
}) {
  const { t, locale } = useI18n();
  const { Icon, chipClass, labelClass, categoryKey } = notificationVisual(notification.type);
  const time = notificationTime(notification.created_at, locale);
  const isRead = notification.is_read;

  return (
    <li
      className={`relative flex gap-3 px-4 py-3.5 sm:px-5 ${
        isRead ? 'bg-plate' : 'bg-primary/[0.04]'
      }`}
    >
      {!isRead ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-primary"
        />
      ) : null}

      <input
        type="checkbox"
        checked={isSelected}
        onChange={() => onToggleSelected(notification)}
        aria-label={t('selectNotification', { title: notification.title })}
        className="mt-1.5 h-4 w-4 flex-none cursor-pointer rounded border-gray-300 accent-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
      />

      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-9 w-9 flex-none items-center justify-center rounded-xl ring-1 ring-inset ${chipClass}`}
      >
        <Icon className="h-4 w-4" />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <h2
            title={notification.title}
            className={`truncate text-sm ${
              isRead ? 'font-medium text-ink/80' : 'font-semibold text-ink'
            }`}
          >
            {notification.title}
          </h2>
          <time
            dateTime={notification.created_at}
            title={time.full}
            className="flex-none text-[11px] font-medium text-subtle"
          >
            {t(time.key, { count: time.count })}
          </time>
        </div>

        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-gray-600">
          {notification.message}
        </p>

        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
          <span className={`font-semibold ${labelClass}`}>{t(categoryKey)}</span>

          {href ? (
            <>
              <span aria-hidden="true" className="h-0.5 w-0.5 rounded-full bg-gray-300" />
              <Link
                to={href}
                onClick={() => {
                  if (!isRead) onMarkRead(notification);
                }}
                className="inline-flex items-center gap-1 rounded font-semibold text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
              >
                {t('open')}
                <FiExternalLink aria-hidden="true" className="h-3 w-3" />
              </Link>
            </>
          ) : null}

          <div className="ml-auto flex items-center gap-1">
            {!isRead ? (
              <button
                type="button"
                onClick={() => onMarkRead(notification)}
                aria-label={t('markRead')}
                title={t('markRead')}
                className={`${iconButtonClass} text-primary hover:bg-primary-light`}
              >
                <FiCheck aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => onDelete(notification)}
              disabled={isDeleting}
              aria-label={t('deleteNotification')}
              title={t('deleteNotification')}
              className={`${iconButtonClass} text-muted hover:bg-error-soft hover:text-error`}
            >
              {isDeleting ? (
                <FiLoader
                  aria-hidden="true"
                  className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
                />
              ) : (
                <FiTrash2 aria-hidden="true" className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}
