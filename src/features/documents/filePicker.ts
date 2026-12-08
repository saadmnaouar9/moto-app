import * as DocumentPicker from 'expo-document-picker';
import type { DocumentFileInput } from '@/data/repository';
import { DOCUMENT_MAX_BYTES, DOCUMENT_MIME_TYPES, validateDocumentFile, type FileProblem } from '@/domain/documents';

export interface PickedDocument extends DocumentFileInput { name: string; uri: string }
export type PickDocumentResult =
  | { status: 'ok'; file: PickedDocument }
  | { status: 'cancelled' }
  | { status: 'invalid'; problem: FileProblem }
  | { status: 'error' };

/** Validates bytes the same way the repository will (size, real type by magic bytes, reported type). Pure. */
export function checkPickedFile(bytes: Uint8Array, reportedMime: string | null): { ok: true } | { ok: false; problem: FileProblem } {
  const r = validateDocumentFile({ reportedMime, sizeBytes: bytes.length, head: bytes.subarray(0, 16) });
  return r.ok ? { ok: true } : r;
}

/** Lets the user choose an image or PDF, rejects anything else or too large BEFORE reading it fully, and returns its bytes. */
export async function pickDocumentFile(): Promise<PickDocumentResult> {
  try {
    const res = await DocumentPicker.getDocumentAsync({ type: [...DOCUMENT_MIME_TYPES], copyToCacheDirectory: true, multiple: false });
    if (res.canceled || !res.assets?.[0]) return { status: 'cancelled' };
    const asset = res.assets[0];
    if (asset.size != null && asset.size > DOCUMENT_MAX_BYTES) return { status: 'invalid', problem: 'size' };
    const bytes = new Uint8Array(await (await fetch(asset.uri)).arrayBuffer());
    const reported = asset.mimeType ?? null;
    const check = checkPickedFile(bytes, reported);
    if (!check.ok) return { status: 'invalid', problem: check.problem };
    return { status: 'ok', file: { bytes, mimeType: reported, name: asset.name, uri: asset.uri } };
  } catch {
    return { status: 'error' };
  }
}
