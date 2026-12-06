/**
 * Admin dashboard activity API.
 *
 * Wraps `GET /admin/dashboard/stats`, which returns aggregate order,
 * quotation-request and requesting-customer counts for a local date range.
 * The server resolves the configured timezone and returns hourly buckets for
 * a single day or daily buckets for a longer range.
 */
import { apiRequest, type ApiResponse } from '../../../api/client';
import { toQueryString } from '../../../api/query';

export type DashboardGranularity = 'hour' | 'day';

export interface DashboardStatsRange {
  from: string;
  to: string;
  timezone: string;
  granularity: DashboardGranularity;
  bucket_count: number;
}

export interface DashboardStatsTotals {
  orders: number;
  quotation_requests: number;
  requesting_customers: number;
}

export interface DashboardStatsPoint {
  date: string;
  hour: number | null;
  orders: number;
  quotation_requests: number;
  requesting_customers: number;
}

export interface AdminDashboardStats {
  range: DashboardStatsRange;
  totals: DashboardStatsTotals;
  series: DashboardStatsPoint[];
}

export interface AdminDashboardCounters {
  date: string;
  timezone: string;
  orders: number;
  quotation_requests: number;
}

export interface DashboardStatsParams {
  from?: string;
  to?: string;
}

export async function getAdminDashboardStats(
  params: DashboardStatsParams = {},
): Promise<ApiResponse<AdminDashboardStats>> {
  const query = toQueryString({
    from: params.from,
    to: params.to,
  });

  return apiRequest<AdminDashboardStats>(`/admin/dashboard/stats${query}`);
}

/** Today's new order and quotation-request totals for the sidebar badges. */
export async function getAdminDashboardCounters(): Promise<
  ApiResponse<AdminDashboardCounters>
> {
  return apiRequest<AdminDashboardCounters>('/admin/dashboard/counters');
}
