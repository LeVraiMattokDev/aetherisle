/** Client runtime config, sourced from Vite env vars (with sensible fallbacks). */
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';
export const WS_URL = import.meta.env.VITE_WS_URL ?? 'ws://localhost:4000/ws';

/** LocalStorage keys for persisted auth tokens. */
export const STORAGE = {
  accessToken: 'aether.accessToken',
  refreshToken: 'aether.refreshToken',
} as const;
