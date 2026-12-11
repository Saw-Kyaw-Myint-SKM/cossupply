/**
 * The API client surfaces the server's X-Request-ID so a production failure
 * can be traced in the Laravel log while APP_DEBUG stays off.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../client';

function stubStorage() {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  });
}

function jsonResponse(body: unknown, status: number, requestId?: string): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(requestId ? { 'X-Request-ID': requestId } : {}),
    json: async () => body,
  } as unknown as Response;
}

describe('apiRequest request id tracing', () => {
  beforeEach(() => {
    stubStorage();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('returns the X-Request-ID from a failed response', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse({ message: 'Server Error' }, 500, 'req-abc12345'),
    );

    const result = await apiRequest('/orders');

    expect(result.success).toBe(false);
    expect(result.status).toBe(500);
    expect(result.requestId).toBe('req-abc12345');
  });

  it('omits requestId when the response has no header', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ message: 'Invalid' }, 422));

    const result = await apiRequest('/orders');

    expect(result.requestId).toBeUndefined();
  });

  it('logs a copyable reference for 5xx errors', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse({ message: 'Server Error' }, 500, 'req-abc12345'),
    );

    await apiRequest('/orders');

    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('req-abc12345'));
  });
});
