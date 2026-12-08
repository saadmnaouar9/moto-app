import { addDays, daysBetween } from './dates';
import type { FuelRecord, RoutePoint, Trip, TripInput, TripType } from './types';
import { TRIP_TYPES } from './types';

const r2 = (n: number) => Math.round(n * 100) / 100;

export const TRIP_LIMITS = { maxOdometer: 9_999_999, maxTitle: 100, maxLocation: 120, maxNotes: 2000, maxRoutePoints: 1500 } as const;

/* ------------------------------------------------------------------ GPS geometry & validation */

const EARTH_KM = 6371.0088;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in km. */
export function haversineKm(a: Pick<RoutePoint, 'lat' | 'lng'>, b: Pick<RoutePoint, 'lat' | 'lng'>): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A raw reading from the location API. */
export interface GpsFix { lat: number; lng: number; /** metres; null/undefined = unknown */ accuracy: number | null | undefined; t: number }

/** Tunables of the point validator (documented, unit-tested). */
export const GPS = {
  /** Readings less accurate than this are discarded (urban canyons, indoors, cold start). */
  maxAccuracyM: 50,
  /** Movements shorter than max(this, accuracy/2) are treated as jitter while standing still. */
  minStepM: 5,
  /** Faster than this between two accepted fixes is a GPS jump, not riding (~250 km/h). */
  maxSpeedMs: 70,
  /** No accepted fix for this long = interruption: a new segment starts and the gap itself adds NO distance. */
  gapMs: 90_000,
  /** Below this accuracy quality is 'good'; between it and maxAccuracyM it is 'weak'. */
  goodAccuracyM: 25,
  /** No accepted fix for this long while tracking = signal 'lost' in the indicator. */
  lostMs: 20_000,
} as const;

export type FixOutcome = 'first' | 'accepted' | 'afterGap' | 'poorAccuracy' | 'jitter' | 'jump' | 'invalid';

export interface TrackerSession {
  startedAt: number;
  points: RoutePoint[];
  /** Km summed over validated points, inside continuous segments only. */
  distanceKm: number;
  accepted: number;
  rejectedAccuracy: number;
  rejectedJump: number;
  interruptions: number;
  /** Accuracy (m) of the latest reading, accepted or not. */
  lastAccuracy: number | null;
  /** Epoch ms of the latest ACCEPTED fix. */
  lastAcceptedAt: number | null;
  /** Epoch ms of the latest reading of any kind. */
  lastFixAt: number | null;
  /** Set when tracking resumes after the app was closed: the next accepted point starts a new segment (the closed period is never bridged). */
  breakNext?: boolean;
}

export const newSession = (startedAt: number): TrackerSession => ({
  startedAt, points: [], distanceKm: 0, accepted: 0, rejectedAccuracy: 0, rejectedJump: 0, interruptions: 0, lastAccuracy: null, lastAcceptedAt: null, lastFixAt: null,
});

const validCoord = (f: GpsFix) => Number.isFinite(f.lat) && Number.isFinite(f.lng) && Math.abs(f.lat) <= 90 && Math.abs(f.lng) <= 180 && Number.isFinite(f.t);

/**
 * Feeds one GPS reading into the session (pure). A reading is only used for distance when it is accurate enough,
 * is not jitter, and is physically plausible; a long silence starts a new segment instead of drawing a straight
 * line (and adding distance) across the gap.
 */
export function applyFix(s: TrackerSession, fix: GpsFix): { session: TrackerSession; outcome: FixOutcome } {
  if (!validCoord(fix)) return { session: s, outcome: 'invalid' };
  const base = { ...s, lastAccuracy: fix.accuracy ?? null, lastFixAt: fix.t };
  if (fix.accuracy == null || !(fix.accuracy >= 0) || fix.accuracy > GPS.maxAccuracyM) {
    return { session: { ...base, rejectedAccuracy: s.rejectedAccuracy + 1 }, outcome: 'poorAccuracy' };
  }
  const prev = s.points[s.points.length - 1];
  const point = (seg: number): RoutePoint => ({ lat: fix.lat, lng: fix.lng, t: fix.t, seg });
  if (!prev) return { session: { ...base, points: [point(0)], accepted: 1, lastAcceptedAt: fix.t }, outcome: 'first' };

  const dt = fix.t - prev.t;
  if (dt <= 0) return { session: base, outcome: 'invalid' }; // out-of-order / duplicate timestamp
  if (dt > GPS.gapMs || s.breakNext) {
    return { session: { ...base, breakNext: false, points: [...s.points, point(prev.seg + 1)], accepted: s.accepted + 1, interruptions: s.interruptions + 1, lastAcceptedAt: fix.t }, outcome: 'afterGap' };
  }
  const stepKm = haversineKm(prev, fix);
  if (stepKm * 1000 < Math.max(GPS.minStepM, fix.accuracy / 2)) return { session: base, outcome: 'jitter' };
  if ((stepKm * 1000) / (dt / 1000) > GPS.maxSpeedMs) return { session: { ...base, rejectedJump: s.rejectedJump + 1 }, outcome: 'jump' };
  return {
    session: { ...base, points: [...s.points, point(prev.seg)], distanceKm: s.distanceKm + stepKm, accepted: s.accepted + 1, lastAcceptedAt: fix.t },
    outcome: 'accepted',
  };
}

export type SignalQuality = 'searching' | 'good' | 'weak' | 'lost';

/** What the tracking indicator shows right now. */
export function signalQuality(s: TrackerSession, now: number): SignalQuality {
  if (s.lastAcceptedAt == null) return s.lastFixAt == null && now - s.startedAt < GPS.lostMs ? 'searching' : s.lastFixAt != null ? 'weak' : 'lost';
  if (now - s.lastAcceptedAt > GPS.lostMs) return 'lost';
  return s.lastAccuracy != null && s.lastAccuracy > GPS.goodAccuracyM ? 'weak' : 'good';
}

/** Recomputes distance from stored points (segments never bridge). Used to verify what is saved. */
export function routeDistanceKm(points: readonly RoutePoint[]): number {
  let km = 0;
  for (let i = 1; i < points.length; i++) if (points[i].seg === points[i - 1].seg) km += haversineKm(points[i - 1], points[i]);
  return km;
}

/** Ramer–Douglas–Peucker per segment, then uniform thinning, so a long ride fits the stored limit. Keeps first/last of each segment. */
export function simplifyRoute(points: readonly RoutePoint[], max: number = TRIP_LIMITS.maxRoutePoints): RoutePoint[] {
  if (points.length <= max) return [...points];
  const segs = new Map<number, RoutePoint[]>();
  for (const p of points) segs.set(p.seg, [...(segs.get(p.seg) ?? []), p]);
  let eps = 0.5; // metres
  for (let i = 0; i < 24; i++) {
    const out = [...segs.values()].flatMap((seg) => rdp(seg, eps));
    if (out.length <= max) return out;
    eps *= 1.6;
  }
  const all = [...points];
  const step = Math.ceil(all.length / max);
  const out = all.filter((_, i) => i % step === 0);
  if (out[out.length - 1] !== all[all.length - 1]) out.push(all[all.length - 1]);
  return out.slice(0, max);
}

function rdp(pts: RoutePoint[], epsM: number): RoutePoint[] {
  if (pts.length < 3) return pts;
  const keep = new Array<boolean>(pts.length).fill(false);
  keep[0] = keep[pts.length - 1] = true;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop() as [number, number];
    let worst = -1;
    let dMax = 0;
    for (let i = a + 1; i < b; i++) {
      const d = crossTrackM(pts[i], pts[a], pts[b]);
      if (d > dMax) { dMax = d; worst = i; }
    }
    if (worst !== -1 && dMax > epsM) { keep[worst] = true; stack.push([a, worst], [worst, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Distance (m) of p from segment a-b on a local flat projection (fine at trip scale). */
function crossTrackM(p: RoutePoint, a: RoutePoint, b: RoutePoint): number {
  const k = Math.cos(rad(a.lat));
  const px = (p.lng - a.lng) * k, py = p.lat - a.lat, bx = (b.lng - a.lng) * k, by = b.lat - a.lat;
  const len2 = bx * bx + by * by;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, (px * bx + py * by) / len2));
  return Math.hypot(px - t * bx, py - t * by) * 111_320;
}

/* ------------------------------------------------------------------ trip arithmetic */

export const tripDistance = (t: Pick<Trip, 'startOdometer' | 'endOdometer'>) => t.endOdometer - t.startOdometer;

const toMinutes = (date: string, time: string) => daysBetween('2000-01-01', date) * 1440 + Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Minutes between start and end, only when BOTH have a date and a time and end is not before start. Otherwise null (unknown, not guessed). */
export function tripDurationMinutes(t: Pick<Trip, 'startedOn' | 'startedTime' | 'endedOn' | 'endedTime'>): number | null {
  if (!t.startedTime || !t.endedTime) return null;
  const end = toMinutes(t.endedOn ?? t.startedOn, t.endedTime);
  const start = toMinutes(t.startedOn, t.startedTime);
  return end >= start ? end - start : null;
}

/** Average speed in km/h from odometer distance and duration; null when either is unknown or the duration is zero. */
export function averageSpeedKmh(t: Pick<Trip, 'startOdometer' | 'endOdometer' | 'startedOn' | 'startedTime' | 'endedOn' | 'endedTime'>): number | null {
  const m = tripDurationMinutes(t);
  return m && m > 0 ? r2((tripDistance(t) / m) * 60) : null;
}

export const formatDuration = (minutes: number): { h: number; m: number } => ({ h: Math.floor(minutes / 60), m: Math.round(minutes % 60) });

/* ------------------------------------------------------------------ validation against other trips */

export type TripConflict = 'futureDate' | 'endBeforeStart' | 'odometerOrder' | 'odometerOverlap';
export interface TripConflictInfo { conflict: TripConflict; other?: Trip }

/**
 * Mirrors the database rules (migration 0008) so the form explains a problem before saving and the demo backend
 * rejects what production would. `others` = the OTHER trips of the same motorcycle.
 */
export function findTripConflict(
  c: Pick<TripInput, 'startedOn' | 'startedTime' | 'endedOn' | 'endedTime' | 'startOdometer' | 'endOdometer'>,
  others: readonly Trip[],
  todayIso: string,
): TripConflictInfo | null {
  if (c.startedOn > todayIso || (c.endedOn ?? c.startedOn) > todayIso) return { conflict: 'futureDate' };
  if (c.endOdometer < c.startOdometer) return { conflict: 'odometerOrder' };
  if (c.endedOn) {
    if (c.endedOn < c.startedOn) return { conflict: 'endBeforeStart' };
    if (c.endedOn === c.startedOn && c.startedTime && c.endedTime && c.endedTime < c.startedTime) return { conflict: 'endBeforeStart' };
  }
  for (const o of others) {
    const overlap = o.startOdometer < c.endOdometer && c.startOdometer < o.endOdometer;
    const insideZero = c.startOdometer === c.endOdometer && o.startOdometer < c.startOdometer && c.startOdometer < o.endOdometer;
    if (overlap || insideZero) return { conflict: 'odometerOverlap', other: o };
  }
  return null;
}

/* ------------------------------------------------------------------ lists, filters, statistics */

export function sortTrips<T extends Pick<Trip, 'startedOn' | 'startedTime' | 'startOdometer'>>(trips: readonly T[]): T[] {
  return [...trips].sort((a, b) => b.startedOn.localeCompare(a.startedOn) || (b.startedTime ?? '').localeCompare(a.startedTime ?? '') || b.startOdometer - a.startOdometer);
}

export type TripPeriod = 'all' | 'month' | '3months' | 'year';
export interface TripFilters { query: string; type: TripType | 'all'; favoritesOnly: boolean; gpsOnly: boolean; period: TripPeriod; from?: string | null; to?: string | null }
export const NO_TRIP_FILTERS: TripFilters = { query: '', type: 'all', favoritesOnly: false, gpsOnly: false, period: 'all' };

export function tripPeriodStart(period: TripPeriod, todayIso: string): string | null {
  switch (period) {
    case 'month': return `${todayIso.slice(0, 7)}-01`;
    case '3months': return addDays(todayIso, -90);
    case 'year': return `${todayIso.slice(0, 4)}-01-01`;
    default: return null;
  }
}
export const isFilteringTrips = (f: TripFilters) => f.query.trim() !== '' || f.type !== 'all' || f.favoritesOnly || f.gpsOnly || f.period !== 'all' || !!f.from || !!f.to;

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Search covers title, locations, destination, notes, date text and the localized trip-type label. */
export function filterTrips(trips: readonly Trip[], f: TripFilters, todayIso: string, typeLabel: (t: TripType) => string = (t) => t): Trip[] {
  const q = norm(f.query.trim());
  const from = f.from || tripPeriodStart(f.period, todayIso);
  const to = f.to || null;
  return trips.filter((t) => {
    if (f.type !== 'all' && t.tripType !== f.type) return false;
    if (f.favoritesOnly && !t.isFavorite) return false;
    if (f.gpsOnly && !t.trackedWithGps) return false;
    if (from && t.startedOn < from) return false;
    if (to && t.startedOn > to) return false;
    if (q) {
      const [y, m, d] = t.startedOn.split('-');
      const hay = norm([t.title, t.startLocation ?? '', t.endLocation ?? '', t.destination ?? '', t.notes ?? '', typeLabel(t.tripType), t.startedOn, `${d}/${m}/${y}`].join(' '));
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export interface TripStats {
  count: number;
  totalKm: number;
  averageKm: number | null;
  longest: Trip | null;
  favorites: number;
  gpsTracked: number;
  byType: { type: TripType; count: number; km: number }[];
  monthKm: number;
  monthCount: number;
  lastTrip: Trip | null;
}

/** Everything from the real records; empty input gives zeros and nulls, never made-up figures. */
export function tripStats(trips: readonly Trip[], todayIso: string): TripStats {
  const month = todayIso.slice(0, 7);
  const sorted = sortTrips(trips);
  const totalKm = trips.reduce((s, t) => s + tripDistance(t), 0);
  const inMonth = trips.filter((t) => t.startedOn.startsWith(month) && t.startedOn <= todayIso);
  const byType = TRIP_TYPES.map((type) => {
    const list = trips.filter((t) => t.tripType === type);
    return { type, count: list.length, km: list.reduce((s, t) => s + tripDistance(t), 0) };
  }).filter((x) => x.count > 0).sort((a, b) => b.km - a.km);
  return {
    count: trips.length,
    totalKm,
    averageKm: trips.length ? r2(totalKm / trips.length) : null,
    longest: trips.reduce<Trip | null>((best, t) => (!best || tripDistance(t) > tripDistance(best) ? t : best), null),
    favorites: trips.filter((t) => t.isFavorite).length,
    gpsTracked: trips.filter((t) => t.trackedWithGps).length,
    byType,
    monthKm: inMonth.reduce((s, t) => s + tripDistance(t), 0),
    monthCount: inMonth.length,
    lastTrip: sorted[0] ?? null,
  };
}

/**
 * Fuel fills made DURING a trip: same motorcycle, odometer in (start, end]. This is a read-only relationship for display:
 * those fills already exist as fuel records and fuel expenses, so a trip never creates or copies an expense.
 */
export function fuelDuringTrip(trip: Pick<Trip, 'motorcycleId' | 'startOdometer' | 'endOdometer'>, fuel: readonly FuelRecord[]): FuelRecord[] {
  return fuel.filter((f) => f.motorcycleId === trip.motorcycleId && f.odometer > trip.startOdometer && f.odometer <= trip.endOdometer).sort((a, b) => a.odometer - b.odometer);
}

/** Where a GPS-measured distance and the odometer distance disagree strongly, the trip deserves a second look. */
export function gpsOdometerMismatch(t: Pick<Trip, 'gpsDistanceKm' | 'startOdometer' | 'endOdometer'>): { diffKm: number; pct: number } | null {
  const odo = tripDistance(t);
  if (t.gpsDistanceKm == null || odo <= 0) return null;
  const diff = r2(t.gpsDistanceKm - odo);
  const pct = Math.round((Math.abs(diff) / odo) * 100);
  return pct >= 15 && Math.abs(diff) >= 1 ? { diffKm: diff, pct } : null;
}
