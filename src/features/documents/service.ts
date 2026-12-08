import { checkDocumentBytes, RepoError, type DocumentFileInput, type Repository } from '@/data/repository';
import { findOrphanFiles } from '@/domain/documents';
import type { DocumentInput, MotoDocument } from '@/domain/types';

/** Everything about a document except the stored file, which is handled here. */
export type DocumentDetails = Omit<DocumentInput, 'filePath' | 'mimeType' | 'sizeBytes'>;

export interface SaveDocumentArgs {
  existing?: MotoDocument;
  details: DocumentDetails;
  /** A newly picked file. Required when creating; optional when editing (replaces the stored file). */
  newFile?: DocumentFileInput | null;
}

/**
 * Save a document safely:
 *  1. the file is validated and uploaded FIRST (nothing is created if that fails),
 *  2. then the row is written; if that fails the freshly uploaded file is removed again (compensation),
 *  3. when a file is replaced the old one is removed only AFTER the row points at the new one.
 * Whatever a failed cleanup leaves behind is an unreferenced object that `sweepOrphanFiles` removes later; a row can never
 * point at a file that was not stored.
 */
export async function saveDocument(repo: Repository, { existing, details, newFile }: SaveDocumentArgs): Promise<MotoDocument> {
  if (!existing && !newFile) throw new RepoError('invalid_data', 'file');
  let uploaded: string | null = null;
  let file: { mimeType: MotoDocument['mimeType']; sizeBytes: number } | null = null;
  if (newFile) {
    file = { mimeType: checkDocumentBytes(newFile), sizeBytes: newFile.bytes.length };
    uploaded = await repo.uploadDocumentFile(newFile);
  }
  let saved: MotoDocument;
  try {
    saved = existing
      ? await repo.updateDocument(existing.id, { ...details, ...(uploaded && file ? { filePath: uploaded, ...file } : {}) })
      : await repo.createDocument({ ...details, filePath: uploaded as string, ...(file as NonNullable<typeof file>) });
  } catch (e) {
    if (uploaded) await repo.removeDocumentFile(uploaded).catch(() => undefined);
    throw e;
  }
  if (existing && uploaded && existing.filePath !== uploaded) void repo.removeDocumentFile(existing.filePath).catch(() => undefined);
  return saved;
}

/** Deletes the row first (the source of truth), then its file best-effort: a failure there leaves an orphan, never a dangling row. */
export async function deleteDocument(repo: Repository, d: MotoDocument): Promise<void> {
  await repo.deleteDocument(d.id);
  void repo.removeDocumentFile(d.filePath).catch(() => undefined);
}

/** Removes stored files that no document references (e.g. an interrupted upload or a failed cleanup). Returns how many were removed. */
export async function sweepOrphanFiles(repo: Repository, nowMs: number): Promise<number> {
  const [files, docs] = await Promise.all([repo.listDocumentFiles(), repo.listDocuments()]);
  const orphans = findOrphanFiles(files, docs.map((d) => d.filePath), nowMs);
  let removed = 0;
  for (const p of orphans) {
    try {
      await repo.removeDocumentFile(p);
      removed++;
    } catch { /* retried at the next sweep */ }
  }
  return removed;
}
