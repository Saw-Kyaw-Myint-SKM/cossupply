/**
 * React binding for the support chat state machine.
 *
 * Loads the public config once, restores the visitor's history when a token
 * exists, clears the token when the customer logs out (storage listener), and
 * exposes a small controller to the widget. All network orchestration lives in
 * `supportTurn.ts` so it can be unit-tested without a DOM.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../../lib/auth-context';
import { useI18n } from '../../../lib/i18n-context';
import {
  createSession,
  getSupportConfig,
  getSupportHistory,
  hasAcceptedSupportNotice,
  persistSupportNoticeAccepted,
  readSupportToken,
  sendSupportMessage,
  startNewConversation,
  writeSupportToken,
} from '../api/supportApi';
import {
  createInitialSupportChatState,
  historyToMessages,
  supportChatReducer,
  type SupportChatState,
} from '../lib/supportChatState';
import {
  sendSupportTurn,
  startNewSupportChat,
  type SupportTurnDeps,
} from '../lib/supportTurn';
import { supportPageContextFromPath } from '../lib/supportPageContext';

export interface SupportChatController {
  state: SupportChatState;
  open: () => void;
  close: () => void;
  toggle: () => void;
  acceptNotice: () => void;
  /** `clientMessageId` is reused by retry so the server can dedupe a lost response. */
  send: (message: string, clientMessageId?: string) => Promise<void>;
  retry: () => Promise<void>;
  startNewChat: () => Promise<void>;
  clearError: () => void;
}

export function useSupportChat(): SupportChatController {
  const { isAuthenticated, user, userType } = useAuth();
  const { locale } = useI18n();
  const { pathname, hash } = useLocation();
  const [state, dispatch] = useReducer(
    supportChatReducer,
    undefined,
    () => createInitialSupportChatState(hasAcceptedSupportNotice()),
  );

  const page = useMemo(
    () => supportPageContextFromPath(pathname, hash) ?? undefined,
    [pathname, hash],
  );

  const turnDeps = useMemo<SupportTurnDeps>(
    () => ({
      createSession: (requestedLocale) => createSession(requestedLocale ?? locale),
      sendMessage: (input) =>
        sendSupportMessage({ ...input, locale: input.locale ?? locale }),
      startNewConversation,
      locale,
      page,
    }),
    [locale, page],
  );

  // The visitor token is bound to one identity. Clear the transcript the
  // moment the signed-in customer changes in this tab (login, logout, or a
  // different account); a storage listener covers other tabs.
  const supportIdentity = {
    signedIn: isAuthenticated && userType === 'customer',
    customerId: userType === 'customer' ? user?.id ?? null : null,
  };
  const identityRef = useRef(supportIdentity);

  useEffect(() => {
    const previous = identityRef.current;
    const next = supportIdentity;
    identityRef.current = next;

    if (
      previous.signedIn === next.signedIn &&
      previous.customerId === next.customerId
    ) {
      return;
    }

    writeSupportToken(null);
    dispatch({ type: 'logout' });
  }, [supportIdentity.signedIn, supportIdentity.customerId]);

  // Synchronous double-click guard: React state updates are async, so two
  // fast clicks could otherwise both see `sending === false`.
  const sendingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    void getSupportConfig().then((result) => {
      if (cancelled) return;
      if (result.ok && result.data) {
        dispatch({ type: 'config/ready', config: result.data });
      } else {
        dispatch({ type: 'config/error' });
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Restore history once the feature is known to be enabled and a visitor
  // token exists. A rejected token is dropped by the API module.
  const configEnabled = state.configStatus === 'ready' && state.config?.enabled === true;

  useEffect(() => {
    if (!configEnabled || !readSupportToken()) return;

    let cancelled = false;
    dispatch({ type: 'history/loading' });

    void getSupportHistory().then((result) => {
      if (cancelled) return;
      if (result.ok && result.data) {
        dispatch({
          type: 'history/loaded',
          messages: historyToMessages(result.data.messages),
          remainingMessages: result.data.remaining_messages ?? null,
        });
      } else {
        dispatch({ type: 'history/failed' });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [configEnabled]);

  // Logout happens in the auth context, which only touches `auth_token`. The
  // token is bound to one identity, so it must not survive a logout.
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onStorage = (event: StorageEvent) => {
      if (event.key === 'auth_token' && event.newValue === null) {
        writeSupportToken(null);
        dispatch({ type: 'logout' });
      }
    };

    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const open = useCallback(() => dispatch({ type: 'open' }), []);
  const close = useCallback(() => dispatch({ type: 'close' }), []);
  const toggle = useCallback(() => {
    dispatch(state.isOpen ? { type: 'close' } : { type: 'open' });
  }, [state.isOpen]);
  const clearError = useCallback(() => dispatch({ type: 'error/clear' }), []);

  const acceptNotice = useCallback(() => {
    persistSupportNoticeAccepted();
    dispatch({ type: 'notice/accepted' });
  }, []);

  const send = useCallback(
    async (message: string, clientMessageId?: string) => {
      if (sendingRef.current) return;
      sendingRef.current = true;

      try {
        await sendSupportTurn(
          state,
          message,
          turnDeps,
          dispatch,
          clientMessageId ?? null,
        );
      } finally {
        sendingRef.current = false;
      }
    },
    [state, turnDeps],
  );

  const retry = useCallback(async () => {
    const message = state.lastFailedMessage;
    if (!message) return;

    dispatch({ type: 'error/clear' });
    await send(message, state.lastFailedClientMessageId ?? undefined);
  }, [send, state.lastFailedClientMessageId, state.lastFailedMessage]);

  const startNewChat = useCallback(async () => {
    if (sendingRef.current) return;
    sendingRef.current = true;

    try {
      await startNewSupportChat(state, turnDeps, dispatch);
    } finally {
      sendingRef.current = false;
    }
  }, [state, turnDeps]);

  return {
    state,
    open,
    close,
    toggle,
    acceptNotice,
    send,
    retry,
    startNewChat,
    clearError,
  };
}
