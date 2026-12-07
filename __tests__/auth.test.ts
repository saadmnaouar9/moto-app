import { AuthError, mapSupabaseError, parseAuthLink } from '@/features/auth/errors';
import { forgotSchema, loginSchema, signupSchema } from '@/features/auth/schemas';

const firstError = (r: { success: boolean; error?: { issues: { message: string; path: PropertyKey[] }[] } }) => r.error?.issues[0];

describe('auth validation', () => {
  it('accepts a valid signup', () => {
    expect(signupSchema.safeParse({ displayName: 'Amine B', email: ' amine@example.ma ', password: 'Moto2026x', confirm: 'Moto2026x' }).success).toBe(true);
  });
  it.each([
    ['short', 'abc1', 'auth.errors.passwordShort'],
    ['no digit', 'abcdefgh', 'auth.errors.passwordDigit'],
    ['no letter', '12345678', 'auth.errors.passwordLetter'],
  ])('rejects password with %s', (_n, pw, key) => {
    const r = signupSchema.safeParse({ displayName: 'Amine', email: 'a@b.co', password: pw, confirm: pw });
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.message)).toContain(key);
  });
  it('flags mismatching confirmation on the confirm field', () => {
    const r = signupSchema.safeParse({ displayName: 'Amine', email: 'a@b.co', password: 'Moto2026x', confirm: 'Moto2026y' });
    expect(firstError(r)).toMatchObject({ message: 'auth.errors.passwordMismatch', path: ['confirm'] });
  });
  it('rejects invalid and empty emails with distinct messages', () => {
    expect(firstError(loginSchema.safeParse({ email: '', password: 'x' }))?.message).toBe('auth.errors.emailRequired');
    expect(firstError(forgotSchema.safeParse({ email: 'not-an-email' }))?.message).toBe('auth.errors.emailInvalid');
  });
  it('requires a name of 2+ characters', () => {
    expect(firstError(signupSchema.safeParse({ displayName: 'A', email: 'a@b.co', password: 'Moto2026x', confirm: 'Moto2026x' }))?.message).toBe('auth.errors.nameShort');
  });
});

describe('mapSupabaseError', () => {
  it.each([
    [{ code: 'invalid_credentials' }, 'invalid_credentials'],
    [{ code: 'email_not_confirmed' }, 'email_not_confirmed'],
    [{ code: 'user_already_exists' }, 'user_exists'],
    [{ code: 'weak_password' }, 'weak_password'],
    [{ code: 'over_email_send_rate_limit' }, 'rate_limited'],
    [{ status: 429 }, 'rate_limited'],
    [{ message: 'Invalid login credentials' }, 'invalid_credentials'],
    [{ name: 'AuthRetryableFetchError', message: 'Failed to fetch' }, 'network'],
    [{ message: 'weird' }, 'unknown'],
    [null, 'unknown'],
  ])('%j -> %s', (input, code) => {
    expect(mapSupabaseError(input).code).toBe(code);
  });
  it('passes AuthError through untouched', () => {
    const e = new AuthError('not_configured');
    expect(mapSupabaseError(e)).toBe(e);
  });
});

describe('parseAuthLink', () => {
  it('reads a PKCE code from the query string', () => {
    expect(parseAuthLink('motocare://auth-callback?code=abc123')).toMatchObject({ code: 'abc123' });
  });
  it('reads implicit tokens from the fragment', () => {
    expect(parseAuthLink('motocare://auth-callback#access_token=AT&refresh_token=RT')).toMatchObject({ accessToken: 'AT', refreshToken: 'RT' });
  });
  it('surfaces provider errors', () => {
    expect(parseAuthLink('motocare://auth-callback?error=access_denied&error_description=Link+expired').error).toBe('Link expired');
  });
  it('returns nothing usable for a bare link', () => {
    expect(parseAuthLink('motocare://auth-callback')).toEqual({ code: undefined, accessToken: undefined, refreshToken: undefined, error: undefined });
  });
});

import { initials } from '@/features/auth/initials';
describe('initials', () => {
  it.each([
    ['Amine Benali', 'a@b.co', 'AB'],
    ['Amine', 'a@b.co', 'A'],
    ['Amine (démo)', 'a@b.co', 'AD'],
    ['  youssef   el  idrissi ', '', 'YI'],
    ['سارة المنصوري', '', 'سا'],
    ['', 'karim@x.ma', 'K'],
    [null, '', '?'],
    ['(((', '', '?'],
  ])('%j / %j -> %s', (name, email, out) => expect(initials(name, email)).toBe(out));
});
