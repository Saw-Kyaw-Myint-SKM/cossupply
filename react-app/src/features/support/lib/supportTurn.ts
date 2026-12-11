/**
 * Side-effect orchestration for one support turn and for starting a new chat.
 *
 * The hook passes the real API functions; tests pass mocks. This keeps the
 * retry/rotation rules (401 → new session, 404 → new conversation, token
 * rotation → clear the old history) in one deterministic place.
 */
import {
  SUPPORT_MAX_MESSAGE_LENGTH,
  readSupportToken,
  type SupportApiError,
  type SupportApiResult,
  type SupportConfig,
  type SupportLimitReason,
  type SupportLocale,
  type SupportMessageResponse,
  type SupportSessionResponse,
} from '../api/supportApi';
import {
  canSendSupportMessage,
  createAssistantSupportMessage,
  createSupportMessageId,
  createUserSupportMessage,
  type SupportChatAction,
  type SupportChatState,
} from './supportChatState';
import type { SupportPageContext } from './supportPageContext';

export interface SupportTurnDeps {
  createSession: (locale?: SupportLocale) => Promise<SupportApiResult<SupportSessionResponse>>;
  sendMessage: (input: {
    message: string;
    clientMessageId: string;
    locale?: SupportLocale;
    page?: SupportPageContext;
  }) => Promise<SupportApiResult<SupportMessageResponse>>;
  startNewConversation: () => Promise<SupportApiResult<SupportSessionResponse>>;
  /** UI locale for the first turn and for ambiguous messages. */
  locale?: SupportLocale;
  /** Allow-listed page metadata for this turn. */
  page?: SupportPageContext;
  /** Injectable for tests; defaults to the real localStorage reader. */
  readToken?: () => string | null;
}

type Dispatch = (action: SupportChatAction) => void;

function channelsFor(config: SupportConfig | null): string[] {
  return config?.channels ?? [];
}

function limitReason(error: SupportApiError | null): SupportLimitReason {
  return error?.reason ?? 'daily_limit';
}

function dispatchFailure(
  dispatch: Dispatch,
  error: SupportApiError | null,
  message: string | null,
  clientMessageId: string | null,
) {
  if (error?.code === 'rate_limited') {
    dispatch({ type: 'rate/limited' });
    return;
  }

  dispatch({
    type: 'send/failure',
    error: error?.code ?? 'server_error',
    failedMessage: message,
    clientMessageId,
  });
}

/**
 * Send one message. Returns false when the gate blocks the turn (notice not
 * accepted, cap reached, handoff shown, disabled), true when a request was
 * attempted — regardless of its outcome.
 */
export async function sendSupportTurn(
  state: SupportChatState,
  rawMessage: string,
  deps: SupportTurnDeps,
  dispatch: Dispatch,
  existingClientMessageId: string | null = null,
): Promise<boolean> {
  if (!canSendSupportMessage(state)) return false;

  const message = rawMessage.trim();
  if (!message) return false;

  if (message.length > SUPPORT_MAX_MESSAGE_LENGTH) {
    dispatch({
      type: 'send/failure',
      error: 'validation_failed',
      failedMessage: message,
      clientMessageId: null,
    });
    return false;
  }

  const userMessage = createUserSupportMessage(message);
  dispatch({ type: 'send/start', message: userMessage });

  const clientMessageId = existingClientMessageId ?? createSupportMessageId('client');
  const readToken = deps.readToken ?? readSupportToken;
  let recovered = false;

  if (!readToken()) {
    const session = await deps.createSession(deps.locale);
    if (!session.ok) {
      dispatchFailure(dispatch, session.error, message, clientMessageId);
      return true;
    }
  }

  let result = await deps.sendMessage({
    message,
    clientMessageId,
    locale: deps.locale,
    ...(deps.page ? { page: deps.page } : {}),
  });

  if (result.error?.code === 'invalid_session') {
    // The visitor token no longer matches the current identity. Start a fresh
    // session and resend once; the old transcript must not be shown to the new
    // identity.
    const session = await deps.createSession(deps.locale);
    if (!session.ok) {
      dispatchFailure(dispatch, session.error, message, clientMessageId);
      return true;
    }
    recovered = true;
    result = await deps.sendMessage({
      message,
      clientMessageId,
      locale: deps.locale,
      ...(deps.page ? { page: deps.page } : {}),
    });
  } else if (result.error?.code === 'not_found') {
    // The conversation belongs to another visitor. Start a fresh one.
    const fresh = await deps.startNewConversation();
    if (!fresh.ok) {
      dispatchFailure(dispatch, fresh.error, message, clientMessageId);
      return true;
    }
    recovered = true;
    result = await deps.sendMessage({
      message,
      clientMessageId,
      locale: deps.locale,
      ...(deps.page ? { page: deps.page } : {}),
    });
  }

  if (result.ok && result.data) {
    const response = result.data;
    dispatch({
      type: 'send/success',
      message: createAssistantSupportMessage(response.answer, {
        products: response.products,
        suggestions: response.suggestions,
        outcome: response.outcome,
      }),
      rotateHistory: recovered || Boolean(response.session_token),
      remainingMessages: response.remaining_messages,
      handoff: response.handoff,
      clientMessageId,
    });
    return true;
  }

  if (result.error?.code === 'limit_reached') {
    dispatch({
      type: 'limit/reached',
      channels: channelsFor(state.config),
      reason: limitReason(result.error),
    });
    return true;
  }

  dispatchFailure(dispatch, result.error, message, clientMessageId);
  return true;
}

/** Start a new conversation after the cap or at the customer's request. */
export async function startNewSupportChat(
  state: SupportChatState,
  deps: SupportTurnDeps,
  dispatch: Dispatch,
): Promise<boolean> {
  const readToken = deps.readToken ?? readSupportToken;
  let result: SupportApiResult<SupportSessionResponse>;

  if (!readToken()) {
    result = await deps.createSession(deps.locale);
  } else {
    result = await deps.startNewConversation();
    if (result.error?.code === 'invalid_session') {
      result = await deps.createSession(deps.locale);
    }
  }

  if (result.ok) {
    dispatch({ type: 'new-chat' });
    return true;
  }

  if (result.error?.code === 'rate_limited') {
    dispatch({ type: 'rate/limited' });
    return false;
  }

  if (result.error?.code === 'limit_reached') {
    dispatch({
      type: 'limit/reached',
      channels: channelsFor(state.config),
      reason: result.error.reason ?? 'daily_limit',
    });
    return false;
  }

  dispatch({
    type: 'send/failure',
    error: result.error?.code ?? 'server_error',
    failedMessage: state.lastFailedMessage,
    clientMessageId: state.lastFailedClientMessageId,
  });
  return false;
}
