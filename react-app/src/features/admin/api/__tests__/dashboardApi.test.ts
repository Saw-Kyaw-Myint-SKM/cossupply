/**
 * Unit tests for the admin dashboard activity API.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

function stubStorage() {
  vi.stubGlobal('localStorage', {
    getItem: () => 'admin-token',
    setItem: () => undefined,
    removeItem: () => undefined,
  });
}

import { getAdminDashboardCounters, getAdminDashboardStats } from '../dashboardApi';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

const sampleStats = {
  range: {
    from: '2026-12-06',
    to: '2026-12-06',
    timezone: 'Asia/Yangon',
    granularity: 'hour',
    bucket_count: 24,
  },
  totals: {
    orders: 3,
    quotation_requests: 5,
    requesting_customers: 4,
  },
  series: [
    {
      date: '2026-12-06',
      hour: 0,
      orders: 1,
      quotation_requests: 2,
      requesting_customers: 1,
    },
  ],
};

beforeEach(() => {
  vi.unstubAllGlobals();
  stubStorage();
});

describe('getAdminDashboardStats', () => {
  it('sends the date range with the admin bearer token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ success: true, data: sampleStats }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const response = await getAdminDashboardStats({
      from: '2026-12-01',
      to: '2026-12-06',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/admin/dashboard/stats?from=2026-12-01&to=2026-12-06'),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer admin-token' }),
      }),
    );
    expect(response.data?.totals.requesting_customers).toBe(4);
    expect(response.data?.range.granularity).toBe('hour');
  });

  it('omits the range so the server can default to today', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ success: true, data: sampleStats }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await getAdminDashboardStats();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/admin/dashboard/stats'),
      expect.anything(),
    );
    expect(fetchMock.mock.calls[0][0]).not.toContain('?');
  });

  it('returns the backend error envelope unchanged', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ success: false, message: 'Forbidden.' }, 403),
      ),
    );

    const response = await getAdminDashboardStats();

    expect(response.success).toBe(false);
    expect(response.status).toBe(403);
    expect(response.message).toBe('Forbidden.');
  });
});

describe('getAdminDashboardCounters', () => {
  it("fetches today's new order and quotation-request totals", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        success: true,
        data: {
          date: '2026-12-06',
          timezone: 'Asia/Yangon',
          orders: 3,
          quotation_requests: 5,
        },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const response = await getAdminDashboardCounters();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/admin/dashboard/counters'),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer admin-token' }),
      }),
    );
    expect(response.data?.orders).toBe(3);
    expect(response.data?.quotation_requests).toBe(5);
  });
});
