jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    __store: store,
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => {
      if (v.length > 2048) throw new Error('SecureStore value too large');
      store.set(k, v);
    }),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});
import * as SecureStore from 'expo-secure-store';
import { secureStorage } from '@/lib/secureStorage';

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;

describe('secureStorage (native)', () => {
  beforeEach(() => store.clear());
  it('round-trips a session larger than the 2 KB SecureStore limit', async () => {
    const big = JSON.stringify({ access_token: 'x'.repeat(5000), user: { id: 'u' } });
    await secureStorage.setItem('sb-abc-auth-token', big);
    expect(await secureStorage.getItem('sb-abc-auth-token')).toBe(big);
    expect(store.size).toBeGreaterThan(2);
  });
  it('overwrites without leaving stale chunks', async () => {
    await secureStorage.setItem('k', 'a'.repeat(6000));
    await secureStorage.setItem('k', 'short');
    expect(await secureStorage.getItem('k')).toBe('short');
    expect([...store.keys()].sort()).toEqual(['k.0', 'k.n']);
  });
  it('removeItem clears everything', async () => {
    await secureStorage.setItem('k', 'a'.repeat(6000));
    await secureStorage.removeItem('k');
    expect(store.size).toBe(0);
    expect(await secureStorage.getItem('k')).toBeNull();
  });
  it('treats a partially written value as missing instead of crashing', async () => {
    store.set('k.n', '3');
    store.set('k.0', 'abc');
    expect(await secureStorage.getItem('k')).toBeNull();
  });
  it('returns null for unknown keys', async () => {
    expect(await secureStorage.getItem('nope')).toBeNull();
  });
});
