/**
 * services/apiClient.ts
 *
 * What: the one function (`apiRequest`) every screen uses to call the
 *       backend. It adds the access token, handles errors and refreshes the
 *       session automatically.
 * Why:  access tokens live only 15 minutes. When the server answers 401 we
 *       quietly get a new token with the refresh token and repeat the
 *       request once.
 *
 * IMPORTANT - single in-flight refresh: a refresh token can be used only
 * ONCE (the server treats a second use as theft and logs everybody out).
 * If five requests fail with 401 at the same moment, they must all wait for
 * the SAME refresh call instead of each starting their own.
 */
import { API_BASE_URL } from "../config/api";
import type { SessionTokens } from "../types";
import { clearSession, getAccessToken, getRefreshToken, saveSession } from "./tokenStorage";

/** Every failed request becomes one of these. */
export class ApiError extends Error {
  constructor(
    /** HTTP status, or 0 when the server could not be reached at all. */
    public readonly status: number,
    /** Machine-readable code from the server, e.g. "VALIDATION_ERROR". */
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** True when there was no answer: offline, wrong address, timeout. */
  get isNetworkError(): boolean {
    return this.status === 0;
  }
}

/** Turns any thrown value into a sentence that is safe to show to the user. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Something went wrong. Please try again.";
}

/**
 * For calls where the server waits on the model reading documents (21-120 s each on a laptop, read one
 * after another: a PDF and the e-mail are two calls). Keep it above the backend's total wait (AI_TIMEOUT_MS,
 * up to 300 s, per paper), or the browser gives up while the server is still reading.
 */
export const MODEL_READ_TIMEOUT_MS = 600_000;

interface RequestOptions {
  body?: unknown;
  /** Set to false for login/refresh/logout, which need no access token. */
  auth?: boolean;
  /** Milliseconds before we give up. AI calls get more time. */
  timeoutMs?: number;
  /** A token other than the office session (the driver's): sent as is, never refreshed. */
  bearer?: string;
}

// --- session-expired notification -----------------------------------------

let onSessionExpired: (() => void) | null = null;

/** The AuthContext registers here to learn that the user must log in again. */
export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onSessionExpired = handler;
}

// --- low-level fetch --------------------------------------------------------

interface RawResponse {
  status: number;
  data: unknown;
}

async function send(method: string, path: string, options: RequestOptions, accessToken: string | null): Promise<RawResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 15_000);
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    const text = await response.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null; // not JSON (e.g. a proxy error page) - handled by the caller
    }
    return { status: response.status, data };
  } catch {
    // Status 0 either way (no answer), but our own timeout is not a dead connection: the server may still be working.
    if (controller.signal.aborted) throw new ApiError(0, "TIMEOUT", "The server is taking long to answer. Refresh in a minute: it may already be done.");
    throw new ApiError(0, "NETWORK_ERROR", "Cannot reach the server. Check your connection.");
  } finally {
    clearTimeout(timer);
  }
}

function toApiError(response: RawResponse): ApiError {
  const body = response.data as { error?: { code?: unknown; message?: unknown } } | null;
  const code = typeof body?.error?.code === "string" ? body.error.code : "UNKNOWN_ERROR";
  const message = typeof body?.error?.message === "string" ? body.error.message : "The server returned an error.";
  return new ApiError(response.status, code, message);
}

// --- refresh (single in-flight) ----------------------------------------------

let refreshInFlight: Promise<boolean> | null = null;

async function doRefresh(): Promise<boolean> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return false;

  const response = await send("POST", "/auth/refresh", { body: { refreshToken }, auth: false }, null);
  if (response.status === 200) {
    await saveSession(response.data as SessionTokens);
    return true;
  }
  if (response.status === 401) return false; // refresh token invalid, expired or revoked
  throw toApiError(response); // e.g. 429 or 500: not a reason to log the user out
}

/** Returns true when a new access token was obtained. */
function refreshSession(): Promise<boolean> {
  // All callers share one promise until it settles.
  refreshInFlight ??= doRefresh().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

// --- public function ---------------------------------------------------------

export async function apiRequest<T>(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, options: RequestOptions = {}): Promise<T> {
  const needsAuth = options.auth !== false && options.bearer === undefined;

  let response = await send(method, path, options, options.bearer ?? (needsAuth ? await getAccessToken() : null));

  if (response.status === 401 && needsAuth) {
    const refreshed = await refreshSession();
    if (!refreshed) {
      await clearSession();
      onSessionExpired?.();
      throw new ApiError(401, "SESSION_EXPIRED", "Your session has expired. Please log in again.");
    }
    // Repeat the original request ONCE with the new token.
    response = await send(method, path, options, await getAccessToken());
  }

  if (response.status >= 200 && response.status < 300) return response.data as T;
  throw toApiError(response);
}
