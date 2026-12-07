import type { Repository } from '@/data/repository';
import { scheduleFromRecord } from '@/domain/maintenance';
import type { MaintenanceInput, MaintenanceRecord, MaintenanceSchedule, ScheduleInput } from '@/domain/types';

/**
 * A reminder derives its state from its latest linked record. When the LAST linked record goes away (deleted, or
 * re-pointed at another reminder) the reminder would silently fall back to stale stored values. Instead it is
 * frozen at the state it had, so it becomes a normal independent reminder: it keeps its due values, is still
 * editable, and nothing the user created is lost. No-op while another record is still linked.
 */
async function keepReminderIndependent(repo: Repository, record: MaintenanceRecord, scheduleId: string | null | undefined): Promise<void> {
  if (!scheduleId) return;
  const all = await repo.listMaintenance(record.motorcycleId);
  if (all.some((x) => x.scheduleId === scheduleId && x.id !== record.id)) return;
  await repo.updateSchedule(scheduleId, {
    lastDoneMileage: record.mileage, lastDoneOn: record.performedOn, nextDueMileage: record.nextDueMileage, nextDueOn: record.nextDueOn,
  });
}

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

  // Re-pointing the record away from its reminder (to another one, or to none) must not strand that reminder.
  if (existing?.scheduleId && existing.scheduleId !== base.scheduleId) await keepReminderIndependent(repo, existing, existing.scheduleId);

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

/**
 * Deletes the record (its mirrored expense goes with it), then its receipt best-effort.
 * A linked reminder is KEPT as an independent reminder (see keepReminderIndependent), never deleted or left stale.
 */
export async function deleteMaintenance(repo: Repository, r: MaintenanceRecord): Promise<void> {
  await keepReminderIndependent(repo, r, r.scheduleId);
  await repo.deleteMaintenance(r.id);
  if (r.receiptPath) void repo.removeReceipt(r.receiptPath).catch(() => undefined);
}

export async function saveSchedule(repo: Repository, existing: MaintenanceSchedule | undefined, input: ScheduleInput): Promise<MaintenanceSchedule> {
  return existing ? repo.updateSchedule(existing.id, input) : repo.createSchedule(input);
}
