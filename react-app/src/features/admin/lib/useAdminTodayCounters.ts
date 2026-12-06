import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getAdminDashboardCounters,
  type AdminDashboardCounters,
} from '../api/dashboardApi';

/** Match the notification poller's documented cadence. */
const POLL_MS = 60_000;

/**
 * Today's new order/quotation-request counters for the admin sidebar.
 *
 * Refetches on navigation (`refreshKey`), every minute, on tab visibility and
 * when the window regains focus so the badges track incoming work.
 */
export function useAdminTodayCounters(refreshKey?: string): AdminDashboardCounters | null {
  const [counters, setCounters] = useState<AdminDashboardCounters | null>(null);
  const activeRef = useRef(true);

  const load = useCallback(async () => {
    const response = await getAdminDashboardCounters();

    if (!activeRef.current) return;

    if (response.success && response.data) {
      setCounters(response.data);
    }
  }, []);

  useEffect(() => {
    activeRef.current = true;
    void load();

    const intervalId = window.setInterval(() => {
      void load();
    }, POLL_MS);

    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void load();
      }
    };

    const onFocus = () => {
      void load();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocus);

    return () => {
      activeRef.current = false;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
    };
  }, [load, refreshKey]);

  return counters;
}
