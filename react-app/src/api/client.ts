/**
 * API Client for CoSupply
 * 
 * This module provides a configured fetch wrapper for all API calls.
 * The base URL is loaded from environment variables.
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  errors?: Record<string, string[]>;
  /** HTTP status of the response; undefined when the request never reached the server. */
  status?: number;
  /**
   * Machine-readable error code from APIs that answer with `{error: "..."}`
   * instead of a message (for example the support chat contract). Optional and
   * additive: existing callers keep reading `message`/`errors` as before.
   */
  error?: string;
  /** Extra error detail used by the support limits/throttle contract. */
  reason?: string;
  retry_after?: number;
  /**
   * Correlation id returned by the API (`X-Request-ID`). Quote it to support
   * so the matching line in the server log can be found with `grep`.
   */
  requestId?: string;
}

export interface ApiError {
  success: false;
  message: string;
  errors?: Record<string, string[]>;
}

/**
 * Make an API request with proper error handling
 */
export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const url = `${API_BASE_URL}${endpoint}`;
  
  // When the body is FormData the browser must set the Content-Type header
  // itself so the generated multipart boundary is included; a hard-coded
  // application/json header would break multipart parsing on the server.
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  const defaultHeaders: Record<string, string> = {
    Accept: 'application/json',
  };

  if (!isFormData) {
    defaultHeaders['Content-Type'] = 'application/json';
  }

  // Add authorization header if token exists
  const token = localStorage.getItem('auth_token');
  if (token) {
    defaultHeaders['Authorization'] = `Bearer ${token}`;
  }

  const config: RequestInit = {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
    // Bearer-token auth only: never send cookies to the API. Sending them
    // makes Sanctum treat the request as a stateful SPA request and demand a
    // CSRF token, which the token-based client does not have.
    credentials: 'omit',
  };

  try {
    const response = await fetch(url, config);
    const data = await response.json();

    // The API assigns this on every request (see AssignRequestId). Reading it
    // here makes a production failure traceable from the browser even while
    // APP_DEBUG is off and the response body hides the details.
    const requestId =
      typeof response.headers?.get === 'function' ? response.headers.get('X-Request-ID') : null;

    if (!response.ok) {
      // 5xx means an unhandled server error; log a copyable reference so a
      // user or tester can report it. Expected 4xx responses stay quiet.
      if (response.status >= 500) {
        console.error(
          `[api] ${endpoint} failed with ${response.status}` +
            (requestId ? ` — reference ${requestId}` : ''),
        );
      }

      const retryAfterHeader =
        typeof response.headers?.get === 'function' ? response.headers.get('Retry-After') : null;
      const retryAfter =
        retryAfterHeader !== null && Number.isFinite(Number(retryAfterHeader))
          ? Number(retryAfterHeader)
          : typeof data.retry_after === 'number'
            ? data.retry_after
            : undefined;
      return {
        success: false,
        message: data.message || 'An error occurred',
        errors: data.errors,
        status: response.status,
        ...(requestId ? { requestId } : {}),
        // Support chat (and other `{error:"code"}` APIs) expose a stable code
        // alongside the HTTP status. Preserve it without changing how existing
        // pages read `message` and `errors`.
        ...(typeof data.error === 'string' ? { error: data.error } : {}),
        ...(typeof data.reason === 'string' ? { reason: data.reason } : {}),
        ...(retryAfter !== undefined ? { retry_after: retryAfter } : {}),
      };
    }

    return { ...data, status: response.status };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Network error',
    };
  }
}

/**
 * Health check endpoint
 */
export async function healthCheck(): Promise<ApiResponse<{
  status: string;
  timestamp: string;
  timezone: string;
}>> {
  return apiRequest('/health');
}

export { API_BASE_URL };
