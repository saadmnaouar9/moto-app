/** Domain model. Mirrors the Supabase schema (camelCase). Dates are ISO strings: 'YYYY-MM-DD'. */

export type ServiceType =
  | 'oil_change' | 'oil_filter' | 'air_filter' | 'brake_pads' | 'tires'
  | 'chain' | 'battery' | 'inspection' | 'custom';

export const SERVICE_TYPES: readonly ServiceType[] = [
  'oil_change', 'oil_filter', 'air_filter', 'brake_pads', 'tires', 'chain', 'battery', 'inspection', 'custom',
];

export type ExpenseCategory = 'fuel' | 'maintenance' | 'repair' | 'insurance' | 'registration' | 'equipment' | 'other';
export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'fuel', 'maintenance', 'repair', 'insurance', 'registration', 'equipment', 'other',
];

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
  receiptPath: string | null;
}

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
}

export interface Trip {
  id: string;
  motorcycleId: string;
  title: string;
  destination: string | null;
  startedOn: string;
  startOdometer: number;
  endOdometer: number;
  distanceKm: number;
  trackedWithGps: boolean;
  notes: string | null;
  isFavorite: boolean;
}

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
}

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
