import { z } from 'zod';
import type { Trip, TripInput, TripType } from '@/domain/types';
import { findTripConflict, TRIP_LIMITS } from '@/domain/trips';
import { isoToDateInput, parseDateInput, parseInteger, parseTimeInput } from '@/lib/input';

/** Form state is all strings (what TextInput gives us); `toTripInput` converts after validation. */
export interface TripFormValues {
  title: string;
  tripType: TripType;
  startLocation: string;
  endLocation: string;
  destination: string;
  startedOn: string;
  startedTime: string;
  endedOn: string;
  endedTime: string;
  startOdometer: string;
  endOdometer: string;
  notes: string;
  isFavorite: boolean;
}

export const emptyTripForm = (today: string, nowHHmm: string, odometer: number): TripFormValues => ({
  title: '', tripType: 'personal', startLocation: '', endLocation: '', destination: '', startedOn: isoToDateInput(today), startedTime: nowHHmm,
  endedOn: isoToDateInput(today), endedTime: '', startOdometer: String(odometer), endOdometer: '', notes: '', isFavorite: false,
});

export const formFromTrip = (t: Trip): TripFormValues => ({
  title: t.title, tripType: t.tripType, startLocation: t.startLocation ?? '', endLocation: t.endLocation ?? '', destination: t.destination ?? '',
  startedOn: isoToDateInput(t.startedOn), startedTime: t.startedTime ?? '', endedOn: t.endedOn ? isoToDateInput(t.endedOn) : '', endedTime: t.endedTime ?? '',
  startOdometer: String(t.startOdometer), endOdometer: String(t.endOdometer), notes: t.notes ?? '', isFavorite: t.isFavorite,
});

type Check = (v: string) => string | undefined;
const field = (check: Check) =>
  z.string().superRefine((v, ctx) => {
    const m = check(v);
    if (m) ctx.addIssue({ code: 'custom', message: m });
  });
const K = 'trips.form.validation.';
const optTime = (v: string) => (parseTimeInput(v) === undefined ? `${K}time` : undefined);
const optDate = (today: string): Check => (v) => {
  const d = parseDateInput(v);
  if (d === undefined) return `${K}date`;
  return d && d > today ? `${K}dateFuture` : undefined;
};
const odo: Check = (v) => {
  const n = parseInteger(v);
  if (n === null) return `${K}required`;
  return Number.isNaN(n) || n > TRIP_LIMITS.maxOdometer ? `${K}odometer` : undefined;
};
const place: Check = (v) => (v.trim().length > TRIP_LIMITS.maxLocation ? `${K}locationLong` : undefined);

export function makeTripSchema(c: { today: string; /** The motorcycle's OTHER trips (not the one being edited). */ others: readonly Trip[] }) {
  return z.object({
    title: field((v) => (v.trim() === '' ? `${K}required` : v.trim().length > TRIP_LIMITS.maxTitle ? `${K}titleLong` : undefined)),
    tripType: z.enum(['personal', 'commuting', 'touring', 'other']),
    startLocation: field(place),
    endLocation: field(place),
    destination: field(place),
    startedOn: field((v) => (parseDateInput(v) === null ? `${K}required` : optDate(c.today)(v))),
    startedTime: field(optTime),
    endedOn: field(optDate(c.today)),
    endedTime: field(optTime),
    startOdometer: field(odo),
    endOdometer: field(odo),
    notes: field((v) => (v.length > TRIP_LIMITS.maxNotes ? `${K}notesLong` : undefined)),
    isFavorite: z.boolean(),
  }).superRefine((v, ctx) => {
    const startedOn = parseDateInput(v.startedOn);
    const s = parseInteger(v.startOdometer);
    const e = parseInteger(v.endOdometer);
    if (!startedOn || s === null || e === null || Number.isNaN(s) || Number.isNaN(e)) return;
    const endedOn = parseDateInput(v.endedOn) ?? null;
    if (endedOn === undefined) return;
    const conflict = findTripConflict(
      { startedOn, startedTime: parseTimeInput(v.startedTime) ?? null, endedOn, endedTime: parseTimeInput(v.endedTime) ?? null, startOdometer: s, endOdometer: e },
      c.others, c.today,
    );
    if (!conflict || conflict.conflict === 'futureDate') return;
    const path = conflict.conflict === 'endBeforeStart' ? ['endedOn'] : ['endOdometer'];
    ctx.addIssue({ code: 'custom', path, message: `${K}${conflict.conflict}` });
  });
}

const nz = (s: string) => (s.trim() === '' ? null : s.trim());

/** GPS data that is not part of the form: kept as recorded, never edited by hand. */
export interface TripExtras { trackedWithGps: boolean; gpsDistanceKm: number | null; route: TripInput['route'] }
export const NO_EXTRAS: TripExtras = { trackedWithGps: false, gpsDistanceKm: null, route: null };

/** Call only with values that passed `makeTripSchema`. */
export function toTripInput(v: TripFormValues, motorcycleId: string, extras: TripExtras = NO_EXTRAS): TripInput {
  const startedOn = parseDateInput(v.startedOn) as string;
  return {
    motorcycleId, title: v.title.trim(), tripType: v.tripType, startLocation: nz(v.startLocation), endLocation: nz(v.endLocation), destination: nz(v.destination),
    startedOn, startedTime: parseTimeInput(v.startedTime) ?? null, endedOn: parseDateInput(v.endedOn) ?? null, endedTime: parseTimeInput(v.endedTime) ?? null,
    startOdometer: parseInteger(v.startOdometer) ?? 0, endOdometer: parseInteger(v.endOdometer) ?? 0, notes: nz(v.notes), isFavorite: v.isFavorite, ...extras,
  };
}

/** Live distance while typing (null until both odometers are valid and ordered). */
export function liveDistance(v: Pick<TripFormValues, 'startOdometer' | 'endOdometer'>): number | null {
  const s = parseInteger(v.startOdometer);
  const e = parseInteger(v.endOdometer);
  if (s === null || e === null || Number.isNaN(s) || Number.isNaN(e) || e < s) return null;
  return e - s;
}
