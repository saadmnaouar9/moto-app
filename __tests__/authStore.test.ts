import { useAuth, DEMO_USER } from '@/store/auth';

beforeEach(() => useAuth.setState({ status: 'signedOut', mode: 'supabase', user: null }));

describe('auth store', () => {
  it('demo mode signs in the demo user (dev builds only)', () => {
    useAuth.getState().enterDemo();
    expect(useAuth.getState()).toMatchObject({ status: 'signedIn', mode: 'demo', user: DEMO_USER });
  });
  it('signing out of demo mode returns to signedOut without touching Supabase', async () => {
    useAuth.getState().enterDemo();
    await useAuth.getState().signOut();
    expect(useAuth.getState()).toMatchObject({ status: 'signedOut', user: null });
  });
  it('renames the demo user locally', async () => {
    useAuth.getState().enterDemo();
    await useAuth.getState().setDisplayName('  Youssef  ');
    expect(useAuth.getState().user?.displayName).toBe('Youssef');
  });
  it('setUser flips status both ways', () => {
    useAuth.getState().setUser({ id: '1', email: 'a@b.co', displayName: null });
    expect(useAuth.getState().status).toBe('signedIn');
    useAuth.getState().setUser(null);
    expect(useAuth.getState().status).toBe('signedOut');
  });
});

describe('route-guard state transitions', () => {
  const user = { id: '1', email: 'a@b.co', displayName: 'A' };
  beforeEach(() => useAuth.setState({ status: 'loading', mode: 'supabase', user: null, sessionExpired: false }));

  it('starts in loading (the root layout keeps the splash screen up, so no login flash)', () => {
    expect(useAuth.getState().status).toBe('loading');
  });
  it('loading -> signedIn when a stored session is restored', () => {
    useAuth.getState().applyAuthEvent(user, 'INITIAL_SESSION');
    expect(useAuth.getState()).toMatchObject({ status: 'signedIn', sessionExpired: false });
  });
  it('loading -> signedOut (not "expired") when there never was a session', () => {
    useAuth.getState().applyAuthEvent(null, 'INITIAL_SESSION');
    expect(useAuth.getState()).toMatchObject({ status: 'signedOut', sessionExpired: false });
  });
  it('server-side SIGNED_OUT while signed in is flagged as an expired session', () => {
    useAuth.getState().applyAuthEvent(user, 'SIGNED_IN');
    useAuth.getState().applyAuthEvent(null, 'SIGNED_OUT');
    expect(useAuth.getState()).toMatchObject({ status: 'signedOut', user: null, sessionExpired: true });
  });
  it('signing in again clears the expired flag', () => {
    useAuth.setState({ status: 'signedOut', sessionExpired: true });
    useAuth.getState().applyAuthEvent(user, 'SIGNED_IN');
    expect(useAuth.getState().sessionExpired).toBe(false);
  });
  it('a refreshed token keeps the user signed in', () => {
    useAuth.getState().applyAuthEvent(user, 'SIGNED_IN');
    useAuth.getState().applyAuthEvent({ ...user, displayName: 'B' }, 'TOKEN_REFRESHED');
    expect(useAuth.getState()).toMatchObject({ status: 'signedIn', user: { displayName: 'B' } });
  });
  it('a user-initiated sign-out is never reported as expiry', async () => {
    jest.spyOn(require('@/features/auth/authService').authService, 'signOut').mockImplementation(async () => {
      useAuth.getState().applyAuthEvent(null, 'SIGNED_OUT'); // supabase emits this during signOut
    });
    useAuth.getState().applyAuthEvent(user, 'SIGNED_IN');
    await useAuth.getState().signOut();
    expect(useAuth.getState()).toMatchObject({ status: 'signedOut', sessionExpired: false });
  });
  it('sign-out clears local state even if the network call throws', async () => {
    jest.spyOn(require('@/features/auth/authService').authService, 'signOut').mockRejectedValue(new Error('offline'));
    useAuth.getState().applyAuthEvent(user, 'SIGNED_IN');
    await expect(useAuth.getState().signOut()).rejects.toThrow('offline');
    expect(useAuth.getState()).toMatchObject({ status: 'signedOut', user: null });
  });
  it('revalidate expires the session only on a definitive server answer', async () => {
    const svc = require('@/features/auth/authService').authService;
    useAuth.getState().applyAuthEvent(user, 'SIGNED_IN');
    jest.spyOn(svc, 'validateSession').mockResolvedValueOnce('unknown');
    await useAuth.getState().revalidate();
    expect(useAuth.getState().status).toBe('signedIn'); // offline: stay signed in
    jest.spyOn(svc, 'validateSession').mockResolvedValueOnce('expired');
    await useAuth.getState().revalidate();
    expect(useAuth.getState()).toMatchObject({ status: 'signedOut', sessionExpired: true });
  });
  it('demo mode ignores backend auth events', () => {
    useAuth.getState().enterDemo();
    useAuth.getState().applyAuthEvent(null, 'SIGNED_OUT');
    expect(useAuth.getState().status).toBe('signedIn');
  });
});
