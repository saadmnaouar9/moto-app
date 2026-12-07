import type { Repository } from '@/data/repository';
import { checkFuelExpenseSync, type FuelExpenseDrift } from '@/domain/fuelAnalysis';
import type { FuelInput, FuelRecord } from '@/domain/types';

export interface SaveFuelArgs {
  /** Present when editing. */
  existing?: FuelRecord;
  input: FuelInput;
  /** A processed local image picked in this session. */
  newReceiptUri?: string | null;
  removeReceipt?: boolean;
}
export interface SaveFuelResult { record: FuelRecord; receiptFailed: boolean }

/**
 * Save a fill. The record and its mirrored expense are written atomically by the backend (DB trigger / demo
 * equivalent), so a failure here leaves neither; the caller can simply retry. The receipt is uploaded AFTER the
 * record: a failed upload never loses the fill, it only reports `receiptFailed`.
 */
export async function saveFuel(repo: Repository, { existing, input, newReceiptUri, removeReceipt }: SaveFuelArgs): Promise<SaveFuelResult> {
  const oldPath = existing?.receiptPath ?? null;
  const base: FuelInput = { ...input, receiptPath: removeReceipt && !newReceiptUri ? null : oldPath };
  let saved = existing ? await repo.updateFuel(existing.id, base) : await repo.createFuel(base);

  let receiptFailed = false;
  if (newReceiptUri) {
    try {
      const path = await repo.uploadReceipt(newReceiptUri);
      saved = await repo.updateFuel(saved.id, { receiptPath: path });
      if (oldPath && oldPath !== path) void repo.removeReceipt(oldPath).catch(() => undefined);
    } catch {
      receiptFailed = true;
    }
  } else if (removeReceipt && oldPath) {
    void repo.removeReceipt(oldPath).catch(() => undefined);
  }
  return { record: saved, receiptFailed };
}

/** Deletes the record (its mirrored expense goes with it), then its receipt best-effort. */
export async function deleteFuel(repo: Repository, r: FuelRecord): Promise<void> {
  await repo.deleteFuel(r.id);
  if (r.receiptPath) void repo.removeReceipt(r.receiptPath).catch(() => undefined);
}

/** Compares the motorcycle's fuel records with its mirrored expenses (read-only). */
export async function checkFuelResync(repo: Repository, motorcycleId: string): Promise<FuelExpenseDrift> {
  const [fuel, expenses] = await Promise.all([repo.listFuel(motorcycleId), repo.listExpenses()]);
  return checkFuelExpenseSync(fuel, expenses.filter((e) => e.motorcycleId === motorcycleId));
}

/**
 * Recovery after a partial failure: re-saves every record whose mirrored expense is missing or out of date (the
 * backend rebuilds the expense from the record, never adds a second one). Safe to repeat. Orphans and duplicates cannot
 * be created through the app; if they ever exist they are reported in `remaining`, not guessed at.
 */
export async function resyncFuelExpenses(repo: Repository, motorcycleId: string): Promise<{ repaired: number; remaining: FuelExpenseDrift }> {
  const drift = await checkFuelResync(repo, motorcycleId);
  const targets = [...drift.missing, ...drift.mismatched.map((m) => m.record)];
  for (const r of targets) await repo.updateFuel(r.id, { totalPrice: r.totalPrice, filledOn: r.filledOn, station: r.station });
  return { repaired: targets.length, remaining: await checkFuelResync(repo, motorcycleId) };
}
