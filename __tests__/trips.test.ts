import { DemoRepository } from '@/data/demo/demoRepository';
import { RepoError } from '@/data/repository';
import type { FuelRecord, RoutePoint, Trip, TripInput } from '@/domain/types';
import {
  applyFix, averageSpeedKmh, filterTrips, findTripConflict, fuelDuringTrip, gpsOdometerMismatch, GPS, haversineKm, newSession, NO_TRIP_FILTERS,
  routeDistanceKm, signalQuality, simplifyRoute, sortTrips, tripDistance, tripDurationMinutes, tripStats, type GpsFix, type TrackerSession,
} from '@/domain/trips';

const TODAY = '2026-12-07';
let n = 0;
const trip = (o: Partial<Trip> = {}): Trip => ({
  id: `t${++n}`, motorcycleId: 'm', title: 'Trajet', tripType: 'personal', startLocation: null, endLocation: null, destination: null, startedOn: '2026-12-01', startedTime: null,
  endedOn: null, endedTime: null, startOdometer: 1000, endOdometer: 1100, distanceKm: 100, trackedWithGps: false, gpsDistanceKm: null, route: null, notes: null, isFavorite: false, ...o,
});

describe('haversine & distance', () => {
  it('Casablanca → Rabat is ~87 km as the crow flies', () => {
    const d = haversineKm({ lat: 33.5731, lng: -7.5898 }, { lat: 34.0209, lng: -6.8416 });
    expect(d).toBeGreaterThan(85);
    expect(d).toBeLessThan(90);
  });
  it('is zero for identical points and symmetric', () => {
    const a = { lat: 33.6, lng: -7.6 }, b = { lat: 33.7, lng: -7.5 };
    expect(haversineKm(a, a)).toBe(0);
    expect(haversineKm(a, b)).toBeCloseTo(haversineKm(b, a), 9);
  });
  it('trip distance is the odometer difference (and 0 for a zero-length trip)', () => {
    expect(tripDistance({ startOdometer: 1200, endOdometer: 1342 })).toBe(142);
    expect(tripDistance({ startOdometer: 5, endOdometer: 5 })).toBe(0);
  });
});

describe('duration and speed', () => {
  it('needs both times; handles overnight; refuses a negative span', () => {
    expect(tripDurationMinutes(trip({ startedTime: '08:30', endedOn: '2026-12-01', endedTime: '10:05' }))).toBe(95);
    expect(tripDurationMinutes(trip({ startedTime: '22:00', endedOn: '2026-12-02', endedTime: '01:30' }))).toBe(210);
    expect(tripDurationMinutes(trip({ startedTime: '08:30' }))).toBeNull();
    expect(tripDurationMinutes(trip({ startedTime: '10:00', endedOn: '2026-12-01', endedTime: '09:00' }))).toBeNull();
  });
  it('average speed from odometer distance / duration, null when unknown or zero', () => {
    expect(averageSpeedKmh(trip({ startedTime: '08:00', endedOn: '2026-12-01', endedTime: '10:00', startOdometer: 0, endOdometer: 120 }))).toBe(60);
    expect(averageSpeedKmh(trip({ startedTime: '08:00', endedOn: '2026-12-01', endedTime: '08:00' }))).toBeNull();
    expect(averageSpeedKmh(trip())).toBeNull();
  });
});

describe('GPS point validation (applyFix)', () => {
  const T0 = 1_700_000_000_000;
  // ~11.1 m per 0.0001° latitude
  const fix = (i: number, o: Partial<GpsFix> = {}): GpsFix => ({ lat: 33.5 + i * 0.001, lng: -7.6, accuracy: 8, t: T0 + i * 5000, ...o });
  const feed = (s: TrackerSession, fixes: GpsFix[]) => fixes.reduce((acc, f) => applyFix(acc, f).session, s);

  it('first good fix starts the route; the next adds the measured distance', () => {
    const r1 = applyFix(newSession(T0), fix(0));
    expect(r1.outcome).toBe('first');
    const r2 = applyFix(r1.session, fix(1));
    expect(r2.outcome).toBe('accepted');
    expect(r2.session.distanceKm).toBeCloseTo(0.1112, 3);
    expect(r2.session.points).toHaveLength(2);
  });
  it('rejects poor accuracy (> 50 m) and unknown accuracy, counts them, adds no distance', () => {
    let s = feed(newSession(T0), [fix(0), fix(1)]);
    const d = s.distanceKm;
    for (const acc of [51, 120, null, undefined, -1]) {
      const r = applyFix(s, fix(2, { accuracy: acc as number }));
      expect(r.outcome).toBe('poorAccuracy');
      s = r.session;
    }
    expect(s.distanceKm).toBe(d);
    expect(s.points).toHaveLength(2);
    expect(s.rejectedAccuracy).toBe(5);
  });
  it('accuracy exactly at the limit is accepted', () => {
    expect(applyFix(newSession(T0), fix(0, { accuracy: GPS.maxAccuracyM })).outcome).toBe('first');
  });
  it('ignores jitter while standing still', () => {
    const s = feed(newSession(T0), [fix(0)]);
    const r = applyFix(s, { ...fix(1), lat: 33.5 + 0.00002 }); // ~2 m
    expect(r.outcome).toBe('jitter');
    expect(r.session.distanceKm).toBe(0);
  });
  it('rejects impossible jumps (teleport) without adding distance', () => {
    const s = feed(newSession(T0), [fix(0), fix(1)]);
    const r = applyFix(s, { lat: 34.5, lng: -7.6, accuracy: 5, t: T0 + 12_000 }); // 100+ km in a few seconds
    expect(r.outcome).toBe('jump');
    expect(r.session.distanceKm).toBe(s.distanceKm);
    expect(r.session.rejectedJump).toBe(1);
  });
  it('a long silence is an interruption: new segment, the gap adds NO distance', () => {
    let s = feed(newSession(T0), [fix(0), fix(1)]);
    const before = s.distanceKm;
    const r = applyFix(s, { ...fix(40), t: T0 + 10_000 + GPS.gapMs + 5000 });
    expect(r.outcome).toBe('afterGap');
    s = r.session;
    expect(s.interruptions).toBe(1);
    expect(s.distanceKm).toBe(before);
    expect(s.points[s.points.length - 1].seg).toBe(1);
    s = applyFix(s, { ...fix(41), t: T0 + 10_000 + GPS.gapMs + 10_000 }).session; // continues in the new segment
    expect(s.distanceKm).toBeGreaterThan(before);
  });
  it('ignores invalid coordinates and out-of-order timestamps', () => {
    const s = feed(newSession(T0), [fix(0), fix(1)]);
    expect(applyFix(s, { ...fix(2), lat: NaN }).outcome).toBe('invalid');
    expect(applyFix(s, { ...fix(2), lat: 95 }).outcome).toBe('invalid');
    expect(applyFix(s, { ...fix(2), t: T0 }).outcome).toBe('invalid');
    expect(applyFix(s, fix(2)).outcome).toBe('accepted');
  });
  it('routeDistanceKm of stored points equals the running distance and never bridges segments', () => {
    let s = feed(newSession(T0), [fix(0), fix(1), fix(2)]);
    s = applyFix(s, { ...fix(50), t: T0 + 20_000 + GPS.gapMs + 1000 }).session;
    s = applyFix(s, { ...fix(51), t: T0 + 20_000 + GPS.gapMs + 6000 }).session;
    expect(routeDistanceKm(s.points)).toBeCloseTo(s.distanceKm, 9);
  });
});

describe('signal quality indicator', () => {
  const T0 = 1_700_000_000_000;
  it('searching → good → weak → lost', () => {
    const s0 = newSession(T0);
    expect(signalQuality(s0, T0 + 5000)).toBe('searching');
    expect(signalQuality(s0, T0 + GPS.lostMs + 1000)).toBe('lost');
    const good = applyFix(s0, { lat: 33.5, lng: -7.6, accuracy: 10, t: T0 + 1000 }).session;
    expect(signalQuality(good, T0 + 2000)).toBe('good');
    const weak = applyFix(good, { lat: 33.502, lng: -7.6, accuracy: 40, t: T0 + 6000 }).session;
    expect(signalQuality(weak, T0 + 7000)).toBe('weak');
    expect(signalQuality(good, T0 + 1000 + GPS.lostMs + 1)).toBe('lost');
  });
  it('only poor readings so far = weak, not good', () => {
    const s = applyFix(newSession(T0), { lat: 33.5, lng: -7.6, accuracy: 200, t: T0 + 2000 }).session;
    expect(signalQuality(s, T0 + 3000)).toBe('weak');
  });
});

describe('simplifyRoute', () => {
  const pts = (k: number, seg = 0): RoutePoint[] => Array.from({ length: k }, (_, i) => ({ lat: 33 + i * 1e-4, lng: -7 + Math.sin(i / 50) * 1e-3, t: i * 1000, seg }));
  it('keeps short routes untouched', () => expect(simplifyRoute(pts(50), 100)).toHaveLength(50));
  it('reduces long routes under the limit, keeping the ends and the shape', () => {
    const long = pts(6000);
    const out = simplifyRoute(long, 1500);
    expect(out.length).toBeLessThanOrEqual(1500);
    expect(out[0]).toEqual(long[0]);
    expect(out[out.length - 1]).toEqual(long[long.length - 1]);
    expect(Math.abs(routeDistanceKm(out) - routeDistanceKm(long)) / routeDistanceKm(long)).toBeLessThan(0.02);
  });
  it('does not merge segments', () => {
    const two = [...pts(3000, 0), ...pts(3000, 1)];
    const out = simplifyRoute(two, 1000);
    expect(new Set(out.map((p) => p.seg))).toEqual(new Set([0, 1]));
  });
});

describe('odometer / date validation against other trips', () => {
  const others = [trip({ startOdometer: 1000, endOdometer: 1100, startedOn: '2026-11-01' }), trip({ startOdometer: 1100, endOdometer: 1300, startedOn: '2026-11-05' })];
  const base = { startedOn: '2026-12-01', startedTime: null, endedOn: null, endedTime: null };
  it('accepts a trip that touches but does not overlap', () => expect(findTripConflict({ ...base, startOdometer: 1300, endOdometer: 1400 }, others, TODAY)).toBeNull());
  it('rejects overlap', () => {
    expect(findTripConflict({ ...base, startOdometer: 1050, endOdometer: 1150 }, others, TODAY)).toMatchObject({ conflict: 'odometerOverlap', other: others[0] });
    expect(findTripConflict({ ...base, startOdometer: 1150, endOdometer: 1150 }, others, TODAY)?.conflict).toBe('odometerOverlap');
  });
  it('rejects end odometer below start (zero length is fine)', () => {
    expect(findTripConflict({ ...base, startOdometer: 1500, endOdometer: 1400 }, others, TODAY)?.conflict).toBe('odometerOrder');
    expect(findTripConflict({ ...base, startOdometer: 1500, endOdometer: 1500 }, others, TODAY)).toBeNull();
  });
  it('rejects future dates and end before start', () => {
    expect(findTripConflict({ ...base, startedOn: '2026-12-09', startOdometer: 1500, endOdometer: 1600 }, others, TODAY)?.conflict).toBe('futureDate');
    expect(findTripConflict({ ...base, endedOn: '2026-12-10', startOdometer: 1500, endOdometer: 1600 }, others, TODAY)?.conflict).toBe('futureDate');
    expect(findTripConflict({ ...base, endedOn: '2026-11-30', startOdometer: 1500, endOdometer: 1600 }, others, TODAY)?.conflict).toBe('endBeforeStart');
    expect(findTripConflict({ ...base, startedTime: '10:00', endedOn: '2026-12-01', endedTime: '09:00', startOdometer: 1500, endOdometer: 1600 }, others, TODAY)?.conflict).toBe('endBeforeStart');
    expect(findTripConflict({ ...base, startedTime: '22:00', endedOn: '2026-12-02', endedTime: '01:00', startOdometer: 1500, endOdometer: 1600 }, others, TODAY)).toBeNull();
  });
});

describe('filters, stats, relationships', () => {
  const trips = [
    trip({ title: 'Casablanca → Marrakech', tripType: 'touring', destination: 'Marrakech', startedOn: '2026-12-02', startOdometer: 0, endOdometer: 450, isFavorite: true, notes: 'Autoroute', trackedWithGps: true }),
    trip({ title: 'Bureau', tripType: 'commuting', startedOn: '2026-11-20', startOdometer: 450, endOdometer: 470, startLocation: 'Domicile', endLocation: 'Maârif' }),
    trip({ title: 'Balade', tripType: 'personal', startedOn: '2026-03-01', startOdometer: 470, endOdometer: 520 }),
  ];
  it('search is accent-insensitive and covers title, locations, notes, date, type label', () => {
    const f = (query: string) => filterTrips(trips, { ...NO_TRIP_FILTERS, query }, TODAY, (t) => ({ touring: 'Road trip', commuting: 'Trajet quotidien', personal: 'Perso', other: 'Autre' }[t])).length;
    expect(f('maarif')).toBe(1);
    expect(f('autoroute')).toBe(1);
    expect(f('02/12/2026')).toBe(1);
    expect(f('road trip')).toBe(1);
    expect(f('domicile')).toBe(1);
    expect(f('zzz')).toBe(0);
  });
  it('type, favorites, GPS and period filters combine', () => {
    expect(filterTrips(trips, { ...NO_TRIP_FILTERS, type: 'commuting' }, TODAY)).toHaveLength(1);
    expect(filterTrips(trips, { ...NO_TRIP_FILTERS, favoritesOnly: true }, TODAY)).toHaveLength(1);
    expect(filterTrips(trips, { ...NO_TRIP_FILTERS, gpsOnly: true }, TODAY)).toHaveLength(1);
    expect(filterTrips(trips, { ...NO_TRIP_FILTERS, period: 'month' }, TODAY)).toHaveLength(1);
    expect(filterTrips(trips, { ...NO_TRIP_FILTERS, period: '3months' }, TODAY)).toHaveLength(2);
    expect(filterTrips(trips, { ...NO_TRIP_FILTERS, from: '2026-11-01', to: '2026-11-30' }, TODAY)).toHaveLength(1);
  });
  it('stats come only from the records; empty gives zeros/nulls', () => {
    const s = tripStats(trips, TODAY);
    expect(s).toMatchObject({ count: 3, totalKm: 520, averageKm: 173.33, favorites: 1, gpsTracked: 1, monthKm: 450, monthCount: 1 });
    expect(s.longest?.title).toBe('Casablanca → Marrakech');
    expect(s.lastTrip?.title).toBe('Casablanca → Marrakech');
    expect(s.byType[0]).toEqual({ type: 'touring', count: 1, km: 450 });
    expect(tripStats([], TODAY)).toMatchObject({ count: 0, totalKm: 0, averageKm: null, longest: null, lastTrip: null, monthKm: 0, byType: [] });
  });
  it('trips dated after today never count in "this month"', () => {
    expect(tripStats([trip({ startedOn: '2026-12-20' })], TODAY).monthCount).toBe(0);
  });
  it('sorts newest first (date, time, odometer)', () => {
    const s = sortTrips([trip({ startedOn: '2026-01-01', startedTime: '08:00', startOdometer: 1 }), trip({ startedOn: '2026-01-01', startedTime: '18:00', startOdometer: 2 }), trip({ startedOn: '2026-02-01', startOdometer: 3 })]);
    expect(s.map((t) => t.startOdometer)).toEqual([3, 2, 1]);
  });
  it('fuel during a trip: same motorcycle, odometer in (start, end]; read-only link, no cost invented', () => {
    const f = (odo: number, m = 'm'): FuelRecord => ({ id: `f${odo}${m}`, motorcycleId: m, filledOn: '2026-12-01', filledTime: null, odometer: odo, liters: 5, totalPrice: 60, pricePerLiter: 12, isFullTank: true, station: null, notes: null, receiptPath: null });
    const t = trip({ startOdometer: 1000, endOdometer: 1200 });
    expect(fuelDuringTrip(t, [f(1000), f(1100), f(1200), f(1201), f(1100, 'other')]).map((x) => x.odometer)).toEqual([1100, 1200]);
  });
  it('flags a GPS/odometer mismatch only when it is large', () => {
    expect(gpsOdometerMismatch({ gpsDistanceKm: 98, startOdometer: 0, endOdometer: 100 })).toBeNull();
    expect(gpsOdometerMismatch({ gpsDistanceKm: 70, startOdometer: 0, endOdometer: 100 })).toEqual({ diffKm: -30, pct: 30 });
    expect(gpsOdometerMismatch({ gpsDistanceKm: null, startOdometer: 0, endOdometer: 100 })).toBeNull();
  });
});

/* ---------------------------------------------------------------- demo backend (mirrors the DB) */

const NOW = new Date(2026, 11, 7, 12);
const input = (o: Partial<TripInput> = {}): TripInput => ({
  motorcycleId: 'moto-001', title: 'Rabat', tripType: 'touring', startLocation: 'Casablanca', endLocation: 'Rabat', destination: 'Rabat', startedOn: '2026-12-05', startedTime: '09:00',
  endedOn: '2026-12-05', endedTime: '11:00', startOdometer: 90_000, endOdometer: 90_090, trackedWithGps: false, gpsDistanceKm: null, route: null, notes: null, isFavorite: false, ...o,
});
const code = async (p: Promise<unknown>) => p.then(() => 'ok', (e: unknown) => (e as RepoError).code);

describe('trip CRUD on the demo backend', () => {
  let repo: DemoRepository;
  beforeEach(() => { repo = new DemoRepository(NOW, 0); });

  it('creates with derived distance, bumps the odometer forward only, creates NO expense', async () => {
    const expenses = (await repo.listExpenses()).length;
    const t = await repo.createTrip(input());
    expect(t.distanceKm).toBe(90);
    expect((await repo.listMotorcycles()).find((m) => m.id === 'moto-001')!.currentMileage).toBe(90_090);
    expect((await repo.listExpenses()).length).toBe(expenses);
    const older = await repo.createTrip(input({ startOdometer: 100, endOdometer: 130, startedOn: '2020-01-01', endedOn: '2020-01-01' }));
    expect(older.distanceKm).toBe(30);
    expect((await repo.listMotorcycles()).find((m) => m.id === 'moto-001')!.currentMileage).toBe(90_090); // never lowered
  });
  it('reads back, edits (distance follows the odometer) and deletes', async () => {
    const t = await repo.createTrip(input());
    expect((await repo.listTrips('moto-001')).some((x) => x.id === t.id)).toBe(true);
    const u = await repo.updateTrip(t.id, { endOdometer: 90_120, isFavorite: true, title: 'Rabat (modifié)' });
    expect(u).toMatchObject({ distanceKm: 120, isFavorite: true, title: 'Rabat (modifié)' });
    await repo.deleteTrip(t.id);
    expect((await repo.listTrips('moto-001')).some((x) => x.id === t.id)).toBe(false);
    expect(await code(repo.deleteTrip(t.id))).toBe('not_found');
    expect(await code(repo.updateTrip('nope', { title: 'x' }))).toBe('not_found');
  });
  it('is isolated per motorcycle', async () => {
    const other = (await repo.listTrips('moto-002')).length;
    await repo.createTrip(input());
    expect((await repo.listTrips('moto-002')).length).toBe(other);
    expect((await repo.listTrips('moto-001')).every((t) => t.motorcycleId === 'moto-001')).toBe(true);
    expect(await code(repo.createTrip(input({ motorcycleId: 'someone-elses' })))).toBe('invalid_data');
    const t2 = (await repo.listTrips('moto-002'))[0];
    expect(await code(repo.updateTrip(t2.id, { motorcycleId: 'moto-001' }))).toBe('invalid_data'); // cannot be moved to another bike
  });
  it('rejects invalid data like the DB CHECKs', async () => {
    expect(await code(repo.createTrip(input({ title: '  ' })))).toBe('invalid_data');
    expect(await code(repo.createTrip(input({ tripType: 'holiday' as never })))).toBe('invalid_data');
    expect(await code(repo.createTrip(input({ startOdometer: -1 })))).toBe('invalid_data');
    expect(await code(repo.createTrip(input({ startLocation: 'x'.repeat(121) })))).toBe('invalid_data');
    expect(await code(repo.createTrip(input({ startedTime: '25:61' })))).toBe('invalid_data');
    expect(await code(repo.createTrip(input({ gpsDistanceKm: -2, trackedWithGps: true })))).toBe('invalid_data');
    expect(await code(repo.createTrip(input({ route: [{ lat: 1, lng: 1, t: 1, seg: 0 }], trackedWithGps: false })))).toBe('invalid_data');
  });
  it('rejects odometer overlap, reversed odometers, future and reversed dates', async () => {
    const existing = (await repo.listTrips('moto-001'))[0];
    expect(await code(repo.createTrip(input({ startOdometer: existing.startOdometer + 1, endOdometer: existing.startOdometer + 5 })))).toBe('trip_odometer_overlap');
    expect(await code(repo.createTrip(input({ startOdometer: 90_100, endOdometer: 90_000 })))).toBe('trip_odometer_order');
    expect(await code(repo.createTrip(input({ startedOn: '2026-12-20', endedOn: null })))).toBe('trip_future_date');
    expect(await code(repo.createTrip(input({ startedOn: '2026-12-05', endedOn: '2026-12-04' })))).toBe('trip_end_before_start');
    expect(await code(repo.createTrip(input()))).toBe('ok');
    expect(await code(repo.createTrip(input({ startOdometer: 90_090, endOdometer: 90_100 })))).toBe('ok'); // touching
  });
  it('editing a trip does not conflict with itself but does with others', async () => {
    const a = await repo.createTrip(input());
    const b = await repo.createTrip(input({ startOdometer: 90_090, endOdometer: 90_200 }));
    expect(await code(repo.updateTrip(a.id, { notes: 'ok' }))).toBe('ok');
    expect(await code(repo.updateTrip(a.id, { endOdometer: 90_150 }))).toBe('trip_odometer_overlap');
    expect(await code(repo.updateTrip(b.id, { startOdometer: 90_050 }))).toBe('trip_odometer_overlap');
  });
  it('a GPS-tracked trip keeps its route and its own GPS distance next to the odometer distance', async () => {
    const route: RoutePoint[] = [{ lat: 33.5, lng: -7.6, t: 1, seg: 0 }, { lat: 33.51, lng: -7.6, t: 2, seg: 0 }];
    const t = await repo.createTrip(input({ trackedWithGps: true, gpsDistanceKm: 1.11, route }));
    expect(t).toMatchObject({ trackedWithGps: true, gpsDistanceKm: 1.11, distanceKm: 90 });
    expect(t.route).toHaveLength(2);
  });
  it('seed: every seeded trip passes the same rules and the GPS one has a route whose distance matches', async () => {
    const trips = await repo.listTrips('moto-001');
    const gps = trips.find((t) => t.trackedWithGps)!;
    expect(gps.route!.length).toBeGreaterThan(10);
    expect(gps.gpsDistanceKm).toBeCloseTo(routeDistanceKm(gps.route!), 1);
    for (const t of trips) expect(findTripConflict(t, trips.filter((x) => x.id !== t.id), '2026-12-07')).toBeNull();
  });
});
