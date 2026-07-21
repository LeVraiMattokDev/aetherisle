import type { AuthResponse } from '@aether/shared';
import { API_URL, STORAGE } from '../lib/config';

/**
 * A small, typed fetch wrapper for the whole app. Responsibilities:
 *   • attach the Bearer access token;
 *   • transparently refresh a single time on 401 and retry;
 *   • surface the server's JSON error envelope as a typed `ApiError`.
 */

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// --- Token storage ---------------------------------------------------------

export const tokens = {
  access: (): string | null => localStorage.getItem(STORAGE.accessToken),
  refresh: (): string | null => localStorage.getItem(STORAGE.refreshToken),
  set(access: string, refresh: string): void {
    localStorage.setItem(STORAGE.accessToken, access);
    localStorage.setItem(STORAGE.refreshToken, refresh);
  },
  clear(): void {
    localStorage.removeItem(STORAGE.accessToken);
    localStorage.removeItem(STORAGE.refreshToken);
  },
};

/** Registered by the auth store so a failed refresh can force a logout. */
let onSessionLost: (() => void) | null = null;
export function setSessionLostHandler(fn: () => void): void {
  onSessionLost = fn;
}

// --- Core request ----------------------------------------------------------

async function parseError(res: Response): Promise<ApiError> {
  let code = 'HTTP_ERROR';
  let message = res.statusText || 'Request failed';
  let details: unknown;
  try {
    const data = (await res.json()) as { error?: { code?: string; message?: string; details?: unknown } };
    if (data.error) {
      code = data.error.code ?? code;
      message = data.error.message ?? message;
      details = data.error.details;
    }
  } catch {
    /* non-JSON body — keep the status text */
  }
  return new ApiError(res.status, code, message, details);
}

// De-duplicate concurrent refreshes into one in-flight promise.
let refreshInFlight: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  const refreshToken = tokens.refresh();
  if (!refreshToken) return false;
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch(`${API_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) return false;
        const data = (await res.json()) as AuthResponse;
        tokens.set(data.accessToken, data.refreshToken);
        return true;
      } catch {
        return false;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

async function request<T>(method: string, path: string, body?: unknown, retry = true): Promise<T> {
  const headers: Record<string, string> = {};
  // Only advertise a JSON body when we actually send one — an empty
  // application/json request is rejected by strict body parsers.
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const access = tokens.access();
  if (access) headers.Authorization = `Bearer ${access}`;

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  // Transparent one-shot refresh on an expired access token.
  if (res.status === 401 && retry && tokens.refresh()) {
    const refreshed = await tryRefresh();
    if (refreshed) return request<T>(method, path, body, false);
    tokens.clear();
    onSessionLost?.();
    throw await parseError(res);
  }

  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string): Promise<T> => request<T>('GET', path),
  post: <T>(path: string, body?: unknown): Promise<T> => request<T>('POST', path, body),
  patch: <T>(path: string, body?: unknown): Promise<T> => request<T>('PATCH', path, body),
  del: <T>(path: string): Promise<T> => request<T>('DELETE', path),
};
