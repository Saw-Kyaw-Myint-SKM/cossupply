/**
 * Admin-only live alert layer.
 *
 * The 60-second notification poller already runs at the app root. This
 * component turns newly-arrived admin notifications into a toast and keeps
 * the browser tab title showing the unread count, so an admin working on any
 * admin page notices customer activity without opening the tray.
 */
import { useEffect, useRef } from 'react';
import { useAuth } from '../../../lib/auth-context';
import { useNotifications } from '../notification-context';
import { useToast } from '../../../components/ui/Toast';

const TOAST_DURATION_MS = 8_000;
const MAX_TOASTS_PER_POLL = 3;

export function AdminNotificationToasts() {
  const { userType } = useAuth();
  const { notifications, unreadCount, hasLoaded } = useNotifications();
  const { showToast } = useToast();

  const initializedRef = useRef(false);
  const lastSeenIdRef = useRef(0);
  const baseTitleRef = useRef<string | null>(null);

  useEffect(() => {
    if (userType !== 'admin') {
      initializedRef.current = false;
      lastSeenIdRef.current = 0;
      return;
    }

    if (!hasLoaded) return;

    // The first batch is the existing backlog: show it in the tray, never as
    // a burst of toasts for work the admin has not seen yet.
    if (!initializedRef.current) {
      lastSeenIdRef.current = notifications[0]?.id ?? 0;
      initializedRef.current = true;
      return;
    }

    const newestId = notifications[0]?.id ?? 0;
    const fresh = notifications
      .filter((notification) => notification.id > lastSeenIdRef.current && !notification.is_read)
      .sort((left, right) => left.id - right.id)
      .slice(-MAX_TOASTS_PER_POLL);

    if (fresh.length > 0) {
      lastSeenIdRef.current = Math.max(
        lastSeenIdRef.current,
        ...fresh.map((notification) => notification.id),
      );

      fresh.forEach((notification) => {
        showToast({
          title: notification.title,
          description: notification.message,
          tone: 'info',
          duration: TOAST_DURATION_MS,
        });
      });
      return;
    }

    lastSeenIdRef.current = Math.max(lastSeenIdRef.current, newestId);
  }, [hasLoaded, notifications, showToast, userType]);

  useEffect(() => {
    if (userType !== 'admin') return;

    const baseTitle = baseTitleRef.current ?? document.title;
    baseTitleRef.current = baseTitle;

    document.title =
      unreadCount > 0
        ? `(${unreadCount > 99 ? '99+' : unreadCount}) ${baseTitle}`
        : baseTitle;

    return () => {
      document.title = baseTitle;
    };
  }, [unreadCount, userType]);

  return null;
}
