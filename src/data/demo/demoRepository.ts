import { buildDemoData } from '@/data/demo/seed';
import { RepoError, validateMotorcycleInput, type Repository } from '@/data/repository';
import type { DemoData, Motorcycle, MotorcycleInput } from '@/domain/types';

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

  /** Demo keeps the processed local file URI as the "path"; nothing leaves the device. */
  async uploadPhoto(_id: string, localUri: string) { await this.tick(); return localUri; }
  async removePhoto() { /* nothing stored remotely */ }
  async resolvePhotoUrl(path: string) { return /^(file|blob|data|https?):/.test(path) ? path : null; }
}
