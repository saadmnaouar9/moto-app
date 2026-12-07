import { z } from 'zod';
import { findFuelConflict, FUEL_LIMITS, pricePerLiter } from '@/domain/fuelAnalysis';
import type { FuelInput, FuelRecord } from '@/domain/types';
import { isoToDateInput, parseDateInput, parseDecimal, parseInteger, parseTimeInput } from '@/lib/input';

/** Form state is all strings (what TextInput gives us); `toFuelInput` converts after validation. */
export interface FuelFormValues {
  filledOn: string;
  filledTime: string;
  odometer: string;
  liters: string;
  totalPrice: string;
  isFullTank: boolean;
  station: string;
  notes: string;
}

export const emptyFuelForm = (today: string, nowHHmm: string, odometer: number): FuelFormValues => ({
  filledOn: isoToDateInput(today), filledTime: nowHHmm, odometer: String(odometer), liters: '', totalPrice: '', isFullTank: true, station: '', notes: '',
});

const decimalText = (n: number) => (Number.isInteger(n) ? String(n) : String(n).replace('.', ','));
export const formFromFuel = (r: FuelRecord): FuelFormValues => ({
  filledOn: isoToDateInput(r.filledOn), filledTime: r.filledTime ?? '', odometer: String(r.odometer), liters: decimalText(r.liters),
  totalPrice: decimalText(r.totalPrice), isFullTank: r.isFullTank, station: r.station ?? '', notes: r.notes ?? '',
});

type Check = (v: string) => string | undefined;
const field = (check: Check) =>
  z.string().superRefine((v, ctx) => {
    const m = check(v);
    if (m) ctx.addIssue({ code: 'custom', message: m });
  });
const K = 'fuel.form.validation.';

export function makeFuelSchema(c: { today: string; /** The motorcycle's OTHER fills (not the one being edited). */ others: readonly FuelRecord[] }) {
  return z.object({
    filledOn: field((v) => {
      const d = parseDateInput(v);
      if (d === null) return `${K}required`;
      if (d === undefined) return `${K}date`;
      return d > c.today ? `${K}dateFuture` : undefined;
    }),
    filledTime: field((v) => (parseTimeInput(v) === undefined ? `${K}time` : undefined)),
    odometer: field((v) => {
      const n = parseInteger(v);
      if (n === null) return `${K}required`;
      return Number.isNaN(n) || n > FUEL_LIMITS.maxOdometer ? `${K}odometer` : undefined;
    }),
    liters: field((v) => {
      const n = parseDecimal(v);
      if (n === null) return `${K}required`;
      if (Number.isNaN(n)) return `${K}litersInvalid`;
      return n <= 0 ? `${K}litersPositive` : n > FUEL_LIMITS.maxLiters ? `${K}litersMax` : undefined;
    }),
    totalPrice: field((v) => {
      const n = parseDecimal(v);
      if (n === null) return `${K}required`;
      return Number.isNaN(n) || n > FUEL_LIMITS.maxPrice ? `${K}priceInvalid` : undefined;
    }),
    isFullTank: z.boolean(),
    station: field((v) => (v.trim().length > FUEL_LIMITS.maxStation ? `${K}stationLong` : undefined)),
    notes: field((v) => (v.length > FUEL_LIMITS.maxNotes ? `${K}notesLong` : undefined)),
  }).superRefine((v, ctx) => {
    // Cross-record rules (same as the database): unique odometer and odometer follows date order.
    const on = parseDateInput(v.filledOn);
    const odo = parseInteger(v.odometer);
    if (!on || odo === null || Number.isNaN(odo)) return;
    const conflict = findFuelConflict({ filledOn: on, odometer: odo }, c.others, c.today);
    if (!conflict || conflict.conflict === 'futureDate') return;
    ctx.addIssue({ code: 'custom', path: ['odometer'], message: `${K}${conflict.conflict}` });
  });
}

const nz = (s: string) => (s.trim() === '' ? null : s.trim());
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Call only with values that passed `makeFuelSchema`. */
export function toFuelInput(v: FuelFormValues, motorcycleId: string, receiptPath: string | null): FuelInput {
  return {
    motorcycleId, filledOn: parseDateInput(v.filledOn) as string, filledTime: parseTimeInput(v.filledTime) ?? null,
    odometer: parseInteger(v.odometer) ?? 0, liters: round2(parseDecimal(v.liters) ?? 0), totalPrice: round2(parseDecimal(v.totalPrice) ?? 0),
    isFullTank: v.isFullTank, station: nz(v.station), notes: nz(v.notes), receiptPath,
  };
}

/** Live price per litre while typing (null until both numbers are valid). */
export function livePricePerLiter(v: Pick<FuelFormValues, 'liters' | 'totalPrice'>): number | null {
  const l = parseDecimal(v.liters);
  const p = parseDecimal(v.totalPrice);
  if (l === null || p === null || Number.isNaN(l) || Number.isNaN(p)) return null;
  return pricePerLiter(p, round2(l));
}
