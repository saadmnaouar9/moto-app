import type { Repository } from '@/data/repository';
import { scheduleFromRecord } from '@/domain/maintenance';
import type { MaintenanceInput, MaintenanceRecord, MaintenanceSchedule, ScheduleInput } from '@/domain/types';

export interface SaveMaintenanceArgs {
  /** Present when editing. */
  existing?: MaintenanceRecord;
  input: MaintenanceInput;
  /** A processed local image picked in this session. */
  newReceiptUri?: string | null;
  removeReceipt?: boolean;
}
export interface SaveMaintenanceResult { record: MaintenanceRecord; receiptFailed: boolean; createdSchedule: MaintenanceSchedule | null }

/**
 * Save a service record and keep everything derived from it coherent:
 *  - when the user entered "next maintenance" values but chose no reminder, a reminder is created from THEIR values
 *    (intervals = the gaps they typed) and linked; nothing is invented;
 *  - the mirrored expense and the odometer are handled by the backend (DB triggers / demo equivalents);
 *  - the record is saved BEFORE the receipt: a failed upload never loses data, it only reports `receiptFailed`.
 */
export async function saveMaintenance(repo: Repository, { existing, input, newReceiptUri, removeReceipt }: SaveMaintenanceArgs): Promise<SaveMaintenanceResult> {
  const oldPath = existing?.receiptPath ?? null;
  const base: MaintenanceInput = { ...input, receiptPath: removeReceipt && !newReceiptUri ? null : oldPath };

  let createdSchedule: MaintenanceSchedule | null = null;
  if (!base.scheduleId) {
    const implied = scheduleFromRecord(base);
    if (implied) {
      createdSchedule = await repo.createSchedule(implied);
      base.scheduleId = createdSchedule.id;
    }
  }

  let saved: MaintenanceRecord;
  try {
    saved = existing ? await repo.updateMaintenance(existing.id, base) : await repo.createMaintenance(base);
  } catch (e) {
    if (createdSchedule) void repo.deleteSchedule(createdSchedule.id).catch(() => undefined); // don't leave an orphan reminder behind
    throw e;
  }

  let receiptFailed = false;
  if (newReceiptUri) {
    try {
      const path = await repo.uploadReceipt(newReceiptUri);
      saved = await repo.updateMaintenance(saved.id, { receiptPath: path });
      if (oldPath && oldPath !== path) void repo.removeReceipt(oldPath).catch(() => undefined);
    } catch {
      receiptFailed = true;
    }
  } else if (removeReceipt && oldPath) {
    void repo.removeReceipt(oldPath).catch(() => undefined);
  }
  return { record: saved, receiptFailed, createdSchedule };
}

/** Deletes the record (its mirrored expense goes with it), then its receipt best-effort. A linked reminder is kept. */
export async function deleteMaintenance(repo: Repository, r: MaintenanceRecord): Promise<void> {
  await repo.deleteMaintenance(r.id);
  if (r.receiptPath) void repo.removeReceipt(r.receiptPath).catch(() => undefined);
}

export async function saveSchedule(repo: Repository, existing: MaintenanceSchedule | undefined, input: ScheduleInput): Promise<MaintenanceSchedule> {
  return existing ? repo.updateSchedule(existing.id, input) : repo.createSchedule(input);
}
