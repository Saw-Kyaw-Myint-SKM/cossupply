import { describe, expect, it } from 'vitest';
import type { SupportConfig } from '../../api/supportApi';
import {
  canComposeSupportMessage,
  canSendSupportMessage,
  createAssistantSupportMessage,
  createInitialSupportChatState,
  createUserSupportMessage,
  historyToMessages,
  supportChatReducer,
  supportLimitReached,
  type SupportChatState,
} from '../supportChatState';

const config: SupportConfig = {
  enabled: true,
  disabled_reason: null,
  channels: ['viber', 'email'],
};

function readyState(overrides: Partial<SupportChatState> = {}): SupportChatState {
  return {
    ...createInitialSupportChatState(true),
    config,
    configStatus: 'ready',
    ...overrides,
  };
}

describe('support notice gate', () => {
  it('blocks sending until the notice is accepted', () => {
    const state = readyState({ noticeAccepted: false });

    expect(canSendSupportMessage(state)).toBe(false);
    expect(canSendSupportMessage({ ...state, noticeAccepted: true })).toBe(true);
  });

  it('blocks sending while the feature is disabled or the cap is reached', () => {
    expect(
      canSendSupportMessage(readyState({ config: { ...config, enabled: false } })),
    ).toBe(false);
    expect(canSendSupportMessage(readyState({ remainingMessages: 0 }))).toBe(false);
    expect(canSendSupportMessage(readyState({ handoff: { reason: 'cap', channels: [] } }))).toBe(
      false,
    );
  });

  it('keeps the composer visible while a reply is in flight', () => {
    const sending = readyState({ sending: true });

    expect(canSendSupportMessage(sending)).toBe(false);
    expect(canComposeSupportMessage(sending)).toBe(true);
  });

  it('still allows a retry after a provider-error handoff', () => {
    expect(
      canSendSupportMessage(
        readyState({ handoff: { reason: 'provider_error', channels: [] } }),
      ),
    ).toBe(true);
  });
});

describe('send transitions', () => {
  it('adds the user bubble and shows typing until the reply lands', () => {
    const started = supportChatReducer(readyState(), {
      type: 'send/start',
      message: createUserSupportMessage('Do you have A4 paper?', 'u-1'),
    });

    expect(started.sending).toBe(true);
    expect(started.typing).toBe(true);
    expect(started.messages).toHaveLength(1);
    expect(started.messages[0]).toMatchObject({ role: 'user', content: 'Do you have A4 paper?' });

    const replied = supportChatReducer(started, {
      type: 'send/success',
      message: createAssistantSupportMessage('Yes, in stock.', {
        id: 'a-1',
        outcome: 'answer',
        products: [{ id: 12, name: 'A4 copy paper', url: '/products/12' }],
      }),
      rotateHistory: false,
      remainingMessages: 27,
      handoff: null,
    });

    expect(replied.sending).toBe(false);
    expect(replied.typing).toBe(false);
    expect(replied.messages).toHaveLength(2);
    expect(replied.messages[1].products[0].url).toBe('/products/12');
    expect(replied.remainingMessages).toBe(27);
  });

  it('keeps only the current exchange when the token rotated', () => {
    const withOldHistory = readyState({
      messages: [
        createUserSupportMessage('Old guest question', 'old-user'),
        createAssistantSupportMessage('Old guest answer', { id: 'old-assistant' }),
      ],
    });

    const started = supportChatReducer(withOldHistory, {
      type: 'send/start',
      message: createUserSupportMessage('My quotation?', 'new-user'),
    });

    const replied = supportChatReducer(started, {
      type: 'send/success',
      message: createAssistantSupportMessage('Please sign in.', { id: 'new-assistant' }),
      rotateHistory: true,
      remainingMessages: 29,
      handoff: { reason: 'guest', channels: [] },
    });

    expect(replied.messages.map((message) => message.id)).toEqual([
      'new-user',
      'new-assistant',
    ]);
  });

  it('stores an error and the message a retry should resend', () => {
    const failed = supportChatReducer(readyState(), {
      type: 'send/failure',
      error: 'network_error',
      failedMessage: 'Do you have A4 paper?',
      clientMessageId: 'client-1',
    });

    expect(failed.error).toBe('network_error');
    expect(failed.lastFailedMessage).toBe('Do you have A4 paper?');
    expect(failed.lastFailedClientMessageId).toBe('client-1');
    expect(failed.sending).toBe(false);
    expect(canSendSupportMessage(failed)).toBe(true);
  });

  it('turns a limit response into a cap handoff and hides the composer', () => {
    const limited = supportChatReducer(readyState({ remainingMessages: 1 }), {
      type: 'limit/reached',
      channels: ['viber'],
      reason: 'daily_limit',
    });

    expect(limited.handoff).toEqual({ reason: 'cap', channels: ['viber'] });
    expect(limited.remainingMessages).toBe(0);
    expect(supportLimitReached(limited)).toBe(true);
    expect(canSendSupportMessage(limited)).toBe(false);
  });

  it('clears the transcript and handoff when a new chat starts', () => {
    const cleared = supportChatReducer(
      readyState({
        messages: [createUserSupportMessage('Old', 'u-old')],
        handoff: { reason: 'cap', channels: [] },
        remainingMessages: 0,
        rateLimited: true,
        error: 'rate_limited',
      }),
      { type: 'new-chat' },
    );

    expect(cleared.messages).toEqual([]);
    expect(cleared.handoff).toBeNull();
    expect(cleared.remainingMessages).toBeNull();
    expect(cleared.rateLimited).toBe(false);
    expect(cleared.error).toBeNull();
  });

  it('clears the transcript on logout but keeps the accepted notice', () => {
    const loggedOut = supportChatReducer(
      readyState({
        messages: [createUserSupportMessage('Old', 'u-old')],
        handoff: { reason: 'guest', channels: [] },
      }),
      { type: 'logout' },
    );

    expect(loggedOut.messages).toEqual([]);
    expect(loggedOut.handoff).toBeNull();
    expect(loggedOut.noticeAccepted).toBe(true);
    expect(loggedOut.config).not.toBeNull();
  });
});

describe('historyToMessages', () => {
  it('restores user and assistant bubbles in order', () => {
    const restored = historyToMessages([
      { id: 1, role: 'user', content: 'Do you have A4 paper?' },
      {
        id: 2,
        role: 'assistant',
        content: 'Yes.',
        products: [{ id: 12, name: 'A4 copy paper', url: '/products/12' }],
      },
      { role: 'assistant', content: '   ' },
    ]);

    expect(restored).toHaveLength(2);
    expect(restored[0]).toMatchObject({ id: '1', role: 'user' });
    expect(restored[1].products[0].name).toBe('A4 copy paper');
  });
});
