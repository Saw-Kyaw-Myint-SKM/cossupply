/**
 * Notification center (Task 11) for Customers and Admins.
 *
 * One vertical flow: page intro, a compact All / Unread filter with the
 * mark-all action, then a single card of notification rows. The row design is
 * shared with the header tray (icon, tint, category) so the two surfaces read
 * as one system. The list loads one server page at a time and appends it as
 * the reader scrolls, with an optional unread filter; the unread badge stays
 * in sync through the app-root provider.
 */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiBell, FiCheck, FiTrash2 } from 'react-icons/fi';
import {
  Alert,
  describeCustomerLoadError,
  linkClass,
  secondaryButtonClass,
  type LoadErrorState,
} from '../../../components/catalog-ui/CatalogUi';
import type { PaginationMeta } from '../../../api/query';
import { useI18n } from '../../../lib/i18n-context';
import { useAuth } from '../../../lib/auth-context';
import {
  deleteNotification,
  deleteNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notificationHref,
  type AppNotification,
} from '../api/notificationsApi';
import { useNotifications } from '../notification-context';
import NotificationRow from '../components/NotificationRow';

const PER_PAGE = 15;

const pillClass =
  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-safe:transition-colors';

/** Row-shaped skeletons keep the card height stable while the page loads. */
function NotificationListSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="divide-y divide-rule">
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="flex gap-3 px-4 py-3.5 sm:px-5">
          <span className="h-9 w-9 flex-none animate-pulse rounded-xl bg-gray-100 motion-reduce:animate-none" />
          <span className="min-w-0 flex-1 space-y-2 py-0.5">
            <span className="flex items-center justify-between gap-3">
              <span className="block h-3.5 w-40 max-w-[50%] animate-pulse rounded bg-gray-200 motion-reduce:animate-none" />
              <span className="block h-2.5 w-10 animate-pulse rounded bg-gray-100 motion-reduce:animate-none" />
            </span>
            <span className="block h-3 w-full max-w-md animate-pulse rounded bg-gray-100 motion-reduce:animate-none" />
            <span className="block h-2.5 w-24 animate-pulse rounded bg-gray-100 motion-reduce:animate-none" />
          </span>
        </div>
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}

export default function NotificationsPage() {
  const { userType } = useAuth();
  const { refresh, unreadCount } = useNotifications();
  const { t } = useI18n();

  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadErrorState | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isDeletingSelected, setIsDeletingSelected] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const loadingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const isFirstPage = page === 1;

    const load = async () => {
      loadingRef.current = true;
      setIsLoading(true);
      setLoadMoreError(null);

      if (isFirstPage) {
        setLoadError(null);
      }

      const response = await listNotifications({
        page,
        per_page: PER_PAGE,
        unread: unreadOnly,
      });

      if (cancelled) return;

      if (response.success && response.data) {
        const nextPage = response.data.notifications;

        // First-page reads replace the list (including after a filter
        // change); later pages append without duplicating a row.
        setItems((current) => {
          if (isFirstPage || current === null) return nextPage;

          const visible = new Set(current.map((item) => item.id));
          const appended = nextPage.filter((item) => !visible.has(item.id));

          return appended.length === 0 ? current : [...current, ...appended];
        });
        setMeta(response.data.meta);
      } else if (isFirstPage) {
        setLoadError(describeCustomerLoadError(response, 'your notifications'));
      } else {
        setLoadMoreError(
          describeCustomerLoadError(response, 'your notifications').message,
        );
      }

      setIsLoading(false);
      loadingRef.current = false;
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [page, unreadOnly, reloadToken]);

  const hasMore = meta !== null && meta.current_page < meta.last_page;

  // Load the next page just before the reader reaches the end of the list.
  useEffect(() => {
    if (!hasMore || isLoading || loadMoreError !== null) return;

    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!loadingRef.current && entries.some((entry) => entry.isIntersecting)) {
          setPage((current) => current + 1);
        }
      },
      { rootMargin: '400px 0px' },
    );

    observer.observe(sentinel);

    return () => observer.disconnect();
  }, [hasMore, isLoading, loadMoreError]);

  const itemIds = items?.map((item) => item.id) ?? [];
  const allSelected = itemIds.length > 0 && itemIds.every((id) => selectedIds.has(id));
  const someSelected = selectedIds.size > 0;

  // Native checkboxes can show the "some selected" dash, which React cannot
  // set through a prop.
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected && !allSelected;
    }
  }, [someSelected, allSelected]);

  // Drop selections for rows that left the screen after a filter change,
  // page change, or refetch.
  useEffect(() => {
    setSelectedIds((current) => {
      if (current.size === 0 || !items) return current;

      const visible = new Set(items.map((item) => item.id));
      const next = new Set([...current].filter((id) => visible.has(id)));

      return next.size === current.size ? current : next;
    });
  }, [items]);

  const markOne = async (notification: AppNotification) => {
    if (notification.is_read) return;

    // Flip the row immediately; the refetch below only reconciles counts.
    setItems((current) =>
      current
        ? current.map((item) =>
            item.id === notification.id
              ? { ...item, is_read: true, read_at: new Date().toISOString() }
              : item,
          )
        : current,
    );

    const response = await markNotificationRead(notification.id);

    if (!response.success) {
      setItems((current) =>
        current
          ? current.map((item) =>
              item.id === notification.id
                ? { ...item, is_read: false, read_at: null }
                : item,
            )
          : current,
      );
      setActionError(response.message ?? t('notificationMarkReadError'));
      return;
    }

    setActionError(null);
    void refresh();

    // A row that no longer matches the unread filter leaves the list; the
    // sentinel below fills the space from the next server page if one exists.
    if (unreadOnly) {
      setItems((current) =>
        current ? current.filter((item) => item.id !== notification.id) : current,
      );
      setSelectedIds((current) => {
        if (!current.has(notification.id)) return current;

        const next = new Set(current);
        next.delete(notification.id);
        return next;
      });
    }
  };

  const markAll = async () => {
    setIsMarkingAll(true);
    const response = await markAllNotificationsRead();
    setIsMarkingAll(false);

    if (!response.success) {
      setActionError(response.message ?? t('notificationMarkAllReadError'));
      return;
    }

    setActionError(null);
    void refresh();

    if (unreadOnly) {
      setItems([]);
      setMeta(null);
      setSelectedIds(new Set());
    } else {
      setItems((current) =>
        current
          ? current.map((item) => ({
              ...item,
              is_read: true,
              read_at: item.read_at ?? new Date().toISOString(),
            }))
          : current,
      );
    }
  };

  const deleteOne = async (notification: AppNotification) => {
    setDeletingId(notification.id);
    const response = await deleteNotification(notification.id);
    setDeletingId(null);

    if (!response.success) {
      setActionError(response.message ?? t('notificationDeleteError'));
      return;
    }

    setActionError(null);

    // Remove the row immediately; the bell's recent list refreshes and the
    // sentinel pulls the next page if the reader deletes the last visible row.
    setItems((current) =>
      current ? current.filter((item) => item.id !== notification.id) : current,
    );
    setSelectedIds((current) => {
      if (!current.has(notification.id)) return current;

      const next = new Set(current);
      next.delete(notification.id);
      return next;
    });
    void refresh();
  };

  const toggleSelected = (notification: AppNotification) => {
    setSelectedIds((current) => {
      const next = new Set(current);

      if (next.has(notification.id)) next.delete(notification.id);
      else next.add(notification.id);

      return next;
    });
  };

  const toggleAll = () => {
    setSelectedIds(allSelected ? new Set() : new Set(itemIds));
  };

  const deleteSelected = async () => {
    if (selectedIds.size === 0) return;

    const ids = new Set(selectedIds);
    setIsDeletingSelected(true);
    const response = await deleteNotifications([...ids]);
    setIsDeletingSelected(false);

    if (!response.success) {
      setActionError(response.message ?? t('notificationBulkDeleteError'));
      return;
    }

    setActionError(null);

    setItems((current) =>
      current ? current.filter((item) => !ids.has(item.id)) : current,
    );
    setSelectedIds(new Set());
    void refresh();
  };

  const changeFilter = (nextUnreadOnly: boolean) => {
    if (nextUnreadOnly === unreadOnly) return;

    setUnreadOnly(nextUnreadOnly);
    setPage(1);
    setItems(null);
    setMeta(null);
    setLoadError(null);
    setLoadMoreError(null);
    setSelectedIds(new Set());
  };

  const retryLoad = () => {
    setItems(null);
    setMeta(null);
    setLoadError(null);
    setLoadMoreError(null);
    setPage(1);
    setReloadToken((token) => token + 1);
  };

  const retryLoadMore = () => {
    setLoadMoreError(null);
    setReloadToken((token) => token + 1);
  };

  const showSkeleton = isLoading && items === null;
  const isEmpty =
    !showSkeleton && !loadError && items !== null && items.length === 0 && !hasMore;
  const hasItems = items !== null && items.length > 0;

  return (
    <div>
      <header className="border-b border-rule pb-4">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">
              {t('notifications')}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {t(userType === 'admin' ? 'adminNotificationUpdates' : 'notificationUpdates')}
            </p>
          </div>
          {unreadCount > 0 ? (
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-primary" />
              {t('unreadCount', { count: unreadCount })}
            </p>
          ) : null}
        </div>
      </header>

      <div className="sticky top-16 z-20 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rule bg-white/90 p-2 shadow-sm backdrop-blur-xl">
        <div
          role="group"
          aria-label={t('show')}
          className="inline-flex rounded-xl border border-rule bg-plate p-1 shadow-sm"
        >
          <button
            type="button"
            aria-pressed={!unreadOnly}
            onClick={() => changeFilter(false)}
            className={`${pillClass} ${
              unreadOnly
                ? 'text-muted hover:bg-white hover:text-ink'
                : 'bg-primary text-white shadow-sm'
            }`}
          >
            {t('notificationAll')}
          </button>
          <button
            type="button"
            aria-pressed={unreadOnly}
            onClick={() => changeFilter(true)}
            className={`${pillClass} ${
              unreadOnly
                ? 'bg-primary text-white shadow-sm'
                : 'text-muted hover:bg-white hover:text-ink'
            }`}
          >
            {t('unread')}
            {unreadCount > 0 ? (
              <span
                className={`inline-flex min-w-[1.25rem] items-center justify-center rounded-full px-1 text-[11px] font-bold ${
                  unreadOnly ? 'bg-white/20 text-white' : 'bg-primary/10 text-primary'
                }`}
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            ) : null}
          </button>
        </div>

        {unreadCount > 0 ? (
          <button
            type="button"
            onClick={() => void markAll()}
            disabled={isMarkingAll}
            className={`${secondaryButtonClass} w-full sm:w-auto`}
          >
            <FiCheck aria-hidden="true" className="mr-1 h-4 w-4" />
            {isMarkingAll ? t('marking') : t('markAllRead')}
          </button>
        ) : null}
      </div>

      {actionError ? (
        <div className="mt-4">
          <Alert>{actionError}</Alert>
        </div>
      ) : null}

      {loadError ? (
        <div className="mt-4">
          <Alert>
            <p>{loadError.message}</p>
            {loadError.needsLogin ? (
              <Link
                to={userType === 'admin' ? '/admin/login' : '/login'}
                className={`${linkClass} mt-2`}
              >
                {t('signIn')}
              </Link>
            ) : (
              <button
                type="button"
                onClick={retryLoad}
                className={`${secondaryButtonClass} mt-3`}
              >
                {t('tryAgain')}
              </button>
            )}
          </Alert>
        </div>
      ) : null}

      <section
        aria-busy={isLoading}
        aria-label={t('notifications')}
        className="mt-4 overflow-hidden rounded-2xl border border-rule bg-plate shadow-sm"
      >
        {showSkeleton ? <NotificationListSkeleton label={t('loadingNotifications')} /> : null}

        {isEmpty ? (
          <div className="px-6 py-12 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-light text-primary ring-1 ring-inset ring-primary/15">
              <FiBell aria-hidden="true" className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-ink">{t('allCaughtUp')}</p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">
              {unreadOnly
                ? t('notificationsRead')
                : t(
                    userType === 'admin'
                      ? 'adminNotificationEmptyHint'
                      : 'notificationEmptyHint',
                  )}
            </p>
          </div>
        ) : null}

        {hasItems ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-paper/60 px-4 py-2 sm:px-5">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-muted">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  aria-label={t('selectAll')}
                  className="h-4 w-4 cursor-pointer rounded border-gray-300 accent-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
                />
                {someSelected ? t('selectedCount', { count: selectedIds.size }) : t('selectAll')}
              </label>

              {someSelected ? (
                <button
                  type="button"
                  onClick={() => void deleteSelected()}
                  disabled={isDeletingSelected}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-error hover:bg-error-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-error focus-visible:ring-offset-1 disabled:opacity-50 motion-safe:transition-colors"
                >
                  <FiTrash2 aria-hidden="true" className="h-3.5 w-3.5" />
                  {isDeletingSelected ? t('deleting') : t('deleteSelected')}
                </button>
              ) : null}
            </div>

            <ul className="divide-y divide-rule">
              {items.map((notification) => (
                <NotificationRow
                  key={notification.id}
                  notification={notification}
                  href={notificationHref(notification, userType)}
                  onMarkRead={(row) => void markOne(row)}
                  onDelete={(row) => void deleteOne(row)}
                  isDeleting={deletingId === notification.id}
                  isSelected={selectedIds.has(notification.id)}
                  onToggleSelected={toggleSelected}
                />
              ))}
            </ul>
          </>
        ) : null}

        <div ref={sentinelRef} aria-live="polite" className="px-4 py-4 sm:px-5">
          {loadMoreError ? (
            <div className="flex flex-col items-center gap-2 text-center">
              <p className="text-xs text-red-700">{loadMoreError}</p>
              <button
                type="button"
                onClick={retryLoadMore}
                className="rounded text-xs font-semibold text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {t('tryAgain')}
              </button>
            </div>
          ) : hasMore ? (
            <p className="flex items-center justify-center gap-2 text-xs text-muted" role="status">
              {isLoading ? (
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary/30 border-t-primary motion-reduce:animate-none"
                />
              ) : null}
              {t('loadingNotifications')}
            </p>
          ) : hasItems ? (
            <p className="text-center text-xs text-subtle">{t('endOfNotifications')}</p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
