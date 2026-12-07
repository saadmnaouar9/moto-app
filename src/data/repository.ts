import type { Expense, FuelRecord, MaintenanceRecord, MaintenanceSchedule, Motorcycle, MotorcycleInput, Trip } from '@/domain/types';

export type RepoErrorCode = 'duplicate_registration' | 'invalid_data' | 'not_found' | 'network' | 'unauthorized' | 'unknown';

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
  listMaintenance(motorcycleId: string): Promise<MaintenanceRecord[]>;
  listSchedules(motorcycleId: string): Promise<MaintenanceSchedule[]>;
  listTrips(motorcycleId: string): Promise<Trip[]>;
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
