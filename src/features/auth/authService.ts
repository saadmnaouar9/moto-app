import * as Linking from 'expo-linking';
import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { AuthError, mapSupabaseError, parseAuthLink } from './errors';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string | null;
}

const redirectTo = () => Linking.createURL('auth-callback');

function toUser(u: { id: string; email?: string | null; user_metadata?: Record<string, unknown> }): AuthUser {
  const name = u.user_metadata?.display_name;
  return { id: u.id, email: u.email ?? '', displayName: typeof name === 'string' ? name : null };
}

function client() {
  if (!supabase) throw new AuthError('not_configured');
  return supabase;
}

/** Thin, typed wrapper so screens never touch the Supabase SDK directly (and demo mode can bypass it). */
export const authService = {
  isAvailable: () => !!supabase && env.isSupabaseConfigured,

  async getSession(): Promise<AuthUser | null> {
    if (!supabase) return null;
    try {
      const { data } = await supabase.auth.getSession();
      return data.session ? toUser(data.session.user) : null;
    } catch {
      return null;
    }
  },

  onChange(cb: (user: AuthUser | null, event: string) => void): () => void {
    if (!supabase) return () => undefined;
    const { data } = supabase.auth.onAuthStateChange((event, session) => cb(session ? toUser(session.user) : null, event));
    return () => data.subscription.unsubscribe();
  },

  /**
   * Asks the server whether the stored session is still valid (revoked, user deleted, refresh token expired).
   * Network failures return 'unknown' so being offline never logs anyone out.
   */
  async validateSession(): Promise<'valid' | 'expired' | 'unknown'> {
    if (!supabase) return 'unknown';
    try {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return 'expired';
      const { error } = await supabase.auth.getUser();
      if (!error) return 'valid';
      const e = error as { status?: number; name?: string };
      if (e.status === 401 || e.status === 403 || e.status === 404) return 'expired';
      return 'unknown';
    } catch {
      return 'unknown';
    }
  },

  async signIn(email: string, password: string): Promise<AuthUser> {
    try {
      const { data, error } = await client().auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      return toUser(data.user);
    } catch (e) {
      throw mapSupabaseError(e);
    }
  },

  /** `needsVerification` is true when the project requires email confirmation (no session returned). */
  async signUp(email: string, password: string, displayName: string): Promise<{ needsVerification: boolean; user: AuthUser | null }> {
    try {
      const { data, error } = await client().auth.signUp({
        email: email.trim(), password,
        options: { data: { display_name: displayName.trim() }, emailRedirectTo: redirectTo() },
      });
      if (error) throw error;
      // Supabase returns a user with no identities (instead of an error) when the email already exists.
      if (data.user && data.user.identities?.length === 0) throw new AuthError('user_exists');
      return { needsVerification: !data.session, user: data.session ? toUser(data.user!) : null };
    } catch (e) {
      throw mapSupabaseError(e);
    }
  },

  async resendVerification(email: string): Promise<void> {
    try {
      const { error } = await client().auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: redirectTo() } });
      if (error) throw error;
    } catch (e) {
      throw mapSupabaseError(e);
    }
  },

  async sendPasswordReset(email: string): Promise<void> {
    try {
      const { error } = await client().auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectTo() });
      if (error) throw error;
    } catch (e) {
      throw mapSupabaseError(e);
    }
  },

  async signOut(): Promise<void> {
    if (!supabase) return;
    await supabase.auth.signOut();
  },

  async updateDisplayName(name: string): Promise<AuthUser> {
    try {
      const c = client();
      const { data, error } = await c.auth.updateUser({ data: { display_name: name.trim() } });
      if (error) throw error;
      const { error: pErr } = await c.from('profiles').update({ display_name: name.trim() }).eq('id', data.user.id);
      if (pErr) throw pErr;
      return toUser(data.user);
    } catch (e) {
      throw mapSupabaseError(e);
    }
  },

  /** Completes email verification / password-reset links that open the app. */
  async handleDeepLink(url: string): Promise<boolean> {
    if (!supabase) return false;
    const p = parseAuthLink(url);
    if (p.error) throw new AuthError('unknown', p.error);
    try {
      if (p.code) {
        const { error } = await supabase.auth.exchangeCodeForSession(p.code);
        if (error) throw error;
        return true;
      }
      if (p.accessToken && p.refreshToken) {
        const { error } = await supabase.auth.setSession({ access_token: p.accessToken, refresh_token: p.refreshToken });
        if (error) throw error;
        return true;
      }
    } catch (e) {
      throw mapSupabaseError(e);
    }
    return false;
  },
};
