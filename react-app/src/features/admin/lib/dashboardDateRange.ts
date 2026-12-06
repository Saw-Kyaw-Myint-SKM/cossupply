/**
 * Date-range helpers for the admin dashboard activity section.
 *
 * Dates are passed to the API as date-only strings (`YYYY-MM-DD`). Day math is
 * done in UTC so it never shifts across a local daylight-saving boundary.
 */

export type DashboardPreset = 'today' | '7d' | '30d' | 'custom';

export const MAX_DASHBOARD_RANGE_DAYS = 366;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function toIsoDate(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;

  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));

  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() + 1 !== Number(month) ||
    date.getUTCDate() !== Number(day)
  ) {
    return null;
  }

  return date;
}

export function isValidIsoDate(value: string): boolean {
  return parseIsoDate(value) !== null;
}

/**
 * Today in the given IANA timezone, or in the browser's local timezone when
 * no timezone is supplied.
 */
export function todayIsoDate(timeZone?: string): string {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(new Date());

      const part = (type: string) => parts.find((item) => item.type === type)?.value;
      const year = part('year');
      const month = part('month');
      const day = part('day');

      if (year && month && day) {
        return `${year}-${month}-${day}`;
      }
    } catch {
      // Fall through to the browser's local date.
    }
  }

  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function shiftIsoDate(value: string, days: number): string {
  const date = parseIsoDate(value);
  if (!date) return value;

  date.setUTCDate(date.getUTCDate() + days);
  return toIsoDate(date);
}

/** Inclusive number of calendar days between two ISO dates. */
export function rangeDayCount(from: string, to: string): number {
  const start = parseIsoDate(from);
  const end = parseIsoDate(to);

  if (!start || !end) return 0;

  return Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
}

export function presetRange(
  preset: Exclude<DashboardPreset, 'custom'>,
  anchor: string,
): { from: string; to: string } {
  switch (preset) {
    case '7d':
      return { from: shiftIsoDate(anchor, -6), to: anchor };
    case '30d':
      return { from: shiftIsoDate(anchor, -29), to: anchor };
    case 'today':
    default:
      return { from: anchor, to: anchor };
  }
}

export type DashboardRangeError = 'invalid' | 'too_long' | null;

export function validateDashboardRange(from: string, to: string): DashboardRangeError {
  if (!isValidIsoDate(from) || !isValidIsoDate(to)) return 'invalid';

  const days = rangeDayCount(from, to);
  if (days < 1) return 'invalid';
  if (days > MAX_DASHBOARD_RANGE_DAYS) return 'too_long';

  return null;
}
