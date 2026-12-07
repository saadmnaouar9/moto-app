import type { Repository } from '@/data/repository';
import type { Motorcycle, MotorcycleInput } from '@/domain/types';

export interface SaveArgs {
  /** Present when editing. */
  existing?: Motorcycle;
  input: MotorcycleInput;
  /** A processed local image picked in this session. */
  newPhotoUri?: string | null;
  removePhoto?: boolean;
}
export interface SaveResult { motorcycle: Motorcycle; photoFailed: boolean }

/**
 * Create/update a motorcycle and reconcile its photo. The record is saved FIRST: a failed upload must never lose the
 * user's data, it only reports `photoFailed`. Replaced/removed photos are deleted best-effort (never blocks saving).
 */
export async function saveMotorcycle(repo: Repository, { existing, input, newPhotoUri, removePhoto }: SaveArgs): Promise<SaveResult> {
  const oldPath = existing?.photoPath ?? null;
  const base: MotorcycleInput = { ...input, photoPath: removePhoto && !newPhotoUri ? null : oldPath };
  let saved = existing ? await repo.updateMotorcycle(existing.id, base) : await repo.createMotorcycle(base);
  let photoFailed = false;

  if (newPhotoUri) {
    try {
      const path = await repo.uploadPhoto(saved.id, newPhotoUri);
      saved = await repo.updateMotorcycle(saved.id, { photoPath: path });
      if (oldPath && oldPath !== path) void repo.removePhoto(oldPath).catch(() => undefined);
    } catch {
      photoFailed = true;
    }
  } else if (removePhoto && oldPath) {
    void repo.removePhoto(oldPath).catch(() => undefined);
  }
  return { motorcycle: saved, photoFailed };
}

/** Deletes the row (cascading its records), then cleans up the stored photo best-effort. */
export async function deleteMotorcycle(repo: Repository, m: Motorcycle): Promise<void> {
  await repo.deleteMotorcycle(m.id);
  if (m.photoPath) void repo.removePhoto(m.photoPath).catch(() => undefined);
}
