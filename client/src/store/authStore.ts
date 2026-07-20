import { create } from 'zustand';
import type { PublicUser } from '@aether/shared';
import { ApiError, setSessionLostHandler, tokens } from '../api/client';
import { authApi } from '../api/endpoints';

type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'guest';

interface AuthState {
  user: PublicUser | null;
  status: AuthStatus;
  error: string | null;
  /** Restore a session from persisted tokens on app start. */
  bootstrap: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  status: 'idle',
  error: null,

  bootstrap: async () => {
    if (!tokens.access() && !tokens.refresh()) {
      set({ status: 'guest' });
      return;
    }
    set({ status: 'loading' });
    try {
      const { user } = await authApi.me();
      set({ user, status: 'authenticated', error: null });
    } catch {
      tokens.clear();
      set({ user: null, status: 'guest' });
    }
  },

  login: async (username, password) => {
    set({ status: 'loading', error: null });
    try {
      const res = await authApi.login(username, password);
      tokens.set(res.accessToken, res.refreshToken);
      set({ user: res.user, status: 'authenticated' });
    } catch (err) {
      set({ status: 'guest', error: err instanceof ApiError ? err.message : 'Login failed' });
      throw err;
    }
  },

  register: async (username, password) => {
    set({ status: 'loading', error: null });
    try {
      const res = await authApi.register(username, password);
      tokens.set(res.accessToken, res.refreshToken);
      set({ user: res.user, status: 'authenticated' });
    } catch (err) {
      set({ status: 'guest', error: err instanceof ApiError ? err.message : 'Registration failed' });
      throw err;
    }
  },

  logout: async () => {
    const refresh = tokens.refresh();
    if (refresh) await authApi.logout(refresh).catch(() => undefined);
    tokens.clear();
    set({ user: null, status: 'guest', error: null });
  },

  clearError: () => set({ error: null }),
}));

// If a token refresh fails mid-session, drop the user back to the login screen.
setSessionLostHandler(() => {
  useAuthStore.setState({ user: null, status: 'guest', error: 'Your session expired. Please sign in again.' });
});
