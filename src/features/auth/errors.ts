export type AuthErrorCode =
  | 'invalid_credentials' | 'email_not_confirmed' | 'user_exists' | 'weak_password'
  | 'rate_limited' | 'network' | 'not_configured' | 'unknown';

export class AuthError extends Error {
  constructor(public code: AuthErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'AuthError';
  }
}

/** Maps Supabase auth errors (stable `code`, fallback to message heuristics) to our codes. */
export function mapSupabaseError(e: unknown): AuthError {
  if (e instanceof AuthError) return e;
  const err = (e ?? {}) as { code?: string; message?: string; status?: number; name?: string };
  const msg = (err.message ?? '').toLowerCase();
  switch (err.code) {
    case 'invalid_credentials': return new AuthError('invalid_credentials');
    case 'email_not_confirmed': return new AuthError('email_not_confirmed');
    case 'user_already_exists':
    case 'email_exists': return new AuthError('user_exists');
    case 'weak_password': return new AuthError('weak_password');
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit': return new AuthError('rate_limited');
  }
  if (err.status === 429) return new AuthError('rate_limited');
  if (msg.includes('invalid login')) return new AuthError('invalid_credentials');
  if (msg.includes('not confirmed')) return new AuthError('email_not_confirmed');
  if (msg.includes('already registered')) return new AuthError('user_exists');
  if (err.name === 'AuthRetryableFetchError' || msg.includes('network') || msg.includes('failed to fetch')) return new AuthError('network');
  return new AuthError('unknown', err.message);
}

/** Extracts the PKCE `code` (or implicit tokens) from an auth deep link such as motocare://auth-callback?code=… */
export function parseAuthLink(url: string): { code?: string; accessToken?: string; refreshToken?: string; error?: string } {
  const q = url.indexOf('?');
  const h = url.indexOf('#');
  const params = new URLSearchParams([q >= 0 ? url.slice(q + 1, h >= 0 && h > q ? h : undefined) : '', h >= 0 ? url.slice(h + 1) : ''].filter(Boolean).join('&'));
  return {
    code: params.get('code') ?? undefined,
    accessToken: params.get('access_token') ?? undefined,
    refreshToken: params.get('refresh_token') ?? undefined,
    error: params.get('error_description') ?? params.get('error') ?? undefined,
  };
}
