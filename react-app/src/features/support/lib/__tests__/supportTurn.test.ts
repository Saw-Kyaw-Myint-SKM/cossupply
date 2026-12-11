import { describe, expect, it, vi } from 'vitest';
import type {
  SupportApiError,
  SupportApiResult,
  SupportMessageResponse,
  SupportSessionResponse,
} from '../../api/supportApi';
import type { SupportConfig } from '../../api/supportApi';
import { createInitialSupportChatState, type SupportChatAction, type SupportChatState } from '../supportChatState';
import { sendSupportTurn, startNewSupportChat, type SupportTurnDeps } from '../supportTurn';

const config: SupportConfig = {
  enabled: true,
  disabled_reason: null,
  channels: ['viber', 'email'],
};

function state(overrides: Partial<SupportChatState> = {}): SupportChatState {
  return {
    ...createInitialSupportChatState(true),
    config,
    configStatus: 'ready',
    ...overrides,
  };
}

function ok<T>(data: T): SupportApiResult<T> {
  return { ok: true, data, error: null };
}

function fail<T>(error: SupportApiError): SupportApiResult<T> {
  return { ok: false, data: null, error };
}

const session: SupportSessionResponse = {
  session_token: 'session-token',
  conversation_id: 'conv-1',
  remaining_messages: 30,
};

function response(overrides: Partial<SupportMessageResponse> = {}): SupportMessageResponse {
  return {
    session_token: null,
    conversation_id: 'conv-1',
    outcome: 'answer',
    answer: 'Yes, A4 paper is in stock.',
    suggestions: [],
    products: [],
    handoff: null,
    remaining_messages: 27,
    ...overrides,
  };
}

function deps(overrides: Partial<SupportTurnDeps> = {}): SupportTurnDeps {
  return {
    createSession: vi.fn(async () => ok(session)),
    sendMessage: vi.fn(async () => ok(response())),
    startNewConversation: vi.fn(async () => ok(session)),
    locale: 'en',
    readToken: () => 'token-1',
    ...overrides,
  };
}

describe('sendSupportTurn', () => {
  it('does nothing while the notice gate blocks the composer', async () => {
    const dispatch = vi.fn<(action: SupportChatAction) => void>();
    const dependencies = deps();

    const attempted = await sendSupportTurn(
      state({ noticeAccepted: false }),
      'Hello',
      dependencies,
      dispatch,
    );

    expect(attempted).toBe(false);
    expect(dependencies.sendMessage).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('creates a session first when no visitor token is stored', async () => {
    const dispatch = vi.fn<(action: SupportChatAction) => void>();
    const dependencies = deps({ readToken: () => null });

    await sendSupportTurn(state(), 'Do you have A4 paper?', dependencies, dispatch);

    expect(dependencies.createSession).toHaveBeenCalledTimes(1);
    expect(dependencies.sendMessage).toHaveBeenCalledTimes(1);
    expect(dispatch.mock.calls[0][0]).toMatchObject({ type: 'send/start' });
  });

  it('forwards the allow-listed page context with the message', async () => {
    const dispatch = vi.fn<(action: SupportChatAction) => void>();
    const dependencies = deps({
      page: { key: 'product_detail', entity_id: 12 },
    });

    await sendSupportTurn(state(), 'How do I order this?', dependencies, dispatch);

    expect(dependencies.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        page: { key: 'product_detail', entity_id: 12 },
      }),
    );
  });

  it('sends the message and appends the assistant reply', async () => {
    const dispatch = vi.fn<(action: SupportChatAction) => void>();
    const dependencies = deps();

    await sendSupportTurn(state(), 'Do you have A4 paper?', dependencies, dispatch);

    expect(dependencies.sendMessage).toHaveBeenCalledWith({
      message: 'Do you have A4 paper?',
      clientMessageId: expect.any(String),
      locale: 'en',
    });

    const success = dispatch.mock.calls[1][0];
    expect(success.type).toBe('send/success');
    if (success.type === 'send/success') {
      expect(success.message).toMatchObject({ role: 'assistant', content: 'Yes, A4 paper is in stock.' });
      expect(success.remainingMessages).toBe(27);
      expect(success.rotateHistory).toBe(false);
    }
  });

  it('rotates the visitor token after a 401 and resends once', async () => {
    const dispatch = vi.fn<(action: SupportChatAction) => void>();
    const sendMessage = vi
      .fn()
      .mockResolvedValueOnce(fail<SupportMessageResponse>({ code: 'invalid_session', status: 401 }))
      .mockResolvedValueOnce(ok(response({ session_token: 'rotated' })));
    const dependencies = deps({ sendMessage });

    await sendSupportTurn(state(), 'My quotation?', dependencies, dispatch);

    expect(dependencies.createSession).toHaveBeenCalledTimes(1);
    expect(sendMessage).toHaveBeenCalledTimes(2);

    const success = dispatch.mock.calls[dispatch.mock.calls.length - 1][0];
    expect(success.type).toBe('send/success');
    if (success.type === 'send/success') {
      expect(success.rotateHistory).toBe(true);
    }
  });

  it('starts a new conversation after a 404 and resends once', async () => {
    const dispatch = vi.fn<(action: SupportChatAction) => void>();
    const sendMessage = vi
      .fn()
      .mockResolvedValueOnce(fail<SupportMessageResponse>({ code: 'not_found', status: 404 }))
      .mockResolvedValueOnce(ok(response()));
    const dependencies = deps({ sendMessage });

    await sendSupportTurn(state(), 'Hello', dependencies, dispatch);

    expect(dependencies.startNewConversation).toHaveBeenCalledTimes(1);
    expect(sendMessage).toHaveBeenCalledTimes(2);
    const success = dispatch.mock.calls[dispatch.mock.calls.length - 1][0];
    expect(success.type).toBe('send/success');
    if (success.type === 'send/success') {
      expect(success.rotateHistory).toBe(true);
    }
  });

  it('turns a limit response into the cap handoff', async () => {
    const dispatch = vi.fn<(action: SupportChatAction) => void>();
    const dependencies = deps({
      sendMessage: vi.fn(async () =>
        fail<SupportMessageResponse>({
          code: 'limit_reached',
          status: 429,
          reason: 'daily_limit',
        }),
      ),
    });

    await sendSupportTurn(state(), 'One more', dependencies, dispatch);

    expect(dispatch.mock.calls[dispatch.mock.calls.length - 1][0]).toEqual({
      type: 'limit/reached',
      channels: ['viber', 'email'],
      reason: 'daily_limit',
    });
  });

  it('keeps the draft for retry after a network failure', async () => {
    const dispatch = vi.fn<(action: SupportChatAction) => void>();
    const dependencies = deps({
      sendMessage: vi.fn(async () =>
        fail<SupportMessageResponse>({ code: 'network_error' }),
      ),
    });

    await sendSupportTurn(state(), 'Do you have A4 paper?', dependencies, dispatch);

    expect(dispatch.mock.calls[dispatch.mock.calls.length - 1][0]).toEqual({
      type: 'send/failure',
      error: 'network_error',
      failedMessage: 'Do you have A4 paper?',
      clientMessageId: expect.any(String),
    });
  });

  it('rejects an oversized message without calling the API', async () => {
    const dispatch = vi.fn<(action: SupportChatAction) => void>();
    const dependencies = deps();

    await sendSupportTurn(state(), 'x'.repeat(1001), dependencies, dispatch);

    expect(dependencies.sendMessage).not.toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith({
      type: 'send/failure',
      error: 'validation_failed',
      failedMessage: 'x'.repeat(1001),
      clientMessageId: null,
    });
  });
});

describe('startNewSupportChat', () => {
  it('resets the panel after the server starts a new conversation', async () => {
    const dispatch = vi.fn<(action: SupportChatAction) => void>();
    const dependencies = deps();

    const started = await startNewSupportChat(state(), dependencies, dispatch);

    expect(started).toBe(true);
    expect(dependencies.startNewConversation).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith({ type: 'new-chat' });
  });

  it('creates an anonymous session when there is no token', async () => {
    const dispatch = vi.fn<(action: SupportChatAction) => void>();
    const dependencies = deps({ readToken: () => null });

    await startNewSupportChat(state(), dependencies, dispatch);

    expect(dependencies.createSession).toHaveBeenCalledTimes(1);
    expect(dependencies.startNewConversation).not.toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith({ type: 'new-chat' });
  });
});
