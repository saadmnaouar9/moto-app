import { buildDemoData } from '@/data/demo/seed';
import { RepoError, validateMaintenanceInput, validateMotorcycleInput, validateScheduleInput, type Repository } from '@/data/repository';
import type { DemoData, Expense, MaintenanceInput, MaintenanceRecord, MaintenanceSchedule, Motorcycle, MotorcycleInput, ScheduleInput } from '@/domain/types';

const sleep = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve());
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** In-memory backend for development / demo mode. Lives only in RAM and is rebuilt on every demo sign-in. */
export class DemoRepository implements Repository {
  readonly mode = 'demo' as const;
  private db: DemoData;
  private seq = 100;
  /** Test hook: make the next call(s) fail like a flaky network. */
  failNext = 0;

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

  async uploadReceipt(localUri: string) { await this.tick(); return localUri; }
  async removeReceipt() { /* nothing stored remotely */ }
  async resolveReceiptUrl(path: string) { return /^(file|blob|data|https?):/.test(path) ? path : null; }

  /** Demo keeps the processed local file URI as the "path"; nothing leaves the device. */
  async uploadPhoto(_id: string, localUri: string) { await this.tick(); return localUri; }
  async removePhoto() { /* nothing stored remotely */ }
  async resolvePhotoUrl(path: string) { return /^(file|blob|data|https?):/.test(path) ? path : null; }
}
