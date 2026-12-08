import { Platform } from 'react-native';
import { secureStorage } from '@/lib/secureStorage';

/**
 * Where the unfinished tracking session is kept.
 *  - Native: the OS secure store (iOS Keychain / Android Keystore-backed), through the app's chunking `secureStorage`,
 *    so location data is not left in plain app storage.
 *  - Web (development / demo only): `sessionStorage`, which disappears when the tab is closed, never `localStorage`.
 * Swappable so tests can use memory.
 */
export interface SessionStorage {
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
  remove(): Promise<void>;
}

const KEY = 'motocare.unfinished-trip';

export const defaultSessionStorage: SessionStorage = {
  async read() {
    if (Platform.OS !== 'web') return secureStorage.getItem(KEY);
    return typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(KEY);
  },
  async write(value) {
    if (Platform.OS !== 'web') return secureStorage.setItem(KEY, value);
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(KEY, value);
  },
  async remove() {
    if (Platform.OS !== 'web') return secureStorage.removeItem(KEY);
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(KEY);
  },
};

let current: SessionStorage = defaultSessionStorage;
export const getSessionStorage = () => current;
export const setSessionStorage = (s: SessionStorage) => { current = s; };
export const resetSessionStorage = () => { current = defaultSessionStorage; };
