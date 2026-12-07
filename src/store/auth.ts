import { AppState } from 'react-native';
import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import { authService, type AuthUser } from '@/features/auth/authService';
import { env } from '@/lib/env';

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';
export type AuthMode = 'supabase' | 'demo';

export const DEMO_USER: AuthUser = { id: 'demo-user', email: 'demo@motocare.app', displayName: 'Amine Benali' };

interface AuthState {
  status: AuthStatus;
  mode: AuthMode;
  user: AuthUser | null;
  /** True when the server ended the session (expired/revoked) rather than the user signing out. */
  sessionExpired: boolean;
  init: () => () => void;
  /** Applies a Supabase auth event. Exposed so the transition rules are unit-tested. */
  applyAuthEvent: (user: AuthUser | null, event: string) => void;
  revalidate: () => Promise<void>;
  setUser: (u: AuthUser | null) => void;
  enterDemo: () => void;
  signOut: () => Promise<void>;
  setDisplayName: (name: string) => Promise<void>;
}

let userInitiatedSignOut = false;

export const useAuth = create<AuthState>((set, get) => ({
  status: 'loading',
  mode: 'supabase',
  user: null,
  sessionExpired: false,

  applyAuthEvent: (user, event) => {
    const { mode, status } = get();
    if (mode === 'demo') return;
    if (user) {
      set({ status: 'signedIn', user, sessionExpired: false });
    } else if (event === 'SIGNED_OUT' && status === 'signedIn' && !userInitiatedSignOut) {
      // Signed in a moment ago, and the user did not ask to leave: the session ended server-side.
      set({ status: 'signedOut', user: null, sessionExpired: true });
    } else if (status !== 'signedIn' || event === 'SIGNED_OUT') {
      set({ status: 'signedOut', user: null });
    }
  },

  revalidate: async () => {
    if (get().mode === 'demo' || get().status !== 'signedIn') return;
    if ((await authService.validateSession()) === 'expired') {
      set({ status: 'signedOut', user: null, sessionExpired: true });
    }
  },

  init: () => {
    let cancelled = false;
    void authService.getSession().then((user) => {
      if (cancelled) return;
      set({ status: user ? 'signedIn' : 'signedOut', user, mode: 'supabase' });
    });
    const off = authService.onChange((user, event) => get().applyAuthEvent(user, event));
    // Supabase recommends pausing token refresh while backgrounded; on return, re-check the session.
    const sub = AppState.addEventListener('change', (s) => {
      if (!supabase) return;
      if (s === 'active') {
        void supabase.auth.startAutoRefresh();
        void get().revalidate();
      } else void supabase.auth.stopAutoRefresh();
    });
    return () => {
      cancelled = true;
      off();
      sub.remove();
    };
  },

  setUser: (user) => set({ user, status: user ? 'signedIn' : 'signedOut', mode: 'supabase', sessionExpired: false }),

  enterDemo: () => {
    if (!env.demoAllowed) return; // never available in production builds
    set({ status: 'signedIn', mode: 'demo', user: DEMO_USER, sessionExpired: false });
  },

  signOut: async () => {
    if (get().mode === 'demo') {
      set({ status: 'signedOut', user: null, mode: 'supabase', sessionExpired: false });
      return;
    }
    userInitiatedSignOut = true;
    try {
      await authService.signOut();
    } finally {
      // Even if the network call failed the local session is cleared by supabase-js; leave regardless.
      set({ status: 'signedOut', user: null, sessionExpired: false });
      userInitiatedSignOut = false;
    }
  },

  setDisplayName: async (name) => {
    const { mode, user } = get();
    if (!user) return;
    if (mode === 'demo') {
      set({ user: { ...user, displayName: name.trim() } });
      return;
    }
    set({ user: await authService.updateDisplayName(name) });
  },
}));
