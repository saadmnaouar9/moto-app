import type { GpsFix } from '@/domain/trips';

export type PermissionResult = 'granted' | 'denied' | 'blocked';

/** The only door to the device's location. Swappable so tests (and the browser suite) can drive it without a GPS chip. */
export interface LocationApi {
  /** Shows the system permission prompt (foreground only). Called ONLY after the user explicitly started tracking. */
  requestPermission(): Promise<PermissionResult>;
  /** Foreground position updates. `remove()` stops them. */
  watch(onFix: (fix: GpsFix) => void, onError: (e: unknown) => void): Promise<{ remove(): void }>;
}

/** expo-location, foreground only: no background task, no `requestBackgroundPermissionsAsync`, no foreground service. */
export const expoLocationApi: LocationApi = {
  async requestPermission() {
    const Location = await import('expo-location');
    const res = await Location.requestForegroundPermissionsAsync();
    if (res.status === 'granted') return 'granted';
    return res.canAskAgain === false ? 'blocked' : 'denied';
  },
  async watch(onFix, onError) {
    const Location = await import('expo-location');
    const sub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 2000, distanceInterval: 5 },
      (p) => onFix({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, t: p.timestamp }),
      (msg) => onError(new Error(String(msg))),
    );
    return { remove: () => sub.remove() };
  },
};

let current: LocationApi = expoLocationApi;
export const getLocationApi = () => current;
export const setLocationApi = (api: LocationApi) => { current = api; };
export const resetLocationApi = () => { current = expoLocationApi; };
