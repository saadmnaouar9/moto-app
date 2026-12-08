import type { DocumentCategory, DocumentInput, Expense, ExpenseInput, FuelInput, MotoDocument, FuelRecord, MaintenanceInput, MaintenanceRecord, MaintenanceSchedule, Motorcycle, MotorcycleInput, RoutePoint, ScheduleInput, Trip, TripInput } from '@/domain/types';
import { RepoError } from '@/data/repository';

type Row = Record<string, unknown>;
const num = (v: unknown): number => (typeof v === 'number' ? v : Number(v));
const numOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : num(v));
const str = (v: unknown): string => String(v);
const strOrNull = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

export const rowToMotorcycle = (r: Row): Motorcycle => ({
  id: str(r.id), brand: str(r.brand), model: str(r.model), year: numOrNull(r.year), engineCc: numOrNull(r.engine_cc),
  registrationNumber: strOrNull(r.registration_number), currentMileage: num(r.current_mileage), purchaseDate: strOrNull(r.purchase_date),
  tankCapacityL: numOrNull(r.tank_capacity_l), avgConsumptionL100: numOrNull(r.avg_consumption_l100),
  photoPath: strOrNull(r.photo_path), notes: strOrNull(r.notes),
});

/** Only the fields present in `p` are emitted, so partial updates never overwrite unrelated columns. */
export function motorcycleToRow(p: Partial<MotorcycleInput>): Row {
  const map: Record<keyof MotorcycleInput, string> = {
    brand: 'brand', model: 'model', year: 'year', engineCc: 'engine_cc', registrationNumber: 'registration_number',
    currentMileage: 'current_mileage', purchaseDate: 'purchase_date', tankCapacityL: 'tank_capacity_l',
    avgConsumptionL100: 'avg_consumption_l100', photoPath: 'photo_path', notes: 'notes',
  };
  const out: Row = {};
  for (const k of Object.keys(p) as (keyof MotorcycleInput)[]) out[map[k]] = p[k] ?? null;
  return out;
}

export const rowToFuel = (r: Row): FuelRecord => ({
  id: str(r.id), motorcycleId: str(r.motorcycle_id), filledOn: str(r.filled_on), odometer: num(r.odometer), liters: num(r.liters),
  totalPrice: num(r.total_price), pricePerLiter: num(r.price_per_liter), isFullTank: Boolean(r.is_full_tank), station: strOrNull(r.station),
  notes: strOrNull(r.notes), filledTime: r.filled_time ? str(r.filled_time).slice(0, 5) : null, receiptPath: strOrNull(r.receipt_path),
});
export function fuelToRow(p: Partial<FuelInput>): Row {
  const m: [keyof FuelInput, string][] = [
    ['motorcycleId', 'motorcycle_id'], ['filledOn', 'filled_on'], ['filledTime', 'filled_time'], ['odometer', 'odometer'], ['liters', 'liters'],
    ['totalPrice', 'total_price'], ['isFullTank', 'is_full_tank'], ['station', 'station'], ['notes', 'notes'], ['receiptPath', 'receipt_path'],
  ];
  const out: Row = {};
  for (const [k, col] of m) if (k in p) out[col] = p[k];
  return out;
}
export const rowToMaintenance = (r: Row): MaintenanceRecord => ({
  id: str(r.id), motorcycleId: str(r.motorcycle_id), scheduleId: strOrNull(r.schedule_id), serviceType: str(r.service_type) as MaintenanceRecord['serviceType'],
  title: str(r.title), performedOn: str(r.performed_on), mileage: num(r.mileage), cost: num(r.cost), notes: strOrNull(r.notes), receiptPath: strOrNull(r.receipt_path),
  provider: strOrNull(r.provider), nextDueMileage: numOrNull(r.next_due_mileage), nextDueOn: strOrNull(r.next_due_on),
});
export function maintenanceToRow(p: Partial<MaintenanceInput>): Row {
  const m: [keyof MaintenanceInput, string][] = [
    ['motorcycleId', 'motorcycle_id'], ['scheduleId', 'schedule_id'], ['serviceType', 'service_type'], ['title', 'title'], ['performedOn', 'performed_on'],
    ['mileage', 'mileage'], ['cost', 'cost'], ['notes', 'notes'], ['provider', 'provider'], ['receiptPath', 'receipt_path'],
    ['nextDueMileage', 'next_due_mileage'], ['nextDueOn', 'next_due_on'],
  ];
  const out: Row = {};
  for (const [k, col] of m) if (k in p) out[col] = p[k];
  return out;
}
export function scheduleToRow(p: Partial<ScheduleInput>): Row {
  const m: [keyof ScheduleInput, string][] = [
    ['motorcycleId', 'motorcycle_id'], ['serviceType', 'service_type'], ['title', 'title'], ['intervalKm', 'interval_km'], ['intervalDays', 'interval_days'],
    ['lastDoneMileage', 'last_done_mileage'], ['lastDoneOn', 'last_done_on'], ['nextDueMileage', 'next_due_mileage'], ['nextDueOn', 'next_due_on'], ['isActive', 'is_active'],
  ];
  const out: Row = {};
  for (const [k, col] of m) if (k in p) out[col] = p[k];
  return out;
}
export const rowToSchedule = (r: Row): MaintenanceSchedule => ({
  id: str(r.id), motorcycleId: str(r.motorcycle_id), serviceType: str(r.service_type) as MaintenanceSchedule['serviceType'], title: str(r.title),
  intervalKm: numOrNull(r.interval_km), intervalDays: numOrNull(r.interval_days), lastDoneMileage: numOrNull(r.last_done_mileage),
  lastDoneOn: strOrNull(r.last_done_on), nextDueMileage: numOrNull(r.next_due_mileage), nextDueOn: strOrNull(r.next_due_on), isActive: Boolean(r.is_active),
});
const hhmm = (v: unknown) => (v ? str(v).slice(0, 5) : null);
export const rowToTrip = (r: Row): Trip => ({
  id: str(r.id), motorcycleId: str(r.motorcycle_id), title: str(r.title), tripType: (strOrNull(r.trip_type) ?? 'personal') as Trip['tripType'],
  startLocation: strOrNull(r.start_location), endLocation: strOrNull(r.end_location), destination: strOrNull(r.destination),
  startedOn: str(r.started_on), startedTime: hhmm(r.started_time), endedOn: strOrNull(r.ended_on), endedTime: hhmm(r.ended_time),
  startOdometer: num(r.start_odometer), endOdometer: num(r.end_odometer), distanceKm: num(r.distance_km), trackedWithGps: Boolean(r.tracked_with_gps),
  gpsDistanceKm: numOrNull(r.gps_distance_km), route: Array.isArray(r.route) ? (r.route as RoutePoint[]) : null,
  notes: strOrNull(r.notes), isFavorite: Boolean(r.is_favorite),
});
export function tripToRow(p: Partial<TripInput>): Row {
  const m: [keyof TripInput, string][] = [
    ['motorcycleId', 'motorcycle_id'], ['title', 'title'], ['tripType', 'trip_type'], ['startLocation', 'start_location'], ['endLocation', 'end_location'],
    ['destination', 'destination'], ['startedOn', 'started_on'], ['startedTime', 'started_time'], ['endedOn', 'ended_on'], ['endedTime', 'ended_time'],
    ['startOdometer', 'start_odometer'], ['endOdometer', 'end_odometer'], ['trackedWithGps', 'tracked_with_gps'], ['gpsDistanceKm', 'gps_distance_km'],
    ['route', 'route'], ['notes', 'notes'], ['isFavorite', 'is_favorite'],
  ];
  const out: Row = {};
  for (const [k, col] of m) if (k in p) out[col] = p[k];
  return out;
}
export const rowToExpense = (r: Row): Expense => ({
  id: str(r.id), motorcycleId: strOrNull(r.motorcycle_id), category: str(r.category) as Expense['category'], amount: num(r.amount),
  spentOn: str(r.spent_on), description: strOrNull(r.description), sourceTable: strOrNull(r.source_table) as Expense['sourceTable'], sourceId: strOrNull(r.source_id),
});
export function expenseToRow(p: Partial<ExpenseInput>): Row {
  const m: [keyof ExpenseInput, string][] = [['motorcycleId', 'motorcycle_id'], ['category', 'category'], ['amount', 'amount'], ['spentOn', 'spent_on'], ['description', 'description']];
  const out: Row = {};
  for (const [k, col] of m) if (k in p) out[col] = p[k];
  return out;
}
export const rowToDocumentCategory = (r: Row): DocumentCategory => ({
  id: str(r.id), key: str(r.key), labelFr: str(r.label_fr), labelEn: str(r.label_en), labelAr: str(r.label_ar), hasExpiry: Boolean(r.has_expiry), isSystem: r.user_id === null || r.user_id === undefined,
});
export const rowToDocument = (r: Row): MotoDocument => ({
  id: str(r.id), motorcycleId: strOrNull(r.motorcycle_id), categoryId: str(r.category_id), title: str(r.title), filePath: str(r.file_path),
  mimeType: str(r.mime_type) as MotoDocument['mimeType'], sizeBytes: num(r.size_bytes), issuedOn: strOrNull(r.issued_on), expiresOn: strOrNull(r.expires_on),
  reminderDaysBefore: num(r.reminder_days_before), notes: strOrNull(r.notes),
});
export function documentToRow(p: Partial<DocumentInput>): Row {
  const m: [keyof DocumentInput, string][] = [
    ['motorcycleId', 'motorcycle_id'], ['categoryId', 'category_id'], ['title', 'title'], ['filePath', 'file_path'], ['mimeType', 'mime_type'], ['sizeBytes', 'size_bytes'],
    ['issuedOn', 'issued_on'], ['expiresOn', 'expires_on'], ['reminderDaysBefore', 'reminder_days_before'], ['notes', 'notes'],
  ];
  const out: Row = {};
  for (const [k, col] of m) if (k in p) out[col] = p[k];
  return out;
}

/** PostgREST / Postgres error -> our small, translatable vocabulary. */
export function mapDbError(e: unknown): RepoError {
  if (e instanceof RepoError) return e;
  const err = (e ?? {}) as { code?: string; message?: string; details?: string; name?: string; status?: number };
  const text = `${err.message ?? ''} ${err.details ?? ''}`.toLowerCase();
  if (text.includes('expense_automatic')) return new RepoError('expense_automatic');
  if (text.includes('expense_future_date')) return new RepoError('expense_future_date');
  if (text.includes('document_category_forbidden')) return new RepoError('document_category_forbidden');
  if (text.includes('maximum allowed size') || text.includes('payload too large') || err.status === 413) return new RepoError('file_too_large');
  if (text.includes('mime type') && text.includes('not supported')) return new RepoError('file_type');
  if (err.code === '23505' && text.includes('documents_file_path_uq')) return new RepoError('invalid_data', 'file');
  if (err.code === '23505') return new RepoError(text.includes('fuel_records_moto_odometer_uq') ? 'fuel_duplicate_odometer' : 'duplicate_registration');
  if (text.includes('trip_odometer_overlap')) return new RepoError('trip_odometer_overlap');
  if (text.includes('trip_future_date')) return new RepoError('trip_future_date');
  if (text.includes('trips_end_date_order') || text.includes('trips_end_time_order')) return new RepoError('trip_end_before_start');
  if (text.includes('trip_odometer_order')) return new RepoError('trip_odometer_order');
  if (text.includes('fuel_future_date')) return new RepoError('fuel_future_date');
  if (text.includes('fuel_odometer_inconsistent')) return new RepoError('fuel_odometer_order');
  if (err.code === '23514' || err.code === '23503' || err.code === '22P02' || err.code === '22003') return new RepoError('invalid_data');
  if (err.code === 'PGRST116') return new RepoError('not_found');
  if (err.code === '42501' || err.status === 401 || err.status === 403 || text.includes('row-level security') || text.includes('jwt')) return new RepoError('unauthorized');
  if (text.includes('failed to fetch') || text.includes('network') || err.name === 'TypeError') return new RepoError('network');
  return new RepoError('unknown', err.message);
}
