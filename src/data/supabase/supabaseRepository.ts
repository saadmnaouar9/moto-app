import { RepoError, checkDocumentBytes, type DocumentFileInput, type Repository } from '@/data/repository';
import { supabase } from '@/lib/supabase';
import { mimeToExt } from '@/domain/documents';
import type { DocumentInput, ExpenseInput, FuelInput, MaintenanceInput, MotorcycleInput, ScheduleInput, TripInput } from '@/domain/types';
import { mapDbError, documentToRow, expenseToRow, rowToDocument, rowToDocumentCategory, fuelToRow, maintenanceToRow, motorcycleToRow, scheduleToRow, tripToRow, rowToExpense, rowToFuel, rowToMaintenance, rowToMotorcycle, rowToSchedule, rowToTrip } from './mappers';

const PHOTO_BUCKET = 'motorcycle-photos';
const RECEIPT_BUCKET = 'receipts';
const DOCUMENT_BUCKET = 'documents';
const SIGNED_URL_TTL = 60 * 60;
const LIMIT = 1000;

/**
 * Real backend. Every query relies on Row Level Security (user_id = auth.uid()); the explicit user_id on inserts
 * satisfies the WITH CHECK policy and the composite (motorcycle_id, user_id) foreign keys. Not exercised against a
 * live project yet — see docs/PROGRESS.md.
 */
export class SupabaseRepository implements Repository {
  readonly mode = 'supabase' as const;
  constructor(private userId: string) {}

  private get db() {
    if (!supabase) throw new RepoError('unauthorized', 'Supabase is not configured');
    return supabase;
  }

  private async run<T>(fn: () => PromiseLike<{ data: T | null; error: unknown }>): Promise<T> {
    try {
      const { data, error } = await fn();
      if (error) throw error;
      return data as T;
    } catch (e) {
      throw mapDbError(e);
    }
  }

  /** A single-row result must exist; a null here means RLS hid it or it was deleted. */
  private one(row: unknown): Record<string, unknown> {
    if (!row) throw new RepoError('not_found');
    return row as Record<string, unknown>;
  }

  async listMotorcycles() {
    const rows = await this.run(() => this.db.from('motorcycles').select('*').order('created_at', { ascending: true }));
    return (rows ?? []).map(rowToMotorcycle);
  }
  async createMotorcycle(input: MotorcycleInput) {
    const row = await this.run(() => this.db.from('motorcycles').insert({ ...motorcycleToRow(input), user_id: this.userId }).select().single());
    return rowToMotorcycle(this.one(row));
  }
  async updateMotorcycle(id: string, patch: Partial<MotorcycleInput>) {
    const row = await this.run(() => this.db.from('motorcycles').update(motorcycleToRow(patch)).eq('id', id).select().single());
    return rowToMotorcycle(this.one(row));
  }
  async deleteMotorcycle(id: string) {
    // select() so a row hidden by RLS (or already gone) is reported instead of silently "succeeding".
    const rows = await this.run(() => this.db.from('motorcycles').delete().eq('id', id).select('id'));
    if (!rows || (rows as unknown[]).length === 0) throw new RepoError('not_found');
  }

  async listFuel(id: string) {
    const rows = await this.run(() => this.db.from('fuel_records').select('*').eq('motorcycle_id', id).order('odometer', { ascending: false }).limit(LIMIT));
    return (rows ?? []).map(rowToFuel);
  }
  async createFuel(input: FuelInput) {
    const row = await this.run(() => this.db.from('fuel_records').insert({ ...fuelToRow(input), user_id: this.userId }).select().single());
    return rowToFuel(this.one(row));
  }
  async updateFuel(id: string, patch: Partial<FuelInput>) {
    const row = await this.run(() => this.db.from('fuel_records').update(fuelToRow(patch)).eq('id', id).select().single());
    return rowToFuel(this.one(row));
  }
  async deleteFuel(id: string) {
    const rows = await this.run(() => this.db.from('fuel_records').delete().eq('id', id).select('id'));
    if (!rows || (rows as unknown[]).length === 0) throw new RepoError('not_found');
  }
  async listMaintenance(id: string) {
    const rows = await this.run(() => this.db.from('maintenance_records').select('*').eq('motorcycle_id', id).order('performed_on', { ascending: false }).limit(LIMIT));
    return (rows ?? []).map(rowToMaintenance);
  }
  async listSchedules(id: string) {
    const rows = await this.run(() => this.db.from('maintenance_schedules').select('*').eq('motorcycle_id', id));
    return (rows ?? []).map(rowToSchedule);
  }
  async listTrips(id: string) {
    const rows = await this.run(() => this.db.from('trips').select('*').eq('motorcycle_id', id).order('started_on', { ascending: false }).limit(LIMIT));
    return (rows ?? []).map(rowToTrip);
  }
  async createTrip(input: TripInput) {
    const row = await this.run(() => this.db.from('trips').insert({ ...tripToRow(input), user_id: this.userId }).select().single());
    return rowToTrip(this.one(row));
  }
  async updateTrip(id: string, patch: Partial<TripInput>) {
    const row = await this.run(() => this.db.from('trips').update(tripToRow(patch)).eq('id', id).select().single());
    return rowToTrip(this.one(row));
  }
  async deleteTrip(id: string) {
    const rows = await this.run(() => this.db.from('trips').delete().eq('id', id).select('id'));
    if (!rows || (rows as unknown[]).length === 0) throw new RepoError('not_found');
  }
  async createMaintenance(input: MaintenanceInput) {
    const row = await this.run(() => this.db.from('maintenance_records').insert({ ...maintenanceToRow(input), user_id: this.userId }).select().single());
    return rowToMaintenance(this.one(row));
  }
  async updateMaintenance(id: string, patch: Partial<MaintenanceInput>) {
    const row = await this.run(() => this.db.from('maintenance_records').update(maintenanceToRow(patch)).eq('id', id).select().single());
    return rowToMaintenance(this.one(row));
  }
  async deleteMaintenance(id: string) {
    const rows = await this.run(() => this.db.from('maintenance_records').delete().eq('id', id).select('id'));
    if (!rows || (rows as unknown[]).length === 0) throw new RepoError('not_found');
  }
  async createSchedule(input: ScheduleInput) {
    const row = await this.run(() => this.db.from('maintenance_schedules').insert({ ...scheduleToRow(input), user_id: this.userId }).select().single());
    return rowToSchedule(this.one(row));
  }
  async updateSchedule(id: string, patch: Partial<ScheduleInput>) {
    const row = await this.run(() => this.db.from('maintenance_schedules').update(scheduleToRow(patch)).eq('id', id).select().single());
    return rowToSchedule(this.one(row));
  }
  async deleteSchedule(id: string) {
    const rows = await this.run(() => this.db.from('maintenance_schedules').delete().eq('id', id).select('id'));
    if (!rows || (rows as unknown[]).length === 0) throw new RepoError('not_found');
  }

  async uploadReceipt(localUri: string) {
    try {
      const buf = await (await fetch(localUri)).arrayBuffer();
      const path = `${this.userId}/receipt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`; // first folder = user id (storage RLS + CHECK)
      const { error } = await this.db.storage.from(RECEIPT_BUCKET).upload(path, buf, { contentType: 'image/jpeg', upsert: false });
      if (error) throw error;
      return path;
    } catch (e) {
      throw mapDbError(e);
    }
  }
  async removeReceipt(path: string) {
    if (!path.startsWith(`${this.userId}/`)) return;
    await this.db.storage.from(RECEIPT_BUCKET).remove([path]);
  }
  async resolveReceiptUrl(path: string) {
    const { data, error } = await this.db.storage.from(RECEIPT_BUCKET).createSignedUrl(path, SIGNED_URL_TTL);
    return error ? null : data.signedUrl;
  }

  async listExpenses() {
    const rows = await this.run(() => this.db.from('expenses').select('*').order('spent_on', { ascending: false }).limit(LIMIT));
    return (rows ?? []).map(rowToExpense);
  }

  async createExpense(input: ExpenseInput) {
    const row = await this.run(() => this.db.from('expenses').insert({ ...expenseToRow(input), user_id: this.userId }).select().single());
    return rowToExpense(this.one(row));
  }
  async updateExpense(id: string, patch: Partial<ExpenseInput>) {
    const row = await this.run(() => this.db.from('expenses').update(expenseToRow(patch)).eq('id', id).select().single());
    return rowToExpense(this.one(row));
  }
  async deleteExpense(id: string) {
    const rows = await this.run(() => this.db.from('expenses').delete().eq('id', id).select('id'));
    if (!rows || (rows as unknown[]).length === 0) throw new RepoError('not_found');
  }

  async listDocumentCategories() {
    const rows = await this.run(() => this.db.from('document_categories').select('*').order('sort_order', { ascending: true }));
    return (rows ?? []).map(rowToDocumentCategory);
  }
  async listDocuments() {
    const rows = await this.run(() => this.db.from('documents').select('*').order('created_at', { ascending: false }).limit(LIMIT));
    return (rows ?? []).map(rowToDocument);
  }
  async createDocument(input: DocumentInput) {
    const row = await this.run(() => this.db.from('documents').insert({ ...documentToRow(input), user_id: this.userId }).select().single());
    return rowToDocument(this.one(row));
  }
  async updateDocument(id: string, patch: Partial<DocumentInput>) {
    const row = await this.run(() => this.db.from('documents').update(documentToRow(patch)).eq('id', id).select().single());
    return rowToDocument(this.one(row));
  }
  async deleteDocument(id: string) {
    const rows = await this.run(() => this.db.from('documents').delete().eq('id', id).select('id'));
    if (!rows || (rows as unknown[]).length === 0) throw new RepoError('not_found');
  }
  async uploadDocumentFile(file: DocumentFileInput) {
    const mime = checkDocumentBytes(file); // size + real content type, before anything leaves the device
    const path = `${this.userId}/doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${mimeToExt(mime)}`; // first folder = user id (storage RLS + CHECK)
    try {
      const { error } = await this.db.storage.from(DOCUMENT_BUCKET).upload(path, file.bytes, { contentType: mime, upsert: false });
      if (error) throw error;
      return path;
    } catch (e) {
      const m = mapDbError(e);
      throw m.code === 'unknown' ? new RepoError('upload_failed') : m;
    }
  }
  async removeDocumentFile(path: string) {
    if (!path.startsWith(`${this.userId}/`)) return; // never touch anything outside our own folder
    await this.db.storage.from(DOCUMENT_BUCKET).remove([path]);
  }
  async resolveDocumentUrl(path: string) {
    const { data, error } = await this.db.storage.from(DOCUMENT_BUCKET).createSignedUrl(path, SIGNED_URL_TTL);
    return error ? null : data.signedUrl;
  }
  async listDocumentFiles() {
    const { data, error } = await this.db.storage.from(DOCUMENT_BUCKET).list(this.userId, { limit: 1000 });
    if (error) throw mapDbError(error);
    return (data ?? []).map((o) => `${this.userId}/${o.name}`);
  }

  async uploadPhoto(motorcycleId: string, localUri: string) {
    try {
      const buf = await (await fetch(localUri)).arrayBuffer();
      const path = `${this.userId}/${motorcycleId}-${Date.now()}.jpg`; // first folder = user id (storage RLS)
      const { error } = await this.db.storage.from(PHOTO_BUCKET).upload(path, buf, { contentType: 'image/jpeg', upsert: false });
      if (error) throw error;
      return path;
    } catch (e) {
      throw mapDbError(e);
    }
  }
  async removePhoto(path: string) {
    if (!path.startsWith(`${this.userId}/`)) return; // never touch anything outside our own folder
    await this.db.storage.from(PHOTO_BUCKET).remove([path]);
  }
  async resolvePhotoUrl(path: string) {
    const { data, error } = await this.db.storage.from(PHOTO_BUCKET).createSignedUrl(path, SIGNED_URL_TTL);
    return error ? null : data.signedUrl;
  }
}
