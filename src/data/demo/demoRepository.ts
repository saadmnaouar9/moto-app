import { buildDemoData } from '@/data/demo/seed';
import { RepoError, checkDocumentBytes, validateDocumentInput, validateExpenseInput, validateFuelInput, validateMaintenanceInput, validateMotorcycleInput, validateScheduleInput, validateTripInput, type DocumentFileInput, type Repository } from '@/data/repository';
import { mimeToExt } from '@/domain/documents';
import { toISODate } from '@/domain/dates';
import { findFuelConflict, pricePerLiter } from '@/domain/fuelAnalysis';
import { findTripConflict } from '@/domain/trips';
import type { DemoData, DocumentInput, Expense, ExpenseInput, FuelInput, MotoDocument, FuelRecord, MaintenanceInput, MaintenanceRecord, MaintenanceSchedule, Motorcycle, MotorcycleInput, ScheduleInput, Trip, TripInput } from '@/domain/types';

const sleep = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve());
/** Placeholder shown for the seeded sample documents (they have no real file). */
const SAMPLE_FILE_URL = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="560" viewBox="0 0 420 560"><rect width="420" height="560" fill="#f4f1ee"/><rect x="28" y="28" width="364" height="504" rx="10" fill="#fff" stroke="#d8d2cc"/><rect x="56" y="64" width="150" height="14" rx="4" fill="#FF6B35"/><g fill="#d8d2cc"><rect x="56" y="110" width="308" height="8" rx="3"/><rect x="56" y="134" width="270" height="8" rx="3"/><rect x="56" y="158" width="290" height="8" rx="3"/><rect x="56" y="206" width="308" height="8" rx="3"/><rect x="56" y="230" width="220" height="8" rx="3"/></g><text x="210" y="470" text-anchor="middle" font-family="sans-serif" font-size="22" fill="#b9b0a8">DEMO</text></svg>',
)}`;
const toBase64 = (b: Uint8Array) => {
  let bin = '';
  for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(bin);
};
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** In-memory backend for development / demo mode. Lives only in RAM and is rebuilt on every demo sign-in. */
export class DemoRepository implements Repository {
  readonly mode = 'demo' as const;
  private db: DemoData;
  private seq = 100;
  /** Test hook: make the next call(s) fail like a flaky network. */
  failNext = 0;
  /** Test hook: the mirrored-expense step of the next fuel write fails; like a DB transaction, the whole write is rolled back. */
  failExpenseSyncNext = 0;
  /** Test hook: the next file upload(s) fail after validation (flaky storage). */
  failUploadNext = 0;
  /** Demo "bucket", separate from any real storage: object path -> bytes + stored time. Lives in RAM only. */
  private files = new Map<string, { bytes: Uint8Array; mime: string; at: number }>();

  constructor(today: Date = new Date(), private latencyMs = 220) {
    this.db = buildDemoData(today);
  }

  private async tick() {
    await sleep(this.latencyMs);
    if (this.failNext > 0) {
      this.failNext--;
      throw new RepoError('network');
    }
  }

  private find(id: string): Motorcycle {
    const m = this.db.motorcycles.find((x) => x.id === id);
    if (!m) throw new RepoError('not_found');
    return m;
  }

  private assertUniqueRegistration(reg: string | null | undefined, exceptId?: string) {
    if (!reg) return;
    const dup = this.db.motorcycles.some((m) => m.id !== exceptId && m.registrationNumber?.toLowerCase() === reg.toLowerCase());
    if (dup) throw new RepoError('duplicate_registration');
  }

  async listMotorcycles() {
    await this.tick();
    return clone(this.db.motorcycles);
  }

  async createMotorcycle(input: MotorcycleInput) {
    await this.tick();
    validateMotorcycleInput(input);
    this.assertUniqueRegistration(input.registrationNumber);
    const m: Motorcycle = { ...input, brand: input.brand.trim(), model: input.model.trim(), id: `moto-new-${++this.seq}` };
    this.db.motorcycles.push(m);
    return clone(m);
  }

  async updateMotorcycle(id: string, patch: Partial<MotorcycleInput>) {
    await this.tick();
    const m = this.find(id);
    validateMotorcycleInput(patch);
    if ('registrationNumber' in patch) this.assertUniqueRegistration(patch.registrationNumber, id);
    Object.assign(m, patch);
    return clone(m);
  }

  async deleteMotorcycle(id: string) {
    await this.tick();
    this.find(id);
    const d = this.db;
    d.motorcycles = d.motorcycles.filter((m) => m.id !== id);
    d.maintenanceRecords = d.maintenanceRecords.filter((r) => r.motorcycleId !== id);
    d.maintenanceSchedules = d.maintenanceSchedules.filter((r) => r.motorcycleId !== id);
    d.fuelRecords = d.fuelRecords.filter((r) => r.motorcycleId !== id);
    d.trips = d.trips.filter((r) => r.motorcycleId !== id);
    d.expenses = d.expenses.filter((r) => r.motorcycleId !== id);
    d.documents = d.documents.filter((r) => r.motorcycleId !== id);
  }

  async listFuel(id: string) { await this.tick(); return clone(this.db.fuelRecords.filter((r) => r.motorcycleId === id)); }
  async listMaintenance(id: string) { await this.tick(); return clone(this.db.maintenanceRecords.filter((r) => r.motorcycleId === id)); }
  async listSchedules(id: string) { await this.tick(); return clone(this.db.maintenanceSchedules.filter((r) => r.motorcycleId === id)); }
  async listTrips(id: string) { await this.tick(); return clone(this.db.trips.filter((r) => r.motorcycleId === id)); }
  async listExpenses() { await this.tick(); return clone(this.db.expenses); }

  /* ---- maintenance: same invariants as the DB (composite FKs, CHECKs, triggers) ---- */

  private findRecord(id: string): MaintenanceRecord {
    const r = this.db.maintenanceRecords.find((x) => x.id === id);
    if (!r) throw new RepoError('not_found');
    return r;
  }
  private findSchedule(id: string): MaintenanceSchedule {
    const r = this.db.maintenanceSchedules.find((x) => x.id === id);
    if (!r) throw new RepoError('not_found');
    return r;
  }
  /** FK: the motorcycle must exist; a linked reminder must belong to the SAME motorcycle. */
  private assertLinks(motorcycleId: string, scheduleId: string | null | undefined) {
    if (!this.db.motorcycles.some((m) => m.id === motorcycleId)) throw new RepoError('invalid_data', 'motorcycle');
    if (scheduleId && this.db.maintenanceSchedules.find((x) => x.id === scheduleId)?.motorcycleId !== motorcycleId) throw new RepoError('invalid_data', 'schedule');
  }
  /** Trigger bump_mileage: the odometer only ever moves forward. */
  private bumpMileage(motorcycleId: string, reading: number) {
    const m = this.db.motorcycles.find((x) => x.id === motorcycleId);
    if (m && reading > m.currentMileage) m.currentMileage = reading;
  }
  /** Trigger sync_expense_from_maintenance: one mirrored expense per record with a cost, none otherwise. */
  private syncExpense(r: MaintenanceRecord) {
    const rest = this.db.expenses.filter((e) => !(e.sourceTable === 'maintenance_records' && e.sourceId === r.id));
    if (r.cost > 0) {
      const e: Expense = {
        id: `exp-${r.id}`, motorcycleId: r.motorcycleId, category: r.serviceType === 'repair' ? 'repair' : 'maintenance', amount: r.cost,
        spentOn: r.performedOn, description: r.title, sourceTable: 'maintenance_records', sourceId: r.id,
      };
      rest.push(e);
    }
    this.db.expenses = rest;
  }

  async createMaintenance(input: MaintenanceInput) {
    await this.tick();
    validateMaintenanceInput(input);
    this.assertLinks(input.motorcycleId, input.scheduleId);
    const r: MaintenanceRecord = { ...input, title: input.title.trim(), id: `mnt-new-${++this.seq}` };
    this.db.maintenanceRecords.push(r);
    this.bumpMileage(r.motorcycleId, r.mileage);
    this.syncExpense(r);
    return clone(r);
  }

  async updateMaintenance(id: string, patch: Partial<MaintenanceInput>) {
    await this.tick();
    const r = this.findRecord(id);
    if (patch.motorcycleId !== undefined && patch.motorcycleId !== r.motorcycleId) throw new RepoError('invalid_data', 'motorcycle');
    validateMaintenanceInput(patch, { mileage: r.mileage, performedOn: r.performedOn });
    if ('scheduleId' in patch) this.assertLinks(r.motorcycleId, patch.scheduleId);
    // The next-due CHECKs are evaluated against the row AFTER the update.
    const next = { ...r, ...patch };
    validateMaintenanceInput({ nextDueMileage: next.nextDueMileage, nextDueOn: next.nextDueOn }, { mileage: next.mileage, performedOn: next.performedOn });
    Object.assign(r, patch);
    if (patch.title !== undefined) r.title = r.title.trim();
    this.bumpMileage(r.motorcycleId, r.mileage);
    this.syncExpense(r);
    return clone(r);
  }

  async deleteMaintenance(id: string) {
    await this.tick();
    this.findRecord(id);
    this.db.maintenanceRecords = this.db.maintenanceRecords.filter((r) => r.id !== id);
    this.db.expenses = this.db.expenses.filter((e) => !(e.sourceTable === 'maintenance_records' && e.sourceId === id));
  }

  /* ---- fuel: same invariants as migration 0007 (CHECKs, unique odometer, date/odometer order, expense mirror) ---- */

  private findFuel(id: string): FuelRecord {
    const r = this.db.fuelRecords.find((x) => x.id === id);
    if (!r) throw new RepoError('not_found');
    return r;
  }
  /** Triggers check_fuel + the unique index, evaluated against the row AFTER the write. */
  private assertFuelRules(r: Pick<FuelRecord, 'filledOn' | 'odometer' | 'motorcycleId'>, selfId?: string) {
    if (!this.db.motorcycles.some((m) => m.id === r.motorcycleId)) throw new RepoError('invalid_data', 'motorcycle');
    const others = this.db.fuelRecords.filter((x) => x.motorcycleId === r.motorcycleId && x.id !== selfId);
    // The DB tolerates a one-day skew between the device and the server clock.
    const c = findFuelConflict(r, others, toISODate(new Date(Date.now() + 86_400_000)));
    if (c?.conflict === 'futureDate') throw new RepoError('fuel_future_date');
    if (c?.conflict === 'duplicateOdometer') throw new RepoError('fuel_duplicate_odometer');
    if (c) throw new RepoError('fuel_odometer_order');
  }
  /** Trigger sync_expense_from_fuel: exactly one 'fuel' expense per record (zero-cost fills included). */
  private syncFuelExpense(r: FuelRecord) {
    if (this.failExpenseSyncNext > 0) {
      this.failExpenseSyncNext--;
      throw new RepoError('unknown', 'expense sync failed');
    }
    const rest = this.db.expenses.filter((e) => !(e.sourceTable === 'fuel_records' && e.sourceId === r.id));
    rest.push({
      id: `exp-${r.id}`, motorcycleId: r.motorcycleId, category: 'fuel', amount: r.totalPrice, spentOn: r.filledOn,
      description: r.station, sourceTable: 'fuel_records', sourceId: r.id,
    });
    this.db.expenses = rest;
  }

  async createFuel(input: FuelInput) {
    await this.tick();
    validateFuelInput(input);
    this.assertFuelRules(input);
    const r: FuelRecord = { ...input, id: `fuel-new-${++this.seq}`, pricePerLiter: pricePerLiter(input.totalPrice, input.liters) ?? 0 };
    const snapshot = { fuel: this.db.fuelRecords, expenses: this.db.expenses, mileage: this.find(r.motorcycleId).currentMileage };
    this.db.fuelRecords = [...this.db.fuelRecords, r];
    try {
      this.bumpMileage(r.motorcycleId, r.odometer);
      this.syncFuelExpense(r);
    } catch (e) {
      this.rollbackFuel(snapshot, r.motorcycleId);
      throw e;
    }
    return clone(r);
  }

  async updateFuel(id: string, patch: Partial<FuelInput>) {
    await this.tick();
    const cur = this.findFuel(id);
    if (patch.motorcycleId !== undefined && patch.motorcycleId !== cur.motorcycleId) throw new RepoError('invalid_data', 'motorcycle');
    validateFuelInput(patch);
    const next: FuelRecord = { ...cur, ...patch };
    next.pricePerLiter = pricePerLiter(next.totalPrice, next.liters) ?? 0;
    if (patch.filledOn !== undefined || patch.odometer !== undefined) this.assertFuelRules(next, id);
    const snapshot = { fuel: this.db.fuelRecords, expenses: this.db.expenses, mileage: this.find(cur.motorcycleId).currentMileage };
    this.db.fuelRecords = this.db.fuelRecords.map((x) => (x.id === id ? next : x));
    try {
      this.bumpMileage(next.motorcycleId, next.odometer);
      this.syncFuelExpense(next);
    } catch (e) {
      this.rollbackFuel(snapshot, cur.motorcycleId);
      throw e;
    }
    return clone(next);
  }

  async deleteFuel(id: string) {
    await this.tick();
    this.findFuel(id);
    this.db.fuelRecords = this.db.fuelRecords.filter((r) => r.id !== id);
    this.db.expenses = this.db.expenses.filter((e) => !(e.sourceTable === 'fuel_records' && e.sourceId === id));
  }

  private rollbackFuel(s: { fuel: FuelRecord[]; expenses: Expense[]; mileage: number }, motorcycleId: string) {
    this.db.fuelRecords = s.fuel;
    this.db.expenses = s.expenses;
    this.find(motorcycleId).currentMileage = s.mileage;
  }

  /* ---- trips: same invariants as migration 0008. A trip never creates an expense. ---- */

  private findTrip(id: string): Trip {
    const r = this.db.trips.find((x) => x.id === id);
    if (!r) throw new RepoError('not_found');
    return r;
  }
  private assertTripRules(t: TripInput | Trip, selfId?: string) {
    if (!this.db.motorcycles.some((m) => m.id === t.motorcycleId)) throw new RepoError('invalid_data', 'motorcycle');
    const others = this.db.trips.filter((x) => x.motorcycleId === t.motorcycleId && x.id !== selfId);
    // The DB tolerates a one-day skew between the device and the server clock.
    const c = findTripConflict(t, others, toISODate(new Date(Date.now() + 86_400_000)));
    if (!c) return;
    throw new RepoError(c.conflict === 'futureDate' ? 'trip_future_date' : c.conflict === 'endBeforeStart' ? 'trip_end_before_start' : c.conflict === 'odometerOrder' ? 'trip_odometer_order' : 'trip_odometer_overlap');
  }
  async createTrip(input: TripInput) {
    await this.tick();
    validateTripInput(input);
    this.assertTripRules(input);
    const t: Trip = { ...input, title: input.title.trim(), id: `trip-new-${++this.seq}`, distanceKm: input.endOdometer - input.startOdometer };
    this.db.trips = [...this.db.trips, t];
    this.bumpMileage(t.motorcycleId, t.endOdometer);
    return clone(t);
  }
  async updateTrip(id: string, patch: Partial<TripInput>) {
    await this.tick();
    const cur = this.findTrip(id);
    if (patch.motorcycleId !== undefined && patch.motorcycleId !== cur.motorcycleId) throw new RepoError('invalid_data', 'motorcycle');
    validateTripInput(patch);
    const next: Trip = { ...cur, ...patch };
    next.distanceKm = next.endOdometer - next.startOdometer;
    validateTripInput({ route: next.route, trackedWithGps: next.trackedWithGps });
    this.assertTripRules(next, id);
    this.db.trips = this.db.trips.map((x) => (x.id === id ? next : x));
    this.bumpMileage(next.motorcycleId, next.endOdometer);
    return clone(next);
  }
  async deleteTrip(id: string) {
    await this.tick();
    this.findTrip(id);
    this.db.trips = this.db.trips.filter((x) => x.id !== id);
  }

  async createSchedule(input: ScheduleInput) {
    await this.tick();
    validateScheduleInput(input);
    if (input.intervalKm == null && input.intervalDays == null) throw new RepoError('invalid_data', 'interval');
    this.assertLinks(input.motorcycleId, null);
    const s: MaintenanceSchedule = { ...input, title: input.title.trim(), id: `sch-new-${++this.seq}` };
    this.db.maintenanceSchedules.push(s);
    return clone(s);
  }

  async updateSchedule(id: string, patch: Partial<ScheduleInput>) {
    await this.tick();
    const s = this.findSchedule(id);
    validateScheduleInput(patch);
    const next = { ...s, ...patch };
    if (next.intervalKm == null && next.intervalDays == null) throw new RepoError('invalid_data', 'interval');
    Object.assign(s, patch);
    return clone(s);
  }

  async deleteSchedule(id: string) {
    await this.tick();
    this.findSchedule(id);
    this.db.maintenanceSchedules = this.db.maintenanceSchedules.filter((s) => s.id !== id);
    for (const r of this.db.maintenanceRecords) if (r.scheduleId === id) r.scheduleId = null;
  }

  /* ---- manual expenses: same rules as migration 0009 (guard_expense + expense_manual_rules) ---- */

  private findExpense(id: string): Expense {
    const e = this.db.expenses.find((x) => x.id === id);
    if (!e) throw new RepoError('not_found');
    return e;
  }
  private assertExpenseLinks(motorcycleId: string | null) {
    if (motorcycleId && !this.db.motorcycles.some((m) => m.id === motorcycleId)) throw new RepoError('invalid_data', 'motorcycle');
  }
  async createExpense(input: ExpenseInput) {
    await this.tick();
    // The DB tolerates a one-day skew between the device and the server clock.
    validateExpenseInput(input, toISODate(new Date()));
    this.assertExpenseLinks(input.motorcycleId);
    const e: Expense = { ...input, id: `exp-man-new-${++this.seq}`, sourceTable: null, sourceId: null };
    this.db.expenses = [...this.db.expenses, e];
    return clone(e);
  }
  async updateExpense(id: string, patch: Partial<ExpenseInput>) {
    await this.tick();
    const cur = this.findExpense(id);
    if (cur.sourceTable) throw new RepoError('expense_automatic');
    const next: Expense = { ...cur, ...patch };
    validateExpenseInput(next, toISODate(new Date()));
    if ('motorcycleId' in patch) this.assertExpenseLinks(next.motorcycleId);
    this.db.expenses = this.db.expenses.map((x) => (x.id === id ? next : x));
    return clone(next);
  }
  async deleteExpense(id: string) {
    await this.tick();
    if (this.findExpense(id).sourceTable) throw new RepoError('expense_automatic');
    this.db.expenses = this.db.expenses.filter((x) => x.id !== id);
  }

  /* ---- documents: same invariants as the DB (CHECKs, one file per document, category ownership) ---- */

  private findDocument(id: string): MotoDocument {
    const d = this.db.documents.find((x) => x.id === id);
    if (!d) throw new RepoError('not_found');
    return d;
  }
  private assertDocumentRules(d: DocumentInput, selfId?: string) {
    validateDocumentInput(d);
    this.assertExpenseLinks(d.motorcycleId);
    if (!this.db.documentCategories.some((c) => c.id === d.categoryId)) throw new RepoError('invalid_data', 'category');
    if (!d.filePath.startsWith(`${this.db.userId}/`)) throw new RepoError('invalid_data', 'filePath');
    if (this.db.documents.some((x) => x.id !== selfId && x.filePath === d.filePath)) throw new RepoError('invalid_data', 'file');
  }
  async listDocumentCategories() { await this.tick(); return clone(this.db.documentCategories); }
  async listDocuments() { await this.tick(); return clone(this.db.documents); }
  async createDocument(input: DocumentInput) {
    await this.tick();
    this.assertDocumentRules(input);
    const d: MotoDocument = { ...input, title: input.title.trim(), id: `doc-new-${++this.seq}` };
    this.db.documents = [...this.db.documents, d];
    return clone(d);
  }
  async updateDocument(id: string, patch: Partial<DocumentInput>) {
    await this.tick();
    const cur = this.findDocument(id);
    const next: MotoDocument = { ...cur, ...patch };
    if (patch.title !== undefined) next.title = patch.title.trim();
    this.assertDocumentRules(next, id);
    this.db.documents = this.db.documents.map((x) => (x.id === id ? next : x));
    return clone(next);
  }
  async deleteDocument(id: string) {
    await this.tick();
    this.findDocument(id);
    this.db.documents = this.db.documents.filter((x) => x.id !== id);
  }
  async uploadDocumentFile(file: DocumentFileInput) {
    await this.tick();
    const mime = checkDocumentBytes(file);
    if (this.failUploadNext > 0) {
      this.failUploadNext--;
      throw new RepoError('upload_failed');
    }
    const path = `${this.db.userId}/doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${mimeToExt(mime)}`;
    this.files.set(path, { bytes: file.bytes.slice(), mime, at: Date.now() });
    return path;
  }
  async removeDocumentFile(path: string) {
    if (path.startsWith(`${this.db.userId}/`)) this.files.delete(path);
  }
  async resolveDocumentUrl(path: string) {
    const f = this.files.get(path);
    if (f) return `data:${f.mime};base64,${toBase64(f.bytes)}`;
    return this.db.documents.some((d) => d.filePath === path) ? SAMPLE_FILE_URL : null;
  }
  async listDocumentFiles() { return [...this.files.keys()]; }
  /** Test helper: how many demo files are stored, and whether one exists. */
  hasFile(path: string) { return this.files.has(path); }
  fileCount() { return this.files.size; }

  async uploadReceipt(localUri: string) { await this.tick(); return localUri; }
  async removeReceipt() { /* nothing stored remotely */ }
  async resolveReceiptUrl(path: string) { return /^(file|blob|data|https?):/.test(path) ? path : null; }

  /** Demo keeps the processed local file URI as the "path"; nothing leaves the device. */
  async uploadPhoto(_id: string, localUri: string) { await this.tick(); return localUri; }
  async removePhoto() { /* nothing stored remotely */ }
  async resolvePhotoUrl(path: string) { return /^(file|blob|data|https?):/.test(path) ? path : null; }
}
