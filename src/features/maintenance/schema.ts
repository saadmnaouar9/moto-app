import { z } from 'zod';
import { daysBetween } from '@/domain/dates';
import { SERVICE_TYPES, type MaintenanceInput, type MaintenanceRecord, type MaintenanceSchedule, type ScheduleInput, type ServiceType } from '@/domain/types';
import { isoToDateInput, parseDateInput, parseDecimal, parseInteger } from '@/lib/input';

/* ------------------------------------------------------------------ service record form */

/** Form state is all strings (what TextInput gives us); `toMaintenanceInput` converts after validation. */
export interface MaintenanceFormValues {
  serviceType: ServiceType;
  title: string;
  performedOn: string;
  mileage: string;
  cost: string;
  provider: string;
  notes: string;
  nextDueMileage: string;
  nextDueOn: string;
  /** '' = no linked reminder. */
  scheduleId: string;
}

export const emptyMaintenanceForm = (today: string, mileage: number): MaintenanceFormValues => ({
  serviceType: 'oil_change', title: '', performedOn: isoToDateInput(today), mileage: String(mileage), cost: '', provider: '', notes: '',
  nextDueMileage: '', nextDueOn: '', scheduleId: '',
});

export const formFromMaintenance = (r: MaintenanceRecord): MaintenanceFormValues => ({
  serviceType: r.serviceType, title: r.title, performedOn: isoToDateInput(r.performedOn), mileage: String(r.mileage),
  cost: r.cost ? (Number.isInteger(r.cost) ? String(r.cost) : r.cost.toFixed(2).replace('.', ',')) : '', provider: r.provider ?? '', notes: r.notes ?? '',
  nextDueMileage: r.nextDueMileage != null ? String(r.nextDueMileage) : '', nextDueOn: isoToDateInput(r.nextDueOn), scheduleId: r.scheduleId ?? '',
});

type Check = (v: string) => string | undefined;
const field = (check: Check) =>
  z.string().superRefine((v, ctx) => {
    const m = check(v);
    if (m) ctx.addIssue({ code: 'custom', message: m });
  });
const K = 'maintenance.form.validation.';
const serviceTypeSchema = z.enum(SERVICE_TYPES as unknown as [ServiceType, ...ServiceType[]]);

export function makeMaintenanceSchema(c: { today: string }) {
  return z.object({
    serviceType: serviceTypeSchema,
    title: field((v) => (v.trim().length === 0 ? `${K}required` : v.length > 100 ? `${K}tooLong` : undefined)),
    performedOn: field((v) => {
      const d = parseDateInput(v);
      if (d === null) return `${K}required`;
      if (d === undefined) return `${K}date`;
      return d > c.today ? `${K}dateFuture` : undefined;
    }),
    mileage: field((v) => {
      const n = parseInteger(v);
      if (n === null) return `${K}required`;
      return Number.isNaN(n) || n > 9_999_999 ? `${K}mileage` : undefined;
    }),
    cost: field((v) => {
      const n = parseDecimal(v);
      return n === null ? undefined : Number.isNaN(n) || n > 9_999_999 ? `${K}cost` : undefined;
    }),
    provider: field((v) => (v.trim().length > 100 ? `${K}tooLong` : undefined)),
    notes: field((v) => (v.length > 2000 ? `${K}notesLong` : undefined)),
    nextDueMileage: field((v) => {
      const n = parseInteger(v);
      return n === null ? undefined : Number.isNaN(n) || n > 9_999_999 ? `${K}mileage` : undefined;
    }),
    nextDueOn: field((v) => (parseDateInput(v) === undefined ? `${K}date` : undefined)),
    scheduleId: z.string(),
  }).superRefine((v, ctx) => {
    // Cross-field boundaries (same rules as the DB CHECKs): the next service must come AFTER this one.
    const km = parseInteger(v.mileage);
    const nextKm = parseInteger(v.nextDueMileage);
    if (nextKm !== null && !Number.isNaN(nextKm) && km !== null && !Number.isNaN(km) && nextKm <= km)
      ctx.addIssue({ code: 'custom', path: ['nextDueMileage'], message: `${K}nextMileage` });
    const on = parseDateInput(v.performedOn);
    const nextOn = parseDateInput(v.nextDueOn);
    if (nextOn && on && nextOn <= on) ctx.addIssue({ code: 'custom', path: ['nextDueOn'], message: `${K}nextDate` });
  });
}

const nz = (s: string) => (s.trim() === '' ? null : s.trim());

/** Call only with values that passed `makeMaintenanceSchema`. */
export function toMaintenanceInput(v: MaintenanceFormValues, motorcycleId: string, receiptPath: string | null): MaintenanceInput {
  return {
    motorcycleId, scheduleId: nz(v.scheduleId), serviceType: v.serviceType, title: v.title.trim(),
    performedOn: parseDateInput(v.performedOn) as string, mileage: parseInteger(v.mileage) ?? 0, cost: parseDecimal(v.cost) ?? 0,
    notes: nz(v.notes), provider: nz(v.provider), receiptPath, nextDueMileage: parseInteger(v.nextDueMileage),
    nextDueOn: parseDateInput(v.nextDueOn) ?? null,
  };
}

/* ------------------------------------------------------------------ reminder form */

export interface ReminderFormValues {
  serviceType: ServiceType;
  title: string;
  intervalKm: string;
  intervalDays: string;
  lastDoneMileage: string;
  lastDoneOn: string;
  isActive: boolean;
}
export const emptyReminderForm: ReminderFormValues = { serviceType: 'oil_change', title: '', intervalKm: '', intervalDays: '', lastDoneMileage: '', lastDoneOn: '', isActive: true };

export const formFromSchedule = (s: MaintenanceSchedule): ReminderFormValues => ({
  serviceType: s.serviceType, title: s.title, intervalKm: s.intervalKm != null ? String(s.intervalKm) : '', intervalDays: s.intervalDays != null ? String(s.intervalDays) : '',
  lastDoneMileage: s.lastDoneMileage != null ? String(s.lastDoneMileage) : '', lastDoneOn: isoToDateInput(s.lastDoneOn), isActive: s.isActive,
});

const R = 'maintenance.reminders.validation.';
const positiveInt = (v: string) => {
  const n = parseInteger(v);
  return n === null ? undefined : Number.isNaN(n) || n <= 0 || n > 999_999 ? `${R}intervalInvalid` : undefined;
};

export function makeReminderSchema() {
  return z.object({
    serviceType: serviceTypeSchema,
    title: field((v) => (v.trim().length === 0 ? `${R}required` : v.length > 100 ? `${R}tooLong` : undefined)),
    intervalKm: field(positiveInt),
    intervalDays: field(positiveInt),
    lastDoneMileage: field((v) => {
      const n = parseInteger(v);
      return n === null ? undefined : Number.isNaN(n) || n > 9_999_999 ? `${R}mileage` : undefined;
    }),
    lastDoneOn: field((v) => (parseDateInput(v) === undefined ? `${R}date` : undefined)),
    isActive: z.boolean(),
  }).superRefine((v, ctx) => {
    if (parseInteger(v.intervalKm) === null && parseInteger(v.intervalDays) === null) {
      ctx.addIssue({ code: 'custom', path: ['intervalKm'], message: `${R}intervalRequired` });
    }
  });
}

export function toScheduleInput(v: ReminderFormValues, motorcycleId: string, keep?: Pick<MaintenanceSchedule, 'nextDueMileage' | 'nextDueOn'>): ScheduleInput {
  return {
    motorcycleId, serviceType: v.serviceType, title: v.title.trim(), intervalKm: parseInteger(v.intervalKm), intervalDays: parseInteger(v.intervalDays),
    lastDoneMileage: parseInteger(v.lastDoneMileage), lastDoneOn: parseDateInput(v.lastDoneOn) ?? null,
    nextDueMileage: keep?.nextDueMileage ?? null, nextDueOn: keep?.nextDueOn ?? null, isActive: v.isActive,
  };
}

export const daysFromNow = (today: string, iso: string) => daysBetween(today, iso);
