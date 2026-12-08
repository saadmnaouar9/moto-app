import { AppState } from 'react-native';
import { GPS, type GpsFix } from '@/domain/trips';
import { resetLocationApi, setLocationApi, type LocationApi, type PermissionResult } from '@/features/trips/locationApi';
import { setSessionStorage } from '@/features/trips/sessionStore';
import { useTracker } from '@/features/trips/tracker';

/** A controllable fake of the device location API (no real GPS is involved in any of these tests). */
function fakeApi(perm: PermissionResult = 'granted') {
  const calls = { permission: 0, watch: 0, removed: 0 };
  let onFix: (f: GpsFix) => void = () => undefined;
  let onError: (e: unknown) => void = () => undefined;
  const api: LocationApi = {
    async requestPermission() { calls.permission++; return perm; },
    async watch(f, e) { calls.watch++; onFix = f; onError = e; return { remove: () => { calls.removed++; } }; },
  };
  return { api, calls, emit: (f: GpsFix) => onFix(f), fail: () => onError(new Error('gps off')) };
}
const T0 = Date.now();
const fix = (i: number, o: Partial<GpsFix> = {}): GpsFix => ({ lat: 33.5 + i * 0.001, lng: -7.6, accuracy: 8, t: T0 + i * 5000, ...o });
const st = () => useTracker.getState();

beforeEach(() => { let v: string | null = null; setSessionStorage({ read: async () => v, write: async (x) => { v = x; }, remove: async () => { v = null; } }); });
afterEach(() => { useTracker.getState().discard(); resetLocationApi(); });

describe('consent and permission', () => {
  it('never starts without explicit consent and never touches the location API', async () => {
    const f = fakeApi();
    setLocationApi(f.api);
    await expect(st().start('moto-001', {} as never)).rejects.toThrow(/consent/i);
    await expect(st().start('moto-001', { consent: false })).rejects.toThrow(/consent/i);
    expect(f.calls).toEqual({ permission: 0, watch: 0, removed: 0 });
    expect(st().phase).toBe('idle');
  });
  it('permission is requested only when tracking is started (not at import / idle)', async () => {
    const f = fakeApi();
    setLocationApi(f.api);
    expect(f.calls.permission).toBe(0);
    await st().start('moto-001', { consent: true });
    expect(f.calls.permission).toBe(1);
    expect(st().phase).toBe('tracking');
    expect(st().motorcycleId).toBe('moto-001');
  });
  it('denied: stays idle-like, no watcher, no session, can retry', async () => {
    const f = fakeApi('denied');
    setLocationApi(f.api);
    await st().start('moto-001', { consent: true });
    expect(st().phase).toBe('denied');
    expect(st().session).toBeNull();
    expect(f.calls.watch).toBe(0);
    setLocationApi(fakeApi('granted').api);
    await st().start('moto-001', { consent: true });
    expect(st().phase).toBe('tracking');
  });
  it('blocked ("don\'t ask again") is reported separately so the UI can point to settings', async () => {
    setLocationApi(fakeApi('blocked').api);
    await st().start('moto-001', { consent: true });
    expect(st().phase).toBe('blocked');
  });
  it('a failing location provider ends in an error state, not a stuck spinner', async () => {
    setLocationApi({ requestPermission: async () => 'granted', watch: async () => { throw new Error('boom'); } });
    await st().start('moto-001', { consent: true });
    expect(st().phase).toBe('error');
    expect(st().session).toBeNull();
  });
});

describe('tracking lifecycle', () => {
  it('records validated fixes, counts distance, and stop() moves to review and releases the watcher', async () => {
    const f = fakeApi();
    setLocationApi(f.api);
    await st().start('moto-001', { consent: true });
    f.emit(fix(0)); f.emit(fix(1)); f.emit(fix(2));
    expect(st().session!.accepted).toBe(3);
    expect(st().session!.distanceKm).toBeCloseTo(0.2224, 3);
    st().stop();
    expect(st().phase).toBe('review');
    expect(f.calls.removed).toBe(1);
    expect(st().stoppedAt).not.toBeNull();
    f.emit(fix(3)); // late event after stop must be ignored
    expect(st().session!.accepted).toBe(3);
  });
  it('poor accuracy readings are counted but add nothing', async () => {
    const f = fakeApi();
    setLocationApi(f.api);
    await st().start('moto-001', { consent: true });
    f.emit(fix(0)); f.emit(fix(1, { accuracy: 90 })); f.emit(fix(2, { accuracy: 90 }));
    expect(st().session).toMatchObject({ accepted: 1, rejectedAccuracy: 2, distanceKm: 0 });
    expect(st().lastOutcome).toBe('poorAccuracy');
  });
  it('a GPS interruption starts a new segment and is counted; the gap adds no distance', async () => {
    const f = fakeApi();
    setLocationApi(f.api);
    await st().start('moto-001', { consent: true });
    f.emit(fix(0)); f.emit(fix(1));
    const km = st().session!.distanceKm;
    f.emit({ ...fix(30), t: T0 + 5000 + GPS.gapMs + 1000 });
    expect(st().session!.interruptions).toBe(1);
    expect(st().session!.distanceKm).toBe(km);
  });
  it('provider errors raise a flag that clears on the next reading', async () => {
    const f = fakeApi();
    setLocationApi(f.api);
    await st().start('moto-001', { consent: true });
    f.emit(fix(0));
    f.fail();
    expect(st().providerError).toBe(true);
    f.emit(fix(1));
    expect(st().providerError).toBe(false);
  });
  it('leaving the foreground is flagged (tracking is foreground-only)', async () => {
    const f = fakeApi();
    setLocationApi(f.api);
    let handler: (s: string) => void = () => undefined;
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, h: (s: string) => void) => { handler = h; return { remove: jest.fn() }; }) as never);
    await st().start('moto-001', { consent: true });
    expect(st().backgrounded).toBe(false);
    handler('background');
    expect(st().backgrounded).toBe(true);
    spy.mockRestore();
  });
  it('discard throws the session away and releases the watcher (while tracking and in review)', async () => {
    const f = fakeApi();
    setLocationApi(f.api);
    await st().start('moto-001', { consent: true });
    f.emit(fix(0)); f.emit(fix(1));
    st().discard();
    expect(st()).toMatchObject({ phase: 'idle', session: null, motorcycleId: null });
    expect(f.calls.removed).toBe(1);
    await st().start('moto-001', { consent: true });
    f.emit(fix(0)); f.emit(fix(1));
    st().stop();
    st().discard();
    expect(st().phase).toBe('idle');
  });
  it('a second start while tracking is ignored (one session at a time)', async () => {
    const f = fakeApi();
    setLocationApi(f.api);
    await st().start('moto-001', { consent: true });
    await st().start('moto-002', { consent: true });
    expect(f.calls.permission).toBe(1);
    expect(st().motorcycleId).toBe('moto-001');
  });
  it('does not use background location anywhere (static guarantee)', () => {
    const fs = jest.requireActual('fs') as { readFileSync(path: string, enc: string): string };
    const root = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
    const code = ['locationApi.ts', 'tracker.ts'].map((f) => fs.readFileSync(`${root}/src/features/trips/${f}`, 'utf8')).join(' ').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/requestBackgroundPermissions|startLocationUpdatesAsync|TaskManager|foregroundService|allowsBackgroundLocationUpdates/);
    expect(code).toMatch(/requestForegroundPermissionsAsync/);
  });
});
