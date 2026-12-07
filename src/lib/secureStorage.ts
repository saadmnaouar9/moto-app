import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Supabase session storage. SecureStore (Keychain / Keystore) rejects values over ~2 KB and a
 * session JSON can exceed that, so values are split into chunks. On web, SecureStore does not
 * exist, so AsyncStorage (localStorage) is used instead.
 */
const CHUNK = 1800;
const native = Platform.OS !== 'web';
const safeKey = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, '_');

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    if (!native) return AsyncStorage.getItem(key);
    const k = safeKey(key);
    const count = await SecureStore.getItemAsync(`${k}.n`);
    if (count === null) return null;
    const parts: string[] = [];
    for (let i = 0; i < Number(count); i++) {
      const p = await SecureStore.getItemAsync(`${k}.${i}`);
      if (p === null) return null; // partial write: treat as signed out rather than crash
      parts.push(p);
    }
    return parts.join('');
  },
  async setItem(key: string, value: string): Promise<void> {
    if (!native) return AsyncStorage.setItem(key, value);
    const k = safeKey(key);
    await secureStorage.removeItem(key);
    const chunks = value.match(new RegExp(`.{1,${CHUNK}}`, 'gs')) ?? [''];
    for (let i = 0; i < chunks.length; i++) await SecureStore.setItemAsync(`${k}.${i}`, chunks[i]);
    await SecureStore.setItemAsync(`${k}.n`, String(chunks.length));
  },
  async removeItem(key: string): Promise<void> {
    if (!native) return AsyncStorage.removeItem(key);
    const k = safeKey(key);
    const count = Number((await SecureStore.getItemAsync(`${k}.n`)) ?? 0);
    for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${k}.${i}`);
    await SecureStore.deleteItemAsync(`${k}.n`);
  },
};
