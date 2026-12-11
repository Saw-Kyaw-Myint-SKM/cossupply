import { beforeEach, describe, expect, it, vi } from 'vitest';

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial));

  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  } as Storage;
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

let store: Storage;

beforeEach(() => {
  vi.unstubAllGlobals();
  clearSupportConfigCache();
  store = memoryStorage();
  vi.stubGlobal('localStorage', store);
});

import {
  SUPPORT_TOKEN_STORAGE_KEY,
  clearSupportConfigCache,
  createSession,
  getSupportConfig,
  getSupportHistory,
  readSupportToken,
  sendSupportMessage,
  writeSupportToken,
} from '../supportApi';

describe('getSupportConfig', () => {
  it('unwraps the successful data envelope', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          success: true,
          data: { enabled: true, disabled_reason: null, channels: ['viber', 'email'] },
        }),
      ),
    );

    const result = await getSupportConfig();

    expect(result.ok).toBe(true);
    expect(result.data).toEqual({
      enabled: true,
      disabled_reason: null,
      channels: ['viber', 'email'],
    });
  });

  it('keeps the feature disabled when the config says so', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          success: true,
          data: { enabled: false, disabled_reason: 'maintenance', channels: [] },
        }),
      ),
    );

    const result = await getSupportConfig();

    expect(result.data?.enabled).toBe(false);
    expect(result.data?.disabled_reason).toBe('maintenance');
  });

  it('shares one request between concurrent and cached reads', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        success: true,
        data: { enabled: true, disabled_reason: null, channels: [] },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const [first, second] = await Promise.all([getSupportConfig(), getSupportConfig()]);
    const third = await getSupportConfig();

    expect(first.ok && second.ok && third.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('createSession', () => {
  it('creates a visitor bound to the UI locale and stores the raw token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        success: true,
        data: { session_token: 'visitor-token', rotated: false },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await createSession('my');

    expect(result.data?.session_token).toBe('visitor-token');
    expect(readSupportToken(store)).toBe('visitor-token');
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ locale: 'my' });
  });
});

describe('sendSupportMessage', () => {
  it('sends the UI locale with the message', async () => {
    writeSupportToken('token-1', store);
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        success: true,
        data: {
          conversation_id: 'conv-1',
          outcome: 'answer',
          answer: 'Yes.',
          products: [],
          handoff: null,
          remaining_messages: 29,
        },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await sendSupportMessage({
      message: 'A4 ရှိလား?',
      clientMessageId: 'client-1',
      locale: 'my',
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({ locale: 'my' });
  });

  it('sends the allow-listed page context with the message', async () => {
    writeSupportToken('token-1', store);
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        success: true,
        data: {
          conversation_id: 'conv-1',
          outcome: 'answer',
          answer: 'You can order this product.',
          products: [],
          handoff: null,
          remaining_messages: 29,
        },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await sendSupportMessage({
      message: 'How do I order this?',
      clientMessageId: 'client-1',
      page: { key: 'product_detail', entity_id: 12 },
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({
      page: { key: 'product_detail', entity_id: 12 },
    });
  });

  it('sends the visitor token and rotates it when the server returns a new one', async () => {
    writeSupportToken('old-token', store);
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        success: true,
        data: {
          session_token: 'rotated-token',
          conversation_id: 'conv-1',
          outcome: 'answer',
          answer: 'A4 paper is available.',
          products: [{ id: 12, name: 'A4 copy paper', url: '/products/12' }],
          handoff: null,
          remaining_messages: 27,
        },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await sendSupportMessage({
      message: 'Do you have A4 paper?',
      clientMessageId: 'client-1',
    });

    expect(result.ok).toBe(true);
    expect(result.data?.answer).toBe('A4 paper is available.');
    expect(result.data?.products[0].url).toBe('/products/12');
    expect(readSupportToken(store)).toBe('rotated-token');
    expect(store.getItem(SUPPORT_TOKEN_STORAGE_KEY)).toBe('rotated-token');

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['X-Support-Token']).toBe('old-token');
    expect(JSON.parse(String(init.body))).toEqual({
      message: 'Do you have A4 paper?',
      client_message_id: 'client-1',
    });
  });

  it('normalizes and caps suggestion chips', async () => {
    writeSupportToken('token-1', store);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          success: true,
          data: {
            conversation_id: 'conv-1',
            outcome: 'answer',
            answer: 'Which kind?',
            suggestions: ['  Delivery fee  ', 'Quotation', 'delivery fee', '', 7, 'Order', 'Extra'],
            products: [],
            handoff: null,
            remaining_messages: 26,
          },
        }),
      ),
    );

    const result = await sendSupportMessage({
      message: 'ဘလိုပို့လည်း',
      clientMessageId: 'client-2',
    });

    expect(result.data?.suggestions).toEqual(['Delivery fee', 'Quotation', 'Order', 'Extra']);
  });

  it('drops a rejected session token on 401', async () => {
    writeSupportToken('stale-token', store);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ success: false, error: 'invalid_session' }, 401),
      ),
    );

    const result = await sendSupportMessage({ message: 'Hello', clientMessageId: 'c-1' });

    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('invalid_session');
    expect(readSupportToken(store)).toBeNull();
  });

  it('maps the limit contract reason and retry-after', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          { success: false, error: 'limit_reached', reason: 'budget' },
          429,
        ),
      ),
    );

    const budget = await sendSupportMessage({ message: 'Hello', clientMessageId: 'c-1' });
    expect(budget.error).toMatchObject({
      code: 'limit_reached',
      reason: 'budget',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ success: false, error: 'rate_limited', retry_after: 60 }, 429),
      ),
    );

    const throttled = await sendSupportMessage({ message: 'Hello', clientMessageId: 'c-2' });
    expect(throttled.error).toMatchObject({
      code: 'rate_limited',
      retryAfter: 60,
    });
  });

  it('maps 404, 422 and 500 without exposing server text', async () => {
    const cases: Array<[number, unknown, string]> = [
      [404, { success: false, error: 'not_found' }, 'not_found'],
      [422, { success: false, error: 'validation_failed' }, 'validation_failed'],
      [500, { success: false, error: 'server_error' }, 'server_error'],
    ];

    for (const [status, body, code] of cases) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(body, status)));
      const result = await sendSupportMessage({ message: 'x', clientMessageId: `c-${status}` });
      expect(result.error?.code).toBe(code);
    }
  });
});

describe('getSupportHistory', () => {
  it('persists a rotated session token returned by history', async () => {
    writeSupportToken('old-token', store);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          success: true,
          data: {
            messages: [],
            session_token: 'new-history-token',
          },
        }),
      ),
    );

    await getSupportHistory();

    expect(readSupportToken(store)).toBe('new-history-token');
  });

  it('normalizes a message array and keeps the remaining count', async () => {
    writeSupportToken('token-1', store);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          success: true,
          data: {
            messages: [
              { role: 'user', content: 'Do you have A4 paper?' },
              {
                role: 'assistant',
                content: 'Yes.',
                products: [{ id: 12, name: 'A4 copy paper', url: '/products/12' }],
                outcome: 'answer',
              },
            ],
            remaining_messages: 28,
          },
        }),
      ),
    );

    const result = await getSupportHistory();

    expect(result.data?.messages).toHaveLength(2);
    expect(result.data?.messages[1].products?.[0].url).toBe('/products/12');
    expect(result.data?.remaining_messages).toBe(28);
  });
});
