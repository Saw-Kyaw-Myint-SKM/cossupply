import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_DASHBOARD_RANGE_DAYS,
  isValidIsoDate,
  presetRange,
  rangeDayCount,
  shiftIsoDate,
  todayIsoDate,
  validateDashboardRange,
} from '../dashboardDateRange';

afterEach(() => {
  vi.useRealTimers();
});

describe('dashboardDateRange', () => {
  it('resolves today in the configured timezone', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T18:00:00Z'));

    // 18:00 UTC is already 00:30 on 7 Dec in Yangon.
    expect(todayIsoDate('Asia/Yangon')).toBe('2026-12-07');
    expect(todayIsoDate('UTC')).toBe('2026-12-06');
  });

  it('shifts date-only values without timezone drift', () => {
    expect(shiftIsoDate('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftIsoDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftIsoDate('2024-02-28', 1)).toBe('2024-02-29');
  });

  it('builds inclusive preset ranges', () => {
    expect(presetRange('today', '2026-12-06')).toEqual({
      from: '2026-12-06',
      to: '2026-12-06',
    });
    expect(presetRange('7d', '2026-12-06')).toEqual({
      from: '2026-11-30',
      to: '2026-12-06',
    });
    expect(presetRange('30d', '2026-12-06')).toEqual({
      from: '2026-11-07',
      to: '2026-12-06',
    });
  });

  it('counts range days inclusively', () => {
    expect(rangeDayCount('2026-12-06', '2026-12-06')).toBe(1);
    expect(rangeDayCount('2026-12-01', '2026-12-06')).toBe(6);
    expect(rangeDayCount('2026-12-06', '2026-12-01')).toBe(-4);
  });

  it('rejects impossible calendar dates', () => {
    expect(isValidIsoDate('2026-12-06')).toBe(true);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('06/12/2026')).toBe(false);
  });

  it('validates order, length and the maximum range', () => {
    expect(validateDashboardRange('2026-12-01', '2026-12-06')).toBeNull();
    expect(validateDashboardRange('2026-12-06', '2026-12-01')).toBe('invalid');
    expect(validateDashboardRange('2026-02-30', '2026-03-01')).toBe('invalid');

    expect(
      validateDashboardRange('2025-01-01', '2026-01-01'),
    ).toBeNull();
    expect(
      validateDashboardRange('2025-01-01', '2026-01-02'),
    ).toBe('too_long');
    expect(MAX_DASHBOARD_RANGE_DAYS).toBe(366);
  });
});
