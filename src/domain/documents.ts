import { daysBetween } from './dates';
import type { DocumentCategory, MotoDocument } from './types';

export const DOCUMENT_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const;
export type DocumentMime = (typeof DOCUMENT_MIME_TYPES)[number];
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
export const DOCUMENT_LIMITS = { maxTitle: 100, maxNotes: 1000, minWarnDays: 0, maxWarnDays: 365 } as const;
/** Choices offered for the warning period (the stored value may be any whole number of days 0–365). */
export const WARNING_PRESETS = [7, 14, 30, 60, 90] as const;
export const DEFAULT_WARNING_DAYS = 30;

/* ------------------------------------------------------------------ file validation */

/** What the bytes actually are (never trust the file name or the reported type alone). */
export function sniffMime(bytes: Uint8Array): DocumentMime | null {
  const b = bytes;
  if (b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d) return 'application/pdf'; // %PDF-
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png';
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return null;
}

export type FileProblem = 'empty' | 'type' | 'size' | 'mismatch';
export const mimeToExt = (m: DocumentMime) => ({ 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' })[m];

/**
 * Validates a picked file. `reportedMime` comes from the picker (may be wrong or missing), `head` is the first bytes.
 * The real type is decided by the bytes; a reported type that disagrees is rejected rather than trusted.
 */
export function validateDocumentFile(f: { reportedMime?: string | null; sizeBytes: number; head: Uint8Array }): { ok: true; mime: DocumentMime } | { ok: false; problem: FileProblem } {
  if (!(f.sizeBytes > 0)) return { ok: false, problem: 'empty' };
  if (f.sizeBytes > DOCUMENT_MAX_BYTES) return { ok: false, problem: 'size' };
  const real = sniffMime(f.head);
  if (!real) return { ok: false, problem: 'type' };
  const reported = (f.reportedMime ?? '').toLowerCase().replace('image/jpg', 'image/jpeg');
  if (reported && reported !== 'application/octet-stream' && reported !== real) return { ok: false, problem: 'mismatch' };
  return { ok: true, mime: real };
}

/* ------------------------------------------------------------------ expiry status */

export type DocumentStatus = 'valid' | 'expiringSoon' | 'expired' | 'noExpiry';
export interface DocumentState { status: DocumentStatus; /** Days until expiry (negative when expired); null without an expiry date. */ daysLeft: number | null }

/**
 * Boundaries (whole calendar days, today included):
 *   no expiry date          → noExpiry
 *   expires before today    → expired            (yesterday = expired)
 *   0 ≤ daysLeft ≤ warnDays → expiringSoon       (today = expiring soon, "expires today")
 *   daysLeft > warnDays     → valid
 * `warnDays` is the document's own reminder period: nothing legal is assumed about how long a document lasts.
 */
export function documentState(d: Pick<MotoDocument, 'expiresOn' | 'reminderDaysBefore'>, todayIso: string): DocumentState {
  if (!d.expiresOn) return { status: 'noExpiry', daysLeft: null };
  const daysLeft = daysBetween(todayIso, d.expiresOn);
  if (daysLeft < 0) return { status: 'expired', daysLeft };
  return { status: daysLeft <= d.reminderDaysBefore ? 'expiringSoon' : 'valid', daysLeft };
}

const URGENCY: Record<DocumentStatus, number> = { expired: 0, expiringSoon: 1, valid: 2, noExpiry: 3 };

/** Most urgent first: expired, then soonest-expiring, then the rest by title. */
export function sortDocuments<T extends Pick<MotoDocument, 'expiresOn' | 'reminderDaysBefore' | 'title'>>(docs: readonly T[], todayIso: string): T[] {
  return [...docs].sort((a, b) => {
    const sa = documentState(a, todayIso), sb = documentState(b, todayIso);
    return URGENCY[sa.status] - URGENCY[sb.status] || (sa.daysLeft ?? 1e9) - (sb.daysLeft ?? 1e9) || a.title.localeCompare(b.title);
  });
}

export interface DocumentSummary { total: number; expired: MotoDocument[]; expiringSoon: MotoDocument[]; valid: number; noExpiry: number }

export function summarizeDocuments(docs: readonly MotoDocument[], todayIso: string): DocumentSummary {
  const sorted = sortDocuments(docs, todayIso);
  const by = (s: DocumentStatus) => sorted.filter((d) => documentState(d, todayIso).status === s);
  return { total: docs.length, expired: by('expired'), expiringSoon: by('expiringSoon'), valid: by('valid').length, noExpiry: by('noExpiry').length };
}

/* ------------------------------------------------------------------ filters, categories, issues */

export interface DocumentFilters { query: string; categoryId: string | 'all'; status: DocumentStatus | 'all' }
export const NO_DOCUMENT_FILTERS: DocumentFilters = { query: '', categoryId: 'all', status: 'all' };
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function filterDocuments(docs: readonly MotoDocument[], f: DocumentFilters, todayIso: string, categoryLabel: (id: string) => string = (id) => id): MotoDocument[] {
  const q = norm(f.query.trim());
  return docs.filter((d) => {
    if (f.categoryId !== 'all' && d.categoryId !== f.categoryId) return false;
    if (f.status !== 'all' && documentState(d, todayIso).status !== f.status) return false;
    return !q || norm([d.title, d.notes ?? '', categoryLabel(d.categoryId)].join(' ')).includes(q);
  });
}

export const categoryLabel = (c: DocumentCategory | undefined, lang: 'fr' | 'en' | 'ar') => (c ? (lang === 'ar' ? c.labelAr : lang === 'en' ? c.labelEn : c.labelFr) : '');

export type DocumentIssue = 'title' | 'dates' | 'warn' | 'notes' | 'file';
/** Same rules as the database CHECKs (migration 0001/0009). */
export function findDocumentIssue(d: Pick<MotoDocument, 'title' | 'issuedOn' | 'expiresOn' | 'reminderDaysBefore' | 'notes' | 'mimeType' | 'sizeBytes'>): DocumentIssue | null {
  if (d.title.trim().length < 1 || d.title.length > DOCUMENT_LIMITS.maxTitle) return 'title';
  if (d.issuedOn && d.expiresOn && d.expiresOn < d.issuedOn) return 'dates';
  if (!Number.isInteger(d.reminderDaysBefore) || d.reminderDaysBefore < DOCUMENT_LIMITS.minWarnDays || d.reminderDaysBefore > DOCUMENT_LIMITS.maxWarnDays) return 'warn';
  if (d.notes != null && d.notes.length > DOCUMENT_LIMITS.maxNotes) return 'notes';
  if (!(DOCUMENT_MIME_TYPES as readonly string[]).includes(d.mimeType) || !(d.sizeBytes >= 1 && d.sizeBytes <= DOCUMENT_MAX_BYTES)) return 'file';
  return null;
}

/* ------------------------------------------------------------------ orphan files */

/** Files are named `doc-<epochMs>-<rand>.<ext>`; only files old enough that no upload can still be in flight are sweep candidates. */
export const ORPHAN_GRACE_MS = 15 * 60 * 1000;
export function findOrphanFiles(files: readonly string[], referenced: readonly string[], nowMs: number): string[] {
  const used = new Set(referenced);
  return files.filter((p) => {
    if (used.has(p)) return false;
    const ts = /\/doc-(\d{10,})-/.exec(p)?.[1];
    return ts !== undefined && nowMs - Number(ts) > ORPHAN_GRACE_MS;
  });
}
