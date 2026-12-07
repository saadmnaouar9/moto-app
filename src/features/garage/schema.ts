import { z } from 'zod';
import { isoToDateInput, parseDateInput, parseDecimal, parseInteger } from '@/lib/input';
import type { Motorcycle, MotorcycleInput } from '@/domain/types';

/** Form state is all strings (what TextInput gives us); `toMotorcycleInput` converts after validation. */
export interface MotorcycleFormValues {
  brand: string; model: string; year: string; engineCc: string; registrationNumber: string;
  currentMileage: string; purchaseDate: string; tankCapacityL: string; avgConsumptionL100: string; notes: string;
}

export const emptyMotorcycleForm: MotorcycleFormValues = {
  brand: '', model: '', year: '', engineCc: '', registrationNumber: '', currentMileage: '0',
  purchaseDate: '', tankCapacityL: '', avgConsumptionL100: '', notes: '',
};

export const formFromMotorcycle = (m: Motorcycle): MotorcycleFormValues => ({
  brand: m.brand, model: m.model, year: m.year?.toString() ?? '', engineCc: m.engineCc?.toString() ?? '',
  registrationNumber: m.registrationNumber ?? '', currentMileage: String(m.currentMileage), purchaseDate: isoToDateInput(m.purchaseDate),
  tankCapacityL: m.tankCapacityL?.toString().replace('.', ',') ?? '', avgConsumptionL100: m.avgConsumptionL100?.toString().replace('.', ',') ?? '',
  notes: m.notes ?? '',
});

export interface SchemaContext {
  /** Today as ISO date (purchase date cannot be in the future). */
  today: string;
  /** Highest odometer reading already recorded (fuel / service / trip). Mileage cannot go below it. */
  minMileage?: number;
}

type Check = (v: string) => string | undefined;
const field = (check: Check) =>
  z.string().superRefine((v, ctx) => {
    const m = check(v);
    if (m) ctx.addIssue({ code: 'custom', message: m });
  });

export function makeMotorcycleSchema(c: SchemaContext) {
  const maxYear = Number(c.today.slice(0, 4)) + 1;
  return z.object({
    brand: field((v) => (v.trim().length === 0 ? 'garage.validation.required' : v.length > 60 ? 'garage.validation.tooLong' : undefined)),
    model: field((v) => (v.trim().length === 0 ? 'garage.validation.required' : v.length > 80 ? 'garage.validation.tooLong' : undefined)),
    year: field((v) => {
      const n = parseInteger(v);
      return n === null ? undefined : Number.isNaN(n) || n < 1900 || n > maxYear ? 'garage.validation.year' : undefined;
    }),
    engineCc: field((v) => {
      const n = parseInteger(v);
      return n === null ? undefined : Number.isNaN(n) || n < 1 || n > 3000 ? 'garage.validation.engineCc' : undefined;
    }),
    registrationNumber: field((v) => (v.trim().length > 30 ? 'garage.validation.tooLong' : undefined)),
    currentMileage: field((v) => {
      const n = parseInteger(v);
      if (n === null) return 'garage.validation.required';
      if (Number.isNaN(n) || n > 9_999_999) return 'garage.validation.mileage';
      return c.minMileage !== undefined && n < c.minMileage ? 'garage.validation.mileageBelowReading' : undefined;
    }),
    purchaseDate: field((v) => {
      const d = parseDateInput(v);
      if (d === undefined) return 'garage.validation.date';
      return d !== null && d > c.today ? 'garage.validation.dateFuture' : undefined;
    }),
    tankCapacityL: field((v) => {
      const n = parseDecimal(v);
      return n === null ? undefined : Number.isNaN(n) || n <= 0 || n > 99 ? 'garage.validation.tank' : undefined;
    }),
    avgConsumptionL100: field((v) => {
      const n = parseDecimal(v);
      return n === null ? undefined : Number.isNaN(n) || n <= 0 || n > 99 ? 'garage.validation.consumption' : undefined;
    }),
    notes: field((v) => (v.length > 1000 ? 'garage.validation.notesLong' : undefined)),
  });
}

const nz = (s: string) => (s.trim() === '' ? null : s.trim());

/** Call only with values that passed `makeMotorcycleSchema`. */
export function toMotorcycleInput(v: MotorcycleFormValues, photoPath: string | null): MotorcycleInput {
  return {
    brand: v.brand.trim(), model: v.model.trim(), year: parseInteger(v.year), engineCc: parseInteger(v.engineCc),
    registrationNumber: nz(v.registrationNumber), currentMileage: parseInteger(v.currentMileage) ?? 0,
    purchaseDate: parseDateInput(v.purchaseDate) ?? null, tankCapacityL: parseDecimal(v.tankCapacityL),
    avgConsumptionL100: parseDecimal(v.avgConsumptionL100), photoPath, notes: nz(v.notes),
  };
}
