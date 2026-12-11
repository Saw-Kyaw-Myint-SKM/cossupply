/**
 * Client-side state machine for the support chat widget.
 *
 * Keeping the transitions in a pure reducer (instead of scattering them across
 * effects) makes the notice gate, the daily cap, retry and history restore
 * testable without a browser DOM, and keeps the React layer thin.
 */
import {
  type SupportConfig,
  type SupportErrorCode,
  type SupportHandoff,
  type SupportLimitReason,
  type SupportOutcome,
  type SupportProduct,
} from '../api/supportApi';

export interface SupportChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  products: SupportProduct[];
  suggestions: string[];
  outcome?: SupportOutcome;
}

export type SupportConfigStatus = 'loading' | 'ready' | 'error';
export type SupportHistoryStatus = 'idle' | 'loading' | 'ready';

export interface SupportChatState {
  config: SupportConfig | null;
  configStatus: SupportConfigStatus;
  isOpen: boolean;
  noticeAccepted: boolean;
  messages: SupportChatMessage[];
  historyStatus: SupportHistoryStatus;
  sending: boolean;
  typing: boolean;
  error: SupportErrorCode | null;
  /** The message a retry should resend; keeps the customer's draft. */
  lastFailedMessage: string | null;
  /** Reuse the same client id on retry so the server can dedupe a lost response. */
  lastFailedClientMessageId: string | null;
  handoff: SupportHandoff | null;
  remainingMessages: number | null;
  /** Why the allowance was exhausted; drives the cap-card copy. */
  limitReason: SupportLimitReason | null;
  rateLimited: boolean;
}

export type SupportChatAction =
  | { type: 'config/ready'; config: SupportConfig }
  | { type: 'config/error' }
  | { type: 'open' }
  | { type: 'close' }
  | { type: 'notice/accepted' }
  | { type: 'history/loading' }
  | {
      type: 'history/loaded';
      messages: SupportChatMessage[];
      remainingMessages: number | null;
    }
  | { type: 'history/failed' }
  | { type: 'send/start'; message: SupportChatMessage }
  | {
      type: 'send/success';
      message: SupportChatMessage;
      rotateHistory: boolean;
      remainingMessages: number;
      handoff: SupportHandoff | null;
      clientMessageId?: string | null;
    }
  | {
      type: 'send/failure';
      error: SupportErrorCode;
      failedMessage: string | null;
      clientMessageId?: string | null;
    }
  | { type: 'limit/reached'; channels: string[]; reason: SupportLimitReason }
  | { type: 'rate/limited' }
  | { type: 'new-chat' }
  | { type: 'logout' }
  | { type: 'error/clear' };

export function createInitialSupportChatState(
  noticeAccepted = false,
): SupportChatState {
  return {
    config: null,
    configStatus: 'loading',
    isOpen: false,
    noticeAccepted,
    messages: [],
    historyStatus: 'idle',
    sending: false,
    typing: false,
    error: null,
    lastFailedMessage: null,
    lastFailedClientMessageId: null,
    handoff: null,
    remainingMessages: null,
    limitReason: null,
    rateLimited: false,
  };
}

function lastUserMessage(messages: SupportChatMessage[]): SupportChatMessage | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index].role === 'user') return messages[index];
  }
  return undefined;
}

function resolvedHandoff(
  state: SupportChatState,
  handoff: SupportHandoff | null,
  remaining: number,
): SupportHandoff | null {
  if (handoff) return handoff;
  if (remaining <= 0) {
    return { reason: 'cap', channels: state.config?.channels ?? [] };
  }
  return null;
}

export function supportChatReducer(
  state: SupportChatState,
  action: SupportChatAction,
): SupportChatState {
  switch (action.type) {
    case 'config/ready':
      return {
        ...state,
        config: action.config,
        configStatus: 'ready',
        isOpen: action.config.enabled ? state.isOpen : false,
      };

    case 'config/error':
      return { ...state, configStatus: 'error', isOpen: false };

    case 'open':
      return state.config?.enabled ? { ...state, isOpen: true } : state;

    case 'close':
      return { ...state, isOpen: false };

    case 'notice/accepted':
      return { ...state, noticeAccepted: true };

    case 'history/loading':
      return { ...state, historyStatus: 'loading', error: null };

    case 'history/loaded':
      return {
        ...state,
        historyStatus: 'ready',
        messages: action.messages,
        remainingMessages: action.remainingMessages,
        limitReason:
          action.remainingMessages !== null && action.remainingMessages <= 0
            ? 'daily_limit'
            : null,
        lastFailedMessage: null,
      };

    case 'history/failed':
      return { ...state, historyStatus: 'ready' };

    case 'send/start':
      return {
        ...state,
        messages: [...state.messages, action.message],
        // A retry after a provider failure is a normal turn again; the
        // handoff card should give way to the typing indicator.
        handoff: state.handoff?.reason === 'provider_error' ? null : state.handoff,
        sending: true,
        typing: true,
        error: null,
        lastFailedMessage: null,
        lastFailedClientMessageId: null,
        rateLimited: false,
      };

    case 'send/success': {
      const previousUser = lastUserMessage(state.messages);
      const kept = action.rotateHistory && previousUser ? [previousUser] : state.messages;
      const hasAnswer = action.message.content.trim().length > 0;
      const messages = hasAnswer ? [...kept, action.message] : kept;
      const handoff = resolvedHandoff(state, action.handoff, action.remainingMessages);
      const providerFailure = handoff?.reason === 'provider_error';

      return {
        ...state,
        messages,
        sending: false,
        typing: false,
        error: null,
        remainingMessages: action.remainingMessages,
        limitReason: action.remainingMessages <= 0 ? 'daily_limit' : null,
        handoff,
        lastFailedMessage: providerFailure ? previousUser?.content ?? null : null,
        lastFailedClientMessageId: providerFailure ? action.clientMessageId ?? null : null,
        rateLimited: false,
      };
    }

    case 'send/failure':
      return {
        ...state,
        sending: false,
        typing: false,
        error: action.error,
        lastFailedMessage: action.failedMessage,
        lastFailedClientMessageId: action.clientMessageId ?? null,
      };

    case 'limit/reached':
      return {
        ...state,
        sending: false,
        typing: false,
        error: null,
        lastFailedMessage: null,
        remainingMessages: 0,
        limitReason: action.reason,
        handoff: { reason: 'cap', channels: action.channels },
        rateLimited: false,
      };

    case 'rate/limited':
      return {
        ...state,
        sending: false,
        typing: false,
        error: 'rate_limited',
        rateLimited: true,
      };

    case 'new-chat':
      return {
        ...state,
        messages: [],
        historyStatus: 'ready',
        sending: false,
        typing: false,
        error: null,
        lastFailedMessage: null,
        lastFailedClientMessageId: null,
        handoff: null,
        remainingMessages: null,
        limitReason: null,
        rateLimited: false,
      };

    case 'logout':
      return {
        ...state,
        messages: [],
        historyStatus: 'idle',
        sending: false,
        typing: false,
        error: null,
        lastFailedMessage: null,
        lastFailedClientMessageId: null,
        handoff: null,
        remainingMessages: null,
        limitReason: null,
        rateLimited: false,
      };

    case 'error/clear':
      return { ...state, error: null };

    default:
      return state;
  }
}

/** The composer can stay visible during a turn; only hard stops hide it. */
export function canComposeSupportMessage(state: SupportChatState): boolean {
  if (state.configStatus !== 'ready' || !state.config?.enabled) return false;
  if (!state.noticeAccepted || state.rateLimited) return false;
  if (state.handoff?.reason === 'cap') return false;
  if (state.remainingMessages !== null && state.remainingMessages <= 0) return false;
  return true;
}

/** The composer is available and the turn may actually start. */
export function canSendSupportMessage(state: SupportChatState): boolean {
  return canComposeSupportMessage(state) && !state.sending;
}

export function supportMessagesRemaining(state: SupportChatState): number | null {
  return state.remainingMessages;
}

export function supportLimitReached(state: SupportChatState): boolean {
  return state.remainingMessages !== null && state.remainingMessages <= 0;
}

let messageCounter = 0;

export function createSupportMessageId(prefix = 'support'): string {
  messageCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${messageCounter}`;
}

export function createUserSupportMessage(
  content: string,
  id = createSupportMessageId('user'),
): SupportChatMessage {
  return { id, role: 'user', content, products: [], suggestions: [] };
}

export function createAssistantSupportMessage(
  content: string,
  options: {
    id?: string;
    products?: SupportProduct[];
    suggestions?: string[];
    outcome?: SupportOutcome;
  } = {},
): SupportChatMessage {
  return {
    id: options.id ?? createSupportMessageId('assistant'),
    role: 'assistant',
    content,
    products: options.products ?? [],
    suggestions: options.suggestions ?? [],
    outcome: options.outcome,
  };
}

/** Map restored API history into renderable bubbles. */
export function historyToMessages(
  entries: Array<{
    id?: string | number;
    role: 'user' | 'assistant';
    content: string;
    products?: SupportProduct[];
    suggestions?: string[];
    outcome?: SupportOutcome;
  }>,
): SupportChatMessage[] {
  return entries.flatMap((entry, index) => {
    const content = entry.content.trim();
    if (!content) return [];

    return [
      {
        id: entry.id === undefined ? `history-${index}` : String(entry.id),
        role: entry.role,
        content,
        products: entry.products ?? [],
        suggestions: entry.suggestions ?? [],
        outcome: entry.outcome,
      },
    ];
  });
}
