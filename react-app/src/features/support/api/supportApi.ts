/**
 * Public AI support chat API (Task 17).
 *
 * The widget talks to five public endpoints:
 *
 *   GET  /support/config
 *   POST /support/session
 *   POST /support/messages        (X-Support-Token)
 *   GET  /support/messages        (X-Support-Token)
 *   POST /support/conversations/new
 *
 * The raw visitor token is opaque and is kept in localStorage. It is replaced
 * whenever the server rotates it because the identity behind the browser
 * changed (guest → signed in, a different customer, or after logout).
 *
 * Error bodies follow the documented contract (`{error: "..."}`); the shared
 * API client preserves those fields on `ApiResponse` so this module can map
 * them to a small, typed set the UI can render without ever showing raw server
 * text.
 */
import { apiRequest, type ApiResponse } from '../../../api/client';
import type { SupportPageContext } from '../lib/supportPageContext';

export const SUPPORT_TOKEN_STORAGE_KEY = 'cossupply.support.token';
export const SUPPORT_NOTICE_STORAGE_KEY = 'cossupply.support.notice';
export const SUPPORT_MAX_MESSAGE_LENGTH = 1000;

export type SupportOutcome = 'answer' | 'answer_with_caveat' | 'handoff' | 'refuse';

export type SupportHandoffReason =
  | 'needs_human'
  | 'repeated_failures'
  | 'cap'
  | 'user_request'
  | 'guest'
  | 'provider_error';

export type SupportLimitReason = 'budget' | 'daily_limit';

export type SupportErrorCode =
  | 'invalid_session'
  | 'not_found'
  | 'validation_failed'
  | 'rate_limited'
  | 'limit_reached'
  | 'server_error'
  | 'network_error';

export interface SupportProduct {
  id: number;
  name: string;
  url: string;
}

export interface SupportHandoff {
  reason: SupportHandoffReason;
  channels: string[];
}

export type SupportLocale = 'en' | 'my';

export interface SupportConfig {
  enabled: boolean;
  disabled_reason: string | null;
  channels: string[];
}

export interface SupportSessionResponse {
  /** Present when the server created a new visitor for the current identity. */
  session_token: string | null;
  conversation_id?: string | null;
  remaining_messages?: number;
}

export interface SupportMessageResponse {
  session_token?: string | null;
  conversation_id: string;
  outcome: SupportOutcome;
  answer: string;
  suggestions: string[];
  products: SupportProduct[];
  handoff: SupportHandoff | null;
  remaining_messages: number;
}

export type SupportHistoryRole = 'user' | 'assistant';

export interface SupportHistoryEntry {
  id?: string | number;
  role: SupportHistoryRole;
  content: string;
  products?: SupportProduct[];
  suggestions?: string[];
  outcome?: SupportOutcome;
  created_at?: string;
}

export interface SupportHistoryResponse {
  messages: SupportHistoryEntry[];
  conversation_id?: string | null;
  remaining_messages?: number;
  session_token?: string | null;
}

export interface SupportApiError {
  code: SupportErrorCode;
  status?: number;
  retryAfter?: number;
  reason?: SupportLimitReason;
  errors?: Record<string, string[]>;
}

export interface SupportApiResult<T> {
  ok: boolean;
  data: T | null;
  error: SupportApiError | null;
}

type RawRecord = Record<string, unknown>;

/* -------------------------------------------------------------------------- */
/* Storage                                                                    */
/* -------------------------------------------------------------------------- */

function getStorage(): Storage | undefined {
  try {
    if (typeof window !== 'undefined') return window.localStorage;
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    // Storage can be blocked by browser policy; the widget then runs without
    // persistence rather than crashing the storefront.
  }

  return undefined;
}

export function readSupportToken(store: Storage | null | undefined = getStorage()): string | null {
  try {
    const token = store?.getItem(SUPPORT_TOKEN_STORAGE_KEY);
    return token && token.trim() ? token : null;
  } catch {
    return null;
  }
}

export function writeSupportToken(
  token: string | null,
  store: Storage | null | undefined = getStorage(),
): void {
  try {
    if (token) {
      store?.setItem(SUPPORT_TOKEN_STORAGE_KEY, token);
    } else {
      store?.removeItem(SUPPORT_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage policy failures; the server still binds by identity.
  }
}

export function hasAcceptedSupportNotice(
  store: Storage | null | undefined = getStorage(),
): boolean {
  try {
    return store?.getItem(SUPPORT_NOTICE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function persistSupportNoticeAccepted(
  store: Storage | null | undefined = getStorage(),
): void {
  try {
    store?.setItem(SUPPORT_NOTICE_STORAGE_KEY, '1');
  } catch {
    // Ignore storage policy failures.
  }
}

/* -------------------------------------------------------------------------- */
/* Response helpers                                                           */
/* -------------------------------------------------------------------------- */

function asRecord(value: unknown): RawRecord | null {
  return value !== null && typeof value === 'object' ? (value as RawRecord) : null;
}

/**
 * The Laravel API wraps successful payloads as `{success, data}`. Some public
 * endpoints return the payload directly. Accept both so one shape change
 * cannot empty the widget.
 */
function payloadOf<T>(response: ApiResponse<unknown>): T | null {
  const record = response as unknown as RawRecord;
  const nested = asRecord(record.data);
  if (nested) return nested as T;
  return record as unknown as T;
}

function normalizedLimitReason(value: unknown): SupportLimitReason | undefined {
  return value === 'budget' || value === 'daily_limit' ? value : undefined;
}

function toError(response: ApiResponse<unknown>): SupportApiError {
  const body = (payloadOf<RawRecord>(response) ?? {}) as RawRecord;
  const status = response.status;
  const rawCode = typeof body.error === 'string' ? body.error : response.error;
  const rawReason = typeof body.reason === 'string' ? body.reason : response.reason;
  const retryAfterRaw =
    typeof body.retry_after === 'number' ? body.retry_after : response.retry_after;

  if (status === 401) return { code: 'invalid_session', status };
  if (status === 404) return { code: 'not_found', status };
  if (status === 422) {
    return { code: 'validation_failed', status, errors: response.errors };
  }

  if (status === 429) {
    const isLimit = rawCode === 'limit_reached' || normalizedLimitReason(rawReason) !== undefined;
    return {
      code: isLimit ? 'limit_reached' : 'rate_limited',
      status,
      retryAfter: typeof retryAfterRaw === 'number' ? retryAfterRaw : undefined,
      reason: normalizedLimitReason(rawReason),
    };
  }

  if (status === undefined) return { code: 'network_error' };

  return { code: 'server_error', status };
}

function toResult<T>(response: ApiResponse<unknown>): SupportApiResult<T> {
  if (response.success === false || response.status === undefined) {
    return { ok: false, data: null, error: toError(response) };
  }

  const data = payloadOf<T>(response);
  if (data === null || typeof data !== 'object') {
    return {
      ok: false,
      data: null,
      error: { code: 'server_error', status: response.status },
    };
  }

  return { ok: true, data, error: null };
}

function tokenHeaders(token: string | null): Record<string, string> {
  return token ? { 'X-Support-Token': token } : {};
}

function readSessionToken(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value;
  return null;
}

function normalizeConfig(value: SupportConfig | { config: SupportConfig }): SupportConfig {
  const source = 'config' in value ? value.config : value;
  const channels = Array.isArray(source.channels) ? source.channels.filter((item) => typeof item === 'string') : [];

  return {
    enabled: source.enabled === true,
    disabled_reason:
      typeof source.disabled_reason === 'string' && source.disabled_reason.trim()
        ? source.disabled_reason
        : null,
    channels,
  };
}

function normalizeHandoff(value: unknown): SupportHandoff | null {
  const record = asRecord(value);
  if (!record) return null;

  const reason = record.reason;
  const channels = Array.isArray(record.channels)
    ? record.channels.filter((item): item is string => typeof item === 'string')
    : [];

  const allowed: SupportHandoffReason[] = [
    'needs_human',
    'repeated_failures',
    'cap',
    'user_request',
    'guest',
    'provider_error',
  ];

  return {
    reason: allowed.includes(reason as SupportHandoffReason)
      ? (reason as SupportHandoffReason)
      : 'needs_human',
    channels,
  };
}

function normalizeProducts(value: unknown): SupportProduct[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((item) => {
    const record = asRecord(item);
    if (!record) return [];

    const id = typeof record.id === 'number' ? record.id : Number(record.id);
    const name = typeof record.name === 'string' ? record.name : '';
    const url = typeof record.url === 'string' ? record.url : '';

    if (!Number.isFinite(id) || !name || !url) return [];

    return [{ id, name, url }];
  });
}

const SUPPORT_MAX_SUGGESTIONS = 4;
const SUPPORT_MAX_SUGGESTION_LENGTH = 80;

function normalizeSuggestions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  const seen = new Set<string>();
  const suggestions: string[] = [];

  for (const item of value) {
    if (typeof item !== 'string') continue;

    const text = item.trim().slice(0, SUPPORT_MAX_SUGGESTION_LENGTH);
    if (!text) continue;

    const key = text.toLowerCase();
    if (seen.has(key)) continue;

    seen.add(key);
    suggestions.push(text);

    if (suggestions.length >= SUPPORT_MAX_SUGGESTIONS) break;
  }

  return suggestions;
}

/* -------------------------------------------------------------------------- */
/* Endpoints                                                                  */
/* -------------------------------------------------------------------------- */

const SUPPORT_CONFIG_CACHE_MS = 60_000;

let cachedConfig: { at: number; result: SupportApiResult<SupportConfig> } | null = null;
let configRequest: Promise<SupportApiResult<SupportConfig>> | null = null;

/**
 * Public support config rarely changes, and the widget is mounted by every
 * storefront layout. Cache a successful read briefly and share the in-flight
 * promise so remounts or StrictMode double-effects cannot flood the endpoint.
 */
async function fetchSupportConfig(): Promise<SupportApiResult<SupportConfig>> {
  const response = await apiRequest<unknown>('/support/config');
  const result = toResult<SupportConfig | { config: SupportConfig }>(response);

  if (!result.ok || !result.data) return { ok: false, data: null, error: result.error };

  const normalized: SupportApiResult<SupportConfig> = {
    ok: true,
    data: normalizeConfig(result.data),
    error: null,
  };
  cachedConfig = { at: Date.now(), result: normalized };

  return normalized;
}

export async function getSupportConfig(): Promise<SupportApiResult<SupportConfig>> {
  if (cachedConfig && Date.now() - cachedConfig.at < SUPPORT_CONFIG_CACHE_MS) {
    return cachedConfig.result;
  }

  if (!configRequest) {
    configRequest = fetchSupportConfig().finally(() => {
      configRequest = null;
    });
  }

  return configRequest;
}

/** Test-only hook: clear the session cache between cases. */
export function clearSupportConfigCache(): void {
  cachedConfig = null;
  configRequest = null;
}

export async function createSession(
  locale: SupportLocale = 'en',
): Promise<SupportApiResult<SupportSessionResponse>> {
  const response = await apiRequest<unknown>('/support/session', {
    method: 'POST',
    body: JSON.stringify({ locale }),
  });
  const result = toResult<SupportSessionResponse & { token?: string | null }>(response);

  if (result.ok && result.data) {
    const token = readSessionToken(result.data.session_token ?? result.data.token);
    if (token) writeSupportToken(token);
  }

  if (!result.ok || !result.data) return { ok: false, data: null, error: result.error };

  return { ok: true, data: result.data, error: null };
}

export interface SendSupportMessageInput {
  message: string;
  clientMessageId: string;
  locale?: SupportLocale;
  page?: SupportPageContext;
}

export async function sendSupportMessage({
  message,
  clientMessageId,
  locale,
  page,
}: SendSupportMessageInput): Promise<SupportApiResult<SupportMessageResponse>> {
  const response = await apiRequest<unknown>('/support/messages', {
    method: 'POST',
    headers: tokenHeaders(readSupportToken()),
    body: JSON.stringify({
      message,
      client_message_id: clientMessageId,
      ...(locale ? { locale } : {}),
      ...(page ? { page } : {}),
    }),
  });
  const result = toResult<RawRecord>(response);

  if (!result.ok || !result.data) {
    // A rejected session is useless; drop it so the next turn creates a fresh
    // anonymous visitor (the draft is kept by the hook).
    if (result.error?.code === 'invalid_session') writeSupportToken(null);
    return { ok: false, data: null, error: result.error };
  }

  const record = result.data;
  const sessionToken = readSessionToken(record.session_token);
  if (sessionToken) writeSupportToken(sessionToken);

  const remaining =
    typeof record.remaining_messages === 'number' ? record.remaining_messages : 0;

  return {
    ok: true,
    data: {
      session_token: sessionToken,
      conversation_id:
        typeof record.conversation_id === 'string' ? record.conversation_id : '',
      outcome:
        record.outcome === 'answer' ||
        record.outcome === 'answer_with_caveat' ||
        record.outcome === 'handoff' ||
        record.outcome === 'refuse'
          ? record.outcome
          : 'handoff',
      answer: typeof record.answer === 'string' ? record.answer : '',
      suggestions: normalizeSuggestions(record.suggestions),
      products: normalizeProducts(record.products),
      handoff: normalizeHandoff(record.handoff),
      remaining_messages: remaining,
    },
    error: null,
  };
}

export async function getSupportHistory(): Promise<SupportApiResult<SupportHistoryResponse>> {
  const token = readSupportToken();
  const response = await apiRequest<unknown>('/support/messages', {
    headers: tokenHeaders(token),
  });
  const result = toResult<unknown>(response);

  if (!result.ok || result.data === null) {
    if (result.error?.code === 'invalid_session') writeSupportToken(null);
    return { ok: false, data: null, error: result.error };
  }

  const history = normalizeHistory(result.data);
  // `resolve()` may rotate the token when the signed-in identity changed.
  // Persist it before returning so the next message uses the new visitor.
  if (history.session_token) writeSupportToken(history.session_token);

  return { ok: true, data: history, error: null };
}

function normalizeHistory(value: unknown): SupportHistoryResponse {
  if (Array.isArray(value)) {
    return { messages: normalizeHistoryEntries(value) };
  }

  const record = asRecord(value);
  if (!record) return { messages: [] };

  const entries = Array.isArray(record.messages)
    ? record.messages
    : Array.isArray(record.history)
      ? record.history
      : [];

  return {
    messages: normalizeHistoryEntries(entries),
    conversation_id:
      typeof record.conversation_id === 'string' ? record.conversation_id : null,
    remaining_messages:
      typeof record.remaining_messages === 'number'
        ? record.remaining_messages
        : undefined,
    session_token:
      typeof record.session_token === 'string' ? record.session_token : null,
  };
}

function normalizeHistoryEntries(entries: unknown[]): SupportHistoryEntry[] {
  return entries.flatMap((item) => {
    const record = asRecord(item);
    if (!record) return [];

    const role = record.role;
    const content = typeof record.content === 'string' ? record.content : '';
    if ((role !== 'user' && role !== 'assistant') || !content.trim()) return [];

    const outcome =
      record.outcome === 'answer' ||
      record.outcome === 'answer_with_caveat' ||
      record.outcome === 'handoff' ||
      record.outcome === 'refuse'
        ? record.outcome
        : undefined;

    return [
      {
        id:
          typeof record.id === 'string' || typeof record.id === 'number'
            ? record.id
            : undefined,
        role,
        content,
        products: normalizeProducts(record.products),
        suggestions: normalizeSuggestions(record.suggestions),
        outcome,
        created_at: typeof record.created_at === 'string' ? record.created_at : undefined,
      },
    ];
  });
}

export async function startNewConversation(): Promise<
  SupportApiResult<SupportSessionResponse>
> {
  const response = await apiRequest<unknown>('/support/conversations/new', {
    method: 'POST',
    headers: tokenHeaders(readSupportToken()),
  });
  const result = toResult<SupportSessionResponse & { token?: string | null }>(response);

  if (result.ok && result.data) {
    const token = readSessionToken(result.data.session_token ?? result.data.token);
    if (token) writeSupportToken(token);
  }

  if (!result.ok || !result.data) return { ok: false, data: null, error: result.error };

  return { ok: true, data: result.data, error: null };
}
