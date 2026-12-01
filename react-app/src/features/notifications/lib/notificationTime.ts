/**
 * Relative notification time ("3d ago").
 *
 * Relative time reads friendlier in a compact tray and list row, while the
 * absolute timestamp stays available on hover for precision. The labels come
 * from the app catalog because Chrome ships no Burmese relative-time data.
 */
export type NotificationTimeKey =
  | 'timeJustNow'
  | 'timeMinutesAgo'
  | 'timeHoursAgo'
  | 'timeDaysAgo'
  | 'timeWeeksAgo'
  | 'timeMonthsAgo'
  | 'timeYearsAgo';

export function notificationTime(
  value: string,
  locale: 'en' | 'my',
): { key: NotificationTimeKey; count: number; full: string } {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return { key: 'timeJustNow', count: 0, full: '' };
  }

  const full = date.toLocaleString(locale === 'my' ? 'my-MM' : 'en-US');
  const diff = Math.abs(date.getTime() - Date.now());

  if (diff < 60_000) return { key: 'timeJustNow', count: 0, full };
  if (diff < 3_600_000) {
    return { key: 'timeMinutesAgo', count: Math.floor(diff / 60_000), full };
  }
  if (diff < 86_400_000) {
    return { key: 'timeHoursAgo', count: Math.floor(diff / 3_600_000), full };
  }
  if (diff < 604_800_000) {
    return { key: 'timeDaysAgo', count: Math.floor(diff / 86_400_000), full };
  }
  if (diff < 2_592_000_000) {
    return { key: 'timeWeeksAgo', count: Math.floor(diff / 604_800_000), full };
  }
  if (diff < 31_536_000_000) {
    return { key: 'timeMonthsAgo', count: Math.floor(diff / 2_592_000_000), full };
  }

  return { key: 'timeYearsAgo', count: Math.floor(diff / 31_536_000_000), full };
}
