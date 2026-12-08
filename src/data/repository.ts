import { findExpenseIssue } from '@/domain/expenses';
import { findDocumentIssue, validateDocumentFile, type FileProblem } from '@/domain/documents';
import type { DocumentCategory, DocumentInput, Expense, ExpenseInput, FuelInput, MotoDocument, FuelRecord, MaintenanceInput, MaintenanceRecord, MaintenanceSchedule, Motorcycle, MotorcycleInput, ScheduleInput, Trip, TripInput } from '@/domain/types';

export type RepoErrorCode = 'duplicate_registration' | 'fuel_duplicate_odometer' | 'fuel_future_date' | 'fuel_odometer_order' | 'trip_future_date' | 'trip_odometer_overlap' | 'trip_end_before_start' | 'trip_odometer_order' | 'expense_automatic' | 'expense_future_date' | 'expense_category_reserved' | 'document_category_forbidden' | 'file_empty' | 'file_type' | 'file_too_large' | 'file_mismatch' | 'upload_failed' | 'invalid_data' | 'not_found' | 'network' | 'unauthorized' | 'unknown';

export class RepoError extends Error {
  constructor(public code: RepoErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'RepoError';
  }
}

export interface DocumentFileInput { bytes: Uint8Array; mimeType: string | null }

export const fileProblemCode = (p: FileProblem): RepoErrorCode => ({ empty: 'file_empty', type: 'file_type', size: 'file_too_large', mismatch: 'file_mismatch' } as const)[p];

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
  /**
   * Same invariants as the database (migration 0008): end odometer >= start, end not before start, no future date, odometer
   * range may not overlap another trip of the motorcycle. A trip NEVER creates an expense. The odometer bump is forward-only.
   */
  createTrip(input: TripInput): Promise<Trip>;
  updateTrip(id: string, patch: Partial<TripInput>): Promise<Trip>;
  deleteTrip(id: string): Promise<void>;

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
  /**
   * MANUAL expenses only (migration 0009). Fuel / maintenance expenses are mirrors of their records: creating, editing or
   * deleting one directly fails with `expense_automatic` (change the source record instead). Manual rules: not fuel /
   * maintenance, amount > 0, date not in the future.
   */
  createExpense(input: ExpenseInput): Promise<Expense>;
  updateExpense(id: string, patch: Partial<ExpenseInput>): Promise<Expense>;
  deleteExpense(id: string): Promise<void>;

  listDocumentCategories(): Promise<DocumentCategory[]>;
  listDocuments(): Promise<MotoDocument[]>;
  createDocument(input: DocumentInput): Promise<MotoDocument>;
  updateDocument(id: string, patch: Partial<DocumentInput>): Promise<MotoDocument>;
  /** Removes the row only; the stored file is removed separately (`removeDocumentFile`) so a failure never loses the record. */
  deleteDocument(id: string): Promise<void>;
  /**
   * Validates (size, real content type via magic bytes, reported type) and stores a file in the PRIVATE 'documents' bucket under
   * the user's own folder. Returns the object path to persist in `filePath`.
   */
  uploadDocumentFile(file: DocumentFileInput): Promise<string>;
  removeDocumentFile(path: string): Promise<void>;
  /** Short-lived signed URL (demo: data URL), or null when the file is unavailable. */
  resolveDocumentUrl(path: string): Promise<string | null>;
  /** Object paths currently stored for the user (used to sweep files that no row references). */
  listDocumentFiles(): Promise<string[]>;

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

/** Same rules as the trip CHECK constraints (see migration 0008). Cross-trip rules live in `findTripConflict`. */
export function validateTripInput(i: Partial<TripInput>): void {
  const bad = (m: string): never => {
    throw new RepoError('invalid_data', m);
  };
  const date = /^\d{4}-\d{2}-\d{2}$/;
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (i.title !== undefined && (i.title.trim().length < 1 || i.title.length > 100)) bad('title');
  if (i.tripType !== undefined && !['personal', 'commuting', 'touring', 'other'].includes(i.tripType)) bad('tripType');
  for (const k of ['startLocation', 'endLocation'] as const) if (i[k] != null && (i[k]!.length < 1 || i[k]!.length > 120)) bad(k);
  if (i.destination != null && (i.destination.length < 1 || i.destination.length > 120)) bad('destination');
  if (i.startedOn !== undefined && !date.test(i.startedOn)) bad('startedOn');
  if (i.endedOn != null && !date.test(i.endedOn)) bad('endedOn');
  if (i.startedTime != null && !time.test(i.startedTime)) bad('startedTime');
  if (i.endedTime != null && !time.test(i.endedTime)) bad('endedTime');
  for (const k of ['startOdometer', 'endOdometer'] as const) if (i[k] !== undefined && (!Number.isInteger(i[k]) || i[k]! < 0 || i[k]! > 9_999_999)) bad(k);
  if (i.gpsDistanceKm != null && !(i.gpsDistanceKm >= 0)) bad('gpsDistanceKm');
  if (i.notes != null && i.notes.length > 2000) bad('notes');
  if (i.route != null && (!Array.isArray(i.route) || i.route.length > 2000)) bad('route');
  if (i.route != null && i.trackedWithGps === false) bad('routeNeedsGps');
}

/** Same rules as migration 0009 for manual expenses. `todayIso` is the device date (the DB tolerates a one-day skew). */
export function validateExpenseInput(i: Pick<ExpenseInput, 'category' | 'amount' | 'spentOn' | 'description'>, todayIso: string): void {
  const issue = findExpenseIssue(i, todayIso);
  if (!issue) return;
  throw new RepoError(issue === 'categoryReserved' ? 'expense_category_reserved' : issue === 'dateFuture' ? 'expense_future_date' : 'invalid_data', issue);
}

/** Same rules as the documents CHECK constraints (migration 0001 + 0009). */
export function validateDocumentInput(i: Pick<DocumentInput, 'title' | 'issuedOn' | 'expiresOn' | 'reminderDaysBefore' | 'notes' | 'mimeType' | 'sizeBytes'>): void {
  const issue = findDocumentIssue(i);
  if (issue) throw new RepoError('invalid_data', issue);
}

/** Validates the bytes about to be stored; returns the detected content type. */
export function checkDocumentBytes(file: DocumentFileInput): NonNullable<MotoDocument['mimeType']> {
  const r = validateDocumentFile({ reportedMime: file.mimeType, sizeBytes: file.bytes.length, head: file.bytes.subarray(0, 16) });
  if (!r.ok) throw new RepoError(fileProblemCode(r.problem), r.problem);
  return r.mime;
}
