/** Domain model. Mirrors the Supabase schema (camelCase). Dates are ISO strings: 'YYYY-MM-DD'. */

export type ServiceType =
  | 'oil_change' | 'oil_filter' | 'air_filter' | 'brake_pads' | 'brake_fluid' | 'tires'
  | 'chain' | 'battery' | 'spark_plug' | 'general_service' | 'repair' | 'custom';

/** Display order of the category picker / filters. Matches the DB CHECK constraint. */
export const SERVICE_TYPES: readonly ServiceType[] = [
  'oil_change', 'oil_filter', 'air_filter', 'brake_pads', 'brake_fluid', 'tires', 'chain', 'battery', 'spark_plug',
  'general_service', 'repair', 'custom',
];

export type ExpenseCategory = 'fuel' | 'maintenance' | 'repair' | 'insurance' | 'registration' | 'equipment' | 'accessories' | 'other';
export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'fuel', 'maintenance', 'repair', 'insurance', 'registration', 'equipment', 'accessories', 'other',
];
/** Fuel and maintenance expenses exist ONLY as mirrors of their records (never typed by hand, so they can't be double-entered). */
export const AUTOMATIC_ONLY_CATEGORIES: readonly ExpenseCategory[] = ['fuel', 'maintenance'];
export const MANUAL_EXPENSE_CATEGORIES: readonly ExpenseCategory[] = EXPENSE_CATEGORIES.filter((c) => !AUTOMATIC_ONLY_CATEGORIES.includes(c));

export interface Motorcycle {
  id: string;
  brand: string;
  model: string;
  year: number | null;
  engineCc: number | null;
  registrationNumber: string | null;
  currentMileage: number;
  purchaseDate: string | null;
  tankCapacityL: number | null;
  avgConsumptionL100: number | null;
  /** Path in the private 'motorcycle-photos' bucket (or a bundled asset key in demo mode). */
  photoPath: string | null;
  notes: string | null;
}

/** Editable fields of a motorcycle (everything except identity). */
export type MotorcycleInput = Omit<Motorcycle, 'id'>;

export interface MaintenanceRecord {
  id: string;
  motorcycleId: string;
  scheduleId: string | null;
  serviceType: ServiceType;
  title: string;
  performedOn: string;
  mileage: number;
  cost: number;
  notes: string | null;
  /** Garage / workshop / person who did the work. */
  provider: string | null;
  /** Receipt image in the private 'receipts' bucket (or a local URI in demo mode). */
  receiptPath: string | null;
  /** The user's own "next service" for this record (both optional). */
  nextDueMileage: number | null;
  nextDueOn: string | null;
}
export type MaintenanceInput = Omit<MaintenanceRecord, 'id'>;

export interface MaintenanceSchedule {
  id: string;
  motorcycleId: string;
  serviceType: ServiceType;
  title: string;
  intervalKm: number | null;
  intervalDays: number | null;
  lastDoneMileage: number | null;
  lastDoneOn: string | null;
  nextDueMileage: number | null;
  nextDueOn: string | null;
  isActive: boolean;
}
export type ScheduleInput = Omit<MaintenanceSchedule, 'id'>;

export interface FuelRecord {
  id: string;
  motorcycleId: string;
  filledOn: string;
  odometer: number;
  liters: number;
  totalPrice: number;
  pricePerLiter: number;
  isFullTank: boolean;
  station: string | null;
  notes: string | null;
  /** 'HH:mm' (24 h) or null when the user did not record a time. */
  filledTime: string | null;
  receiptPath: string | null;
}
/** What the user provides. `pricePerLiter` is always computed from total/litres (the database generates it too). */
export type FuelInput = Omit<FuelRecord, 'id' | 'pricePerLiter'>;

export const TRIP_TYPES = ['personal', 'commuting', 'touring', 'other'] as const;
export type TripType = (typeof TRIP_TYPES)[number];

/** One validated GPS fix. `t` = epoch ms; `seg` = continuous segment (a GPS interruption starts a new one). */
export interface RoutePoint { lat: number; lng: number; t: number; seg: number }

export interface Trip {
  id: string;
  motorcycleId: string;
  title: string;
  tripType: TripType;
  startLocation: string | null;
  endLocation: string | null;
  destination: string | null;
  startedOn: string;
  /** 'HH:mm' or null. */
  startedTime: string | null;
  endedOn: string | null;
  endedTime: string | null;
  startOdometer: number;
  endOdometer: number;
  /** Always endOdometer - startOdometer (the database generates it too). */
  distanceKm: number;
  trackedWithGps: boolean;
  /** Distance measured by GPS (separate from the odometer distance). Only for tracked trips. */
  gpsDistanceKm: number | null;
  /** Recorded route (simplified), only for GPS-tracked trips. */
  route: RoutePoint[] | null;
  notes: string | null;
  isFavorite: boolean;
}
export type TripInput = Omit<Trip, 'id' | 'distanceKm'>;

export interface Expense {
  id: string;
  motorcycleId: string | null;
  category: ExpenseCategory;
  amount: number;
  spentOn: string;
  description: string | null;
  sourceTable: 'fuel_records' | 'maintenance_records' | null;
  sourceId: string | null;
}
/** Manual expenses only; automatic ones are created from their source record. */
export type ExpenseInput = Omit<Expense, 'id' | 'sourceTable' | 'sourceId'>;

export interface DocumentCategory {
  id: string;
  key: string;
  labelFr: string;
  labelEn: string;
  labelAr: string;
  hasExpiry: boolean;
  isSystem: boolean;
}

export interface MotoDocument {
  id: string;
  motorcycleId: string | null;
  categoryId: string;
  title: string;
  filePath: string;
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
  issuedOn: string | null;
  expiresOn: string | null;
  reminderDaysBefore: number;
  notes: string | null;
}
export type DocumentInput = Omit<MotoDocument, 'id'>;

export interface DemoData {
  userId: string;
  motorcycles: Motorcycle[];
  maintenanceRecords: MaintenanceRecord[];
  maintenanceSchedules: MaintenanceSchedule[];
  fuelRecords: FuelRecord[];
  trips: Trip[];
  expenses: Expense[];
  documentCategories: DocumentCategory[];
  documents: MotoDocument[];
}
