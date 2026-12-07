import type { Expense, FuelInput, FuelRecord, MaintenanceInput, MaintenanceRecord, MaintenanceSchedule, Motorcycle, MotorcycleInput, ScheduleInput, Trip } from '@/domain/types';

export type RepoErrorCode = 'duplicate_registration' | 'fuel_duplicate_odometer' | 'fuel_future_date' | 'fuel_odometer_order' | 'invalid_data' | 'not_found' | 'network' | 'unauthorized' | 'unknown';

export class RepoError extends Error {
  constructor(public code: RepoErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'RepoError';
  }
}

/**
 * Everything the UI needs from a backend. Two implementations exist: Supabase (real, RLS-protected) and an
 * in-memory demo store (development only). Screens never know which one they are talking to.
 */
export interface Repository {
  readonly mode: 'demo' | 'supabase';

  listMotorcycles(): Promise<Motorcycle[]>;
  createMotorcycle(input: MotorcycleInput): Promise<Motorcycle>;
  updateMotorcycle(id: string, patch: Partial<MotorcycleInput>): Promise<Motorcycle>;
  /** Also removes the motorcycle's records (DB cascade / demo cascade). Photo cleanup is the caller's job. */
  deleteMotorcycle(id: string): Promise<void>;

  listFuel(motorcycleId: string): Promise<FuelRecord[]>;
  /**
   * Same invariants as the database (migration 0007): positive litres, non-negative price, unique odometer per
   * motorcycle, no future date, odometer follows date order. One fuel record = one mirrored fuel expense, kept in
   * step atomically (trigger / demo equivalent): a rejected save leaves neither a record nor an expense.
   */
  createFuel(input: FuelInput): Promise<FuelRecord>;
  updateFuel(id: string, patch: Partial<FuelInput>): Promise<FuelRecord>;
  deleteFuel(id: string): Promise<void>;
  listMaintenance(motorcycleId: string): Promise<MaintenanceRecord[]>;
  listSchedules(motorcycleId: string): Promise<MaintenanceSchedule[]>;
  listTrips(motorcycleId: string): Promise<Trip[]>;

  /** Creating / editing / deleting a record keeps its mirrored expense and the motorcycle's odometer in step (DB triggers; same rules in demo). */
  createMaintenance(input: MaintenanceInput): Promise<MaintenanceRecord>;
  updateMaintenance(id: string, patch: Partial<MaintenanceInput>): Promise<MaintenanceRecord>;
  deleteMaintenance(id: string): Promise<void>;
  createSchedule(input: ScheduleInput): Promise<MaintenanceSchedule>;
  updateSchedule(id: string, patch: Partial<ScheduleInput>): Promise<MaintenanceSchedule>;
  /** Records that pointed at it stay; their link is cleared. */
  deleteSchedule(id: string): Promise<void>;
  /** Receipt images live in the private 'receipts' bucket under the user's own folder. */
  uploadReceipt(localUri: string): Promise<string>;
  removeReceipt(path: string): Promise<void>;
  resolveReceiptUrl(path: string): Promise<string | null>;
  /** All of the user's expenses (the dashboard filters by motorcycle). */
  listExpenses(): Promise<Expense[]>;

  /** Stores a processed local image; returns the path to persist in `photoPath`. */
  uploadPhoto(motorcycleId: string, localUri: string): Promise<string>;
  removePhoto(path: string): Promise<void>;
  /** Displayable URL for a stored path (signed + short-lived for Supabase), or null if unavailable. */
  resolvePhotoUrl(path: string): Promise<string | null>;
}

/** Same rules as the database CHECK constraints, so demo mode rejects what production would. */
export function validateMotorcycleInput(i: Partial<MotorcycleInput>): void {
  const bad = (m: string): never => {
    throw new RepoError('invalid_data', m);
  };
  if (i.brand !== undefined && (i.brand.trim().length < 1 || i.brand.length > 60)) bad('brand');
  if (i.model !== undefined && (i.model.trim().length < 1 || i.model.length > 80)) bad('model');
  if (i.year != null && (!Number.isInteger(i.year) || i.year < 1900 || i.year > 2100)) bad('year');
  if (i.engineCc != null && (!Number.isInteger(i.engineCc) || i.engineCc < 1 || i.engineCc > 3000)) bad('engineCc');
  if (i.registrationNumber != null && (i.registrationNumber.length < 1 || i.registrationNumber.length > 30)) bad('registration');
  if (i.currentMileage !== undefined && (!Number.isInteger(i.currentMileage) || i.currentMileage < 0)) bad('mileage');
  if (i.tankCapacityL != null && !(i.tankCapacityL > 0 && i.tankCapacityL <= 99)) bad('tank');
  if (i.avgConsumptionL100 != null && !(i.avgConsumptionL100 > 0 && i.avgConsumptionL100 <= 99)) bad('consumption');
  if (i.notes != null && i.notes.length > 1000) bad('notes');
}

/** Same rules as the maintenance CHECK constraints (see migration 0006), so demo mode rejects what production would. */
export function validateMaintenanceInput(i: Partial<MaintenanceInput>, ctx: { mileage?: number; performedOn?: string } = {}): void {
  const bad = (m: string): never => {
    throw new RepoError('invalid_data', m);
  };
  if (i.title !== undefined && (i.title.trim().length < 1 || i.title.length > 100)) bad('title');
  if (i.mileage !== undefined && (!Number.isInteger(i.mileage) || i.mileage < 0)) bad('mileage');
  if (i.cost !== undefined && !(i.cost >= 0 && i.cost < 100_000_000)) bad('cost');
  if (i.notes != null && i.notes.length > 2000) bad('notes');
  if (i.provider != null && (i.provider.length < 1 || i.provider.length > 100)) bad('provider');
  if (i.performedOn !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(i.performedOn)) bad('date');
  const mileage = i.mileage ?? ctx.mileage;
  const on = i.performedOn ?? ctx.performedOn;
  if (i.nextDueMileage != null && (!Number.isInteger(i.nextDueMileage) || i.nextDueMileage < 0 || (mileage !== undefined && i.nextDueMileage <= mileage))) bad('nextDueMileage');
  if (i.nextDueOn != null && (!/^\d{4}-\d{2}-\d{2}$/.test(i.nextDueOn) || (on !== undefined && i.nextDueOn <= on))) bad('nextDueOn');
}

export function validateScheduleInput(i: Partial<ScheduleInput>): void {
  const bad = (m: string): never => {
    throw new RepoError('invalid_data', m);
  };
  if (i.title !== undefined && (i.title.trim().length < 1 || i.title.length > 100)) bad('title');
  if (i.intervalKm != null && (!Number.isInteger(i.intervalKm) || i.intervalKm <= 0)) bad('intervalKm');
  if (i.intervalDays != null && (!Number.isInteger(i.intervalDays) || i.intervalDays <= 0)) bad('intervalDays');
}

/** Same rules as the fuel CHECK constraints (see migration 0007). Cross-record rules live in `findFuelConflict`. */
export function validateFuelInput(i: Partial<FuelInput>): void {
  const bad = (m: string): never => {
    throw new RepoError('invalid_data', m);
  };
  if (i.filledOn !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(i.filledOn)) bad('date');
  if (i.filledTime != null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(i.filledTime)) bad('time');
  if (i.odometer !== undefined && (!Number.isInteger(i.odometer) || i.odometer < 0 || i.odometer > 9_999_999)) bad('odometer');
  if (i.liters !== undefined && !(i.liters > 0 && i.liters <= 999)) bad('liters');
  if (i.totalPrice !== undefined && !(i.totalPrice >= 0 && i.totalPrice < 100_000_000)) bad('totalPrice');
  if (i.station != null && (i.station.length < 1 || i.station.length > 80)) bad('station');
  if (i.notes != null && i.notes.length > 500) bad('notes');
}
