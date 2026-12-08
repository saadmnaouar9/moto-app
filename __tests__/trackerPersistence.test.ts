import { GPS, newSession, applyFix, type GpsFix } from '@/domain/trips';
import { resetLocationApi, setLocationApi, type LocationApi, type PermissionResult } from '@/features/trips/locationApi';
import { MAX_AGE_MS, MAX_STORED_POINTS, parsePersisted, serializeSession } from '@/features/trips/persist';
import { resetSessionStorage, setSessionStorage, type SessionStorage } from '@/features/trips/sessionStore';
import { flushPersistence, useTracker } from '@/features/trips/tracker';
import { useAuth } from '@/store/auth';

/** In-memory stand-in for the OS secure store, with counters and failure switches. */
function memStore(initial: string | null = null) {
  const s = { value: initial, writes: 0, removes: 0, failWrite: false, failRemove: false, failRead: false };
  const api: SessionStorage = {
    async read() { if (s.failRead) throw new Error('read'); return s.value; },
    async write(v) { if (s.failWrite) throw new Error('write'); s.writes++; s.value = v; },
    async remove() { if (s.failRemove) throw new Error('remove'); s.removes++; s.value = null; },
  };
  return { s, api };
}
function fakeApi(perm: PermissionResult = 'granted') {
  const calls = { permission: 0, watch: 0, removed: 0 };
  let onFix: (f: GpsFix) => void = () => undefined;
  const api: LocationApi = {
    async requestPermission() { calls.permission++; return perm; },
    async watch(f) { calls.watch++; onFix = f; return { remove: () => { calls.removed++; } }; },
  };
  return { api, calls, emit: (f: GpsFix) => onFix(f) };
}
const setUser = (id: string | null) => useAuth.setState({ status: id ? 'signedIn' : 'signedOut', mode: 'demo', user: id ? { id, email: 'a@b.c', displayName: 'A' } : null } as never);
const st = () => useTracker.getState();
let T0 = Date.now();
const fix = (i: number, o: Partial<GpsFix> = {}): GpsFix => ({ lat: 33.5 + i * 0.0002, lng: -7.6, accuracy: 8, t: T0 + i * 3000, ...o });
let mem: ReturnType<typeof memStore>;

beforeEach(() => {
  T0 = Date.now() - 60_000;
  setUser('u1');
  mem = memStore();
  setSessionStorage(mem.api);
  setLocationApi(fakeApi().api);
});
afterEach(async () => { st().discard(); await flushPersistence(); resetLocationApi(); resetSessionStorage(); jest.useRealTimers(); });

/** Tracks n fixes with the fake GPS and returns it. */
async function track(n = 6, perm: PermissionResult = 'granted') {
  const f = fakeApi(perm);
  setLocationApi(f.api);
  await st().start('moto-001', { consent: true });
  for (let i = 0; i < n; i++) f.emit(fix(i));
  await flushPersistence();
  return f;
}
/** "The app was killed and reopened": memory is gone, the local copy is not. */
const restart = () => { st().forget(); };

describe('serialisation and validation (pure)', () => {
  const sessionWith = (n: number) => {
    let s = newSession(T0);
    for (let i = 0; i < n; i++) s = applyFix(s, fix(i, { lat: 33.5 + i * 0.0001, lng: -7.6 + Math.sin(i / 7) * 0.0003, t: T0 + i * 3000 })).session;
    return s;
  };
  const rec = (n = 10) => ({ userId: 'u1', motorcycleId: 'moto-001', phase: 'tracking' as const, stoppedAt: null, session: sessionWith(n) });

  it('round-trips distance, counters and timestamps', () => {
    const r = rec(10);
    const out = parsePersisted(serializeSession(r, T0 + 1000), { userId: 'u1', now: T0 + 2000 });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.value.session.distanceKm).toBe(r.session.distanceKm);
    expect(out.value.session.accepted).toBe(r.session.accepted);
    expect(out.value.session.startedAt).toBe(r.session.startedAt);
    expect(out.value.session.points).toHaveLength(r.session.points.length);
    expect(out.value).toMatchObject({ userId: 'u1', motorcycleId: 'moto-001', phase: 'tracking', savedAt: T0 + 1000 });
  });
  it('stores a bounded number of points but keeps first/last and the exact distance', () => {
    const r = rec(2500);
    const raw = serializeSession(r, T0);
    const out = parsePersisted(raw, { userId: 'u1', now: T0 });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.value.session.points.length).toBeLessThanOrEqual(MAX_STORED_POINTS);
    expect(out.value.session.points[0]).toEqual(r.session.points[0]);
    expect(out.value.session.points.at(-1)).toEqual(r.session.points.at(-1));
    expect(out.value.session.distanceKm).toBe(r.session.distanceKm);
    expect(raw.length).toBeLessThan(80_000);
  });
  it.each([
    ['null', null],
    ['empty string', ''],
    ['not JSON', '{oops'],
    ['JSON but not an object', '42'],
    ['wrong version', JSON.stringify({ v: 99 })],
    ['missing session', JSON.stringify({ v: 1, userId: 'u1', motorcycleId: 'm', phase: 'tracking', savedAt: 1, stoppedAt: null })],
  ])('rejects %s', (_n, raw) => {
    expect(parsePersisted(raw as string | null, { userId: 'u1', now: T0 })).toEqual({ ok: false, reason: 'corrupt' });
  });
  const mutate = (fn: (o: Record<string, any>) => void) => { const o = JSON.parse(serializeSession(rec(8), T0)); fn(o); return JSON.stringify(o); }; // eslint-disable-line @typescript-eslint/no-explicit-any
  it.each([
    ['latitude out of range', (o: any) => { o.session.points[2].lat = 123; }], // eslint-disable-line @typescript-eslint/no-explicit-any
    ['negative distance', (o: any) => { o.session.distanceKm = -4; }], // eslint-disable-line @typescript-eslint/no-explicit-any
    ['fractional counter', (o: any) => { o.session.accepted = 2.5; }], // eslint-disable-line @typescript-eslint/no-explicit-any
    ['string timestamp', (o: any) => { o.session.startedAt = 'yesterday'; }], // eslint-disable-line @typescript-eslint/no-explicit-any
    ['segments going backwards', (o: any) => { o.session.points[3].seg = 0; o.session.points[4].seg = 1; o.session.points[5].seg = 0; }], // eslint-disable-line @typescript-eslint/no-explicit-any
    ['time going backwards', (o: any) => { o.session.points[4].t = 5; }], // eslint-disable-line @typescript-eslint/no-explicit-any
    ['points without any accepted count', (o: any) => { o.session.accepted = 0; }], // eslint-disable-line @typescript-eslint/no-explicit-any
    ['unknown phase', (o: any) => { o.phase = 'dancing'; }], // eslint-disable-line @typescript-eslint/no-explicit-any
    ['absurd number of points', (o: any) => { o.session.points = Array.from({ length: 2500 }, (_, i) => ({ lat: 1, lng: 1, t: i, seg: 0 })); }], // eslint-disable-line @typescript-eslint/no-explicit-any
  ])('rejects inconsistent data: %s', (_n, fn) => {
    expect(parsePersisted(mutate(fn), { userId: 'u1', now: T0 })).toEqual({ ok: false, reason: 'corrupt' });
  });
  it('rejects another user\'s session and a stale one', () => {
    const raw = serializeSession(rec(), T0);
    expect(parsePersisted(raw, { userId: 'someone-else', now: T0 })).toEqual({ ok: false, reason: 'otherUser' });
    expect(parsePersisted(raw, { userId: 'u1', now: T0 + MAX_AGE_MS + 1000 })).toEqual({ ok: false, reason: 'expired' });
    expect(parsePersisted(raw, { userId: 'u1', now: T0 + MAX_AGE_MS - 1000 }).ok).toBe(true);
  });
});

describe('breakNext (resumed sessions never bridge the closed period)', () => {
  it('the first accepted point after breakNext starts a new segment, even a few seconds later, and adds no distance', () => {
    let s = newSession(T0);
    s = applyFix(s, fix(0)).session; s = applyFix(s, fix(1)).session;
    const km = s.distanceKm;
    const r = applyFix({ ...s, breakNext: true }, fix(2));
    expect(r.outcome).toBe('afterGap');
    expect(r.session.distanceKm).toBe(km);
    expect(r.session.interruptions).toBe(1);
    expect(r.session.points.at(-1)!.seg).toBe(s.points.at(-1)!.seg + 1);
    expect(r.session.breakNext).toBe(false);
    expect(applyFix(r.session, fix(3)).outcome).toBe('accepted'); // normal from then on
  });
  it('poor readings do not consume the break', () => {
    let s = newSession(T0);
    s = applyFix(s, fix(0)).session;
    const r = applyFix({ ...s, breakNext: true }, fix(1, { accuracy: 200 }));
    expect(r.session.breakNext).toBe(true);
  });
  it('the 90 s gap rule is unchanged', () => {
    let s = newSession(T0);
    s = applyFix(s, fix(0)).session;
    expect(applyFix(s, { ...fix(1), t: T0 + GPS.gapMs + 1 }).outcome).toBe('afterGap');
  });
});

describe('saving the unfinished session locally', () => {
  it('writes when tracking starts producing points, in the secure-store shape, tied to the user', async () => {
    await track(4);
    expect(mem.s.value).not.toBeNull();
    const rec = JSON.parse(mem.s.value!);
    expect(rec).toMatchObject({ v: 1, userId: 'u1', motorcycleId: 'moto-001', phase: 'tracking' });
    expect(rec.session.points.length).toBeGreaterThan(0);
  });
  it('does not hammer storage: many fixes in a burst cause only a few writes', async () => {
    jest.useFakeTimers();
    const f = fakeApi();
    setLocationApi(f.api);
    await st().start('moto-001', { consent: true });
    const before = mem.s.writes;
    for (let i = 0; i < 80; i++) f.emit(fix(i));
    await flushPersistence();
    expect(mem.s.writes - before).toBeLessThanOrEqual(3);
    expect(JSON.parse(mem.s.value!).session.accepted).toBe(80);
  });
  it('stopping saves the review state; nothing is written while idle', async () => {
    expect(mem.s.writes).toBe(0);
    await track(5);
    st().stop();
    await flushPersistence();
    expect(JSON.parse(mem.s.value!)).toMatchObject({ phase: 'review' });
  });
  it('a failing write never breaks tracking', async () => {
    mem.s.failWrite = true;
    const f = await track(4);
    f.emit(fix(5));
    expect(st().phase).toBe('tracking');
    expect(st().session!.accepted).toBeGreaterThan(3);
  });
  it('without a signed-in user nothing is stored', async () => {
    setUser(null);
    await track(4);
    expect(mem.s.value).toBeNull();
  });
});

describe('recovery after the app was killed', () => {
  it('restores an interrupted session as RECOVERED: not tracking, no GPS started, no permission asked', async () => {
    await track(6);
    const before = st().session!;
    restart();
    expect(st().phase).toBe('idle');
    const f = fakeApi();
    setLocationApi(f.api);
    expect(await st().restore()).toBe('restored');
    expect(st().phase).toBe('recovered');
    expect(st().restored).toBe(true);
    expect(st().motorcycleId).toBe('moto-001');
    expect(st().session!.distanceKm).toBe(before.distanceKm);
    expect(st().session!.accepted).toBe(before.accepted);
    expect(st().session!.startedAt).toBe(before.startedAt);
    expect(f.calls).toEqual({ permission: 0, watch: 0, removed: 0 }); // consent rule: restoring never touches the GPS
    f.emit(fix(50)); // nothing is listening, so nothing is recorded
    expect(st().session!.accepted).toBe(before.accepted);
  });
  it('resume needs explicit consent, then asks for permission and starts a NEW segment (closed period not counted)', async () => {
    await track(6);
    const km = st().session!.distanceKm;
    const lastSeg = st().session!.points.at(-1)!.seg;
    restart();
    await st().restore();
    const f = fakeApi();
    setLocationApi(f.api);
    await expect(st().resume({} as never)).rejects.toThrow(/consent/i);
    await expect(st().resume({ consent: false })).rejects.toThrow(/consent/i);
    expect(f.calls.permission).toBe(0);
    await st().resume({ consent: true });
    expect(f.calls.permission).toBe(1);
    expect(st().phase).toBe('tracking');
    expect(st().session!.distanceKm).toBe(km);
    f.emit(fix(60, { lat: 34.2 })); // far away, seconds after the last point: must NOT be bridged
    expect(st().session!.distanceKm).toBe(km);
    expect(st().session!.interruptions).toBe(1);
    expect(st().session!.points.at(-1)!.seg).toBe(lastSeg + 1);
    f.emit(fix(61, { lat: 34.2002 }));
    expect(st().session!.distanceKm).toBeGreaterThan(km);
  });
  it('resume refused by the user keeps the recovered session and the local copy', async () => {
    await track(6);
    restart();
    await st().restore();
    setLocationApi(fakeApi('denied').api);
    await st().resume({ consent: true });
    expect(st().phase).toBe('recovered');
    expect(st().resumeFailure).toBe('denied');
    expect(st().session!.accepted).toBe(6);
    await flushPersistence();
    expect(mem.s.value).not.toBeNull();
    setLocationApi(fakeApi('blocked').api);
    await st().resume({ consent: true });
    expect(st().resumeFailure).toBe('blocked');
    setLocationApi({ requestPermission: async () => 'granted', watch: async () => { throw new Error('boom'); } });
    await st().resume({ consent: true });
    expect(st().phase).toBe('recovered');
    expect(st().resumeFailure).toBe('error');
  });
  it('finishing a recovered session goes to review, ending at the last recorded position (not "now")', async () => {
    await track(6);
    const last = st().session!.lastFixAt;
    restart();
    await st().restore();
    st().finishRecovered();
    expect(st().phase).toBe('review');
    expect(st().stoppedAt).toBe(last);
    expect(st().restored).toBe(true);
  });
  it('a reviewed-but-unsaved trip comes back as review (already stopped), flagged as restored', async () => {
    await track(6);
    st().stop();
    await flushPersistence();
    restart();
    expect(await st().restore()).toBe('restored');
    expect(st().phase).toBe('review');
    expect(st().restored).toBe(true);
    expect(st().stoppedAt).not.toBeNull();
  });
  it('a session killed twice in a row is still recovered', async () => {
    await track(6);
    restart();
    await st().restore();
    await flushPersistence();
    restart();
    expect(await st().restore()).toBe('restored');
    expect(st().phase).toBe('recovered');
    expect(st().session!.accepted).toBe(6);
  });
});

describe('duplicate recovery', () => {
  it('concurrent restore calls produce exactly one session', async () => {
    await track(6);
    restart();
    let reads = 0;
    const inner = mem.api.read;
    setSessionStorage({ ...mem.api, read: async () => { reads++; return inner(); } });
    const results = await Promise.all([st().restore(), st().restore(), st().restore()]);
    expect(results).toEqual(['restored', 'restored', 'restored']); // the callers share ONE restoration
    expect(reads).toBe(1);
    expect(st().phase).toBe('recovered');
    expect(st().session!.accepted).toBe(6);
  });
  it('calling restore again later changes nothing', async () => {
    await track(6);
    restart();
    await st().restore();
    const snapshot = st().session;
    expect(await st().restore()).toBe('ignored');
    expect(st().session).toBe(snapshot);
  });
  it('restore never overwrites a live tracking session', async () => {
    await track(4);
    expect(await st().restore()).toBe('ignored');
    expect(st().phase).toBe('tracking');
  });
  it('after an explicit discard nothing is left to recover', async () => {
    await track(6);
    st().discard();
    await flushPersistence();
    expect(mem.s.value).toBeNull();
    restart();
    expect(await st().restore()).toBe('none');
    expect(st().phase).toBe('idle');
  });
});

describe('corrupted, foreign and stale data', () => {
  it.each([
    ['garbage', '{{{{ not json'],
    ['valid JSON, wrong shape', JSON.stringify({ hello: 'world' })],
    ['truncated record', JSON.stringify({ v: 1, userId: 'u1' })],
  ])('%s: ignored, deleted, app stays idle', async (_n, raw) => {
    mem.s.value = raw;
    expect(await st().restore()).toBe('corrupt');
    expect(st().phase).toBe('idle');
    expect(st().session).toBeNull();
    await flushPersistence();
    expect(mem.s.value).toBeNull();
  });
  it('an unreadable store does not crash and leaves the app idle', async () => {
    mem.s.failRead = true;
    await expect(st().restore()).resolves.toBe('corrupt');
    expect(st().phase).toBe('idle');
  });
  it('another user\'s unfinished trip is never offered and is deleted', async () => {
    await track(6);
    restart();
    setUser('u2');
    expect(await st().restore()).toBe('otherUser');
    expect(st().phase).toBe('idle');
    await flushPersistence();
    expect(mem.s.value).toBeNull();
  });
  it('a stale session (older than 14 days) is dropped', async () => {
    await track(6);
    const rec = JSON.parse(mem.s.value!);
    rec.savedAt = Date.now() - MAX_AGE_MS - 5000;
    mem.s.value = JSON.stringify(rec);
    restart();
    expect(await st().restore()).toBe('expired');
    expect(st().phase).toBe('idle');
  });
  it('signing out drops the in-memory session but not the local copy; the same user can recover it', async () => {
    const f = await track(6);
    st().forget();
    expect(f.calls.removed).toBe(1);
    expect(st().phase).toBe('idle');
    expect(mem.s.value).not.toBeNull();
    expect(await st().restore()).toBe('restored');
  });
});

describe('clearing after save / discard', () => {
  it('discarding while recovered removes the local copy', async () => {
    await track(6);
    restart();
    await st().restore();
    st().discard();
    await flushPersistence();
    expect(mem.s.value).toBeNull();
    expect(st().phase).toBe('idle');
  });
  it('a failing delete does not throw into the UI', async () => {
    await track(6);
    mem.s.failRemove = true;
    expect(() => st().discard()).not.toThrow();
    await flushPersistence();
    expect(st().phase).toBe('idle');
  });
});
