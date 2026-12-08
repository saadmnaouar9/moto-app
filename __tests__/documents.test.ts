import { DemoRepository } from '@/data/demo/demoRepository';
import { RepoError } from '@/data/repository';
import {
  DOCUMENT_MAX_BYTES, documentState, filterDocuments, findDocumentIssue, findOrphanFiles, NO_DOCUMENT_FILTERS, ORPHAN_GRACE_MS, sniffMime, sortDocuments, summarizeDocuments, validateDocumentFile,
} from '@/domain/documents';
import type { MotoDocument } from '@/domain/types';
import { checkPickedFile } from '@/features/documents/filePicker';
import { deleteDocument, saveDocument, sweepOrphanFiles, type DocumentDetails } from '@/features/documents/service';
import { useSettings } from '@/store/settings';

const TODAY = '2026-12-08';
const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(40).fill(0)]);
const PDF = bytes(0x25, 0x50, 0x44, 0x46, 0x2d);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const JPG = bytes(0xff, 0xd8, 0xff, 0xe0);
const WEBP = (() => { const a = new Uint8Array(40); a.set([0x52, 0x49, 0x46, 0x46], 0); a.set([0x57, 0x45, 0x42, 0x50], 8); return a; })();

describe('file validation (type by content, size, mismatch)', () => {
  it('recognises PDF / PNG / JPEG / WebP by their first bytes', () => {
    expect(sniffMime(PDF)).toBe('application/pdf');
    expect(sniffMime(PNG)).toBe('image/png');
    expect(sniffMime(JPG)).toBe('image/jpeg');
    expect(sniffMime(WEBP)).toBe('image/webp');
    expect(sniffMime(bytes(0x50, 0x4b, 0x03, 0x04))).toBeNull(); // zip
    expect(sniffMime(new Uint8Array())).toBeNull();
  });
  const v = (head: Uint8Array, over: Partial<{ reportedMime: string | null; sizeBytes: number }> = {}) => validateDocumentFile({ reportedMime: 'application/pdf', sizeBytes: 1000, head, ...over });
  it('accepts the supported types', () => {
    expect(v(PDF)).toEqual({ ok: true, mime: 'application/pdf' });
    expect(v(PNG, { reportedMime: 'image/png' })).toEqual({ ok: true, mime: 'image/png' });
    expect(v(JPG, { reportedMime: 'image/jpg' })).toEqual({ ok: true, mime: 'image/jpeg' }); // common alias
    expect(v(PDF, { reportedMime: null })).toEqual({ ok: true, mime: 'application/pdf' }); // picker gave no type
    expect(v(PDF, { reportedMime: 'application/octet-stream' })).toEqual({ ok: true, mime: 'application/pdf' });
  });
  it('rejects empty, unsupported, disguised and oversized files', () => {
    expect(v(PDF, { sizeBytes: 0 })).toEqual({ ok: false, problem: 'empty' });
    expect(v(bytes(0x4d, 0x5a), { reportedMime: 'application/pdf' })).toEqual({ ok: false, problem: 'type' }); // an .exe called .pdf
    expect(v(PNG, { reportedMime: 'application/pdf' })).toEqual({ ok: false, problem: 'mismatch' });
    expect(v(PDF, { sizeBytes: DOCUMENT_MAX_BYTES + 1 })).toEqual({ ok: false, problem: 'size' });
    expect(v(PDF, { sizeBytes: DOCUMENT_MAX_BYTES })).toMatchObject({ ok: true }); // the limit itself is allowed
  });
  it('checkPickedFile applies the same rules to the bytes', () => {
    expect(checkPickedFile(PDF, 'application/pdf')).toEqual({ ok: true });
    expect(checkPickedFile(new Uint8Array(), null)).toEqual({ ok: false, problem: 'empty' });
    expect(checkPickedFile(bytes(1, 2, 3), 'image/png')).toEqual({ ok: false, problem: 'type' });
  });
});

describe('expiry status boundaries (user-set warning period, nothing hardcoded)', () => {
  const st = (expiresOn: string | null, days = 30) => documentState({ expiresOn, reminderDaysBefore: days }, TODAY);
  it('no expiry date', () => expect(st(null)).toEqual({ status: 'noExpiry', daysLeft: null }));
  it('yesterday is expired, today is "expiring soon" (0 days left)', () => {
    expect(st('2026-12-07')).toEqual({ status: 'expired', daysLeft: -1 });
    expect(st('2026-12-08')).toEqual({ status: 'expiringSoon', daysLeft: 0 });
  });
  it('exactly at the warning boundary is soon, one day further is valid', () => {
    expect(st('2027-01-07', 30)).toEqual({ status: 'expiringSoon', daysLeft: 30 });
    expect(st('2027-01-08', 30)).toEqual({ status: 'valid', daysLeft: 31 });
  });
  it('the warning period is per document: 0 days means "soon" only on the day itself; 90 widens it', () => {
    expect(st('2026-12-09', 0).status).toBe('valid');
    expect(st('2026-12-08', 0).status).toBe('expiringSoon');
    expect(st('2027-03-01', 90).status).toBe('expiringSoon');
    expect(st('2027-03-01', 7).status).toBe('valid');
  });
  it('works across month and year ends (leap year included)', () => {
    expect(documentState({ expiresOn: '2028-03-01', reminderDaysBefore: 1 }, '2028-02-29')).toEqual({ status: 'expiringSoon', daysLeft: 1 });
    expect(documentState({ expiresOn: '2027-01-01', reminderDaysBefore: 5 }, '2026-12-31')).toEqual({ status: 'expiringSoon', daysLeft: 1 });
  });
});

describe('sorting, summary, filters, issues, orphans', () => {
  const d = (id: string, o: Partial<MotoDocument> = {}): MotoDocument => ({ id, motorcycleId: 'm1', categoryId: 'c1', title: id, filePath: `u/doc-1700000000000-${id}.pdf`, mimeType: 'application/pdf', sizeBytes: 10, issuedOn: null, expiresOn: null, reminderDaysBefore: 30, notes: null, ...o });
  const docs = [d('valid', { expiresOn: '2027-06-01' }), d('none'), d('soon', { expiresOn: '2026-12-20' }), d('old', { expiresOn: '2026-11-01' }), d('older', { expiresOn: '2026-01-01' })];
  it('urgent first: expired (oldest first), expiring soon, valid, then no date', () => expect(sortDocuments(docs, TODAY).map((x) => x.id)).toEqual(['older', 'old', 'soon', 'valid', 'none']));
  it('summary counts every status', () => {
    const s = summarizeDocuments(docs, TODAY);
    expect({ total: s.total, expired: s.expired.map((x) => x.id), soon: s.expiringSoon.map((x) => x.id), valid: s.valid, noExpiry: s.noExpiry }).toEqual({ total: 5, expired: ['older', 'old'], soon: ['soon'], valid: 1, noExpiry: 1 });
  });
  it('filters by status, category and text', () => {
    expect(filterDocuments(docs, { ...NO_DOCUMENT_FILTERS, status: 'expired' }, TODAY).map((x) => x.id)).toEqual(['old', 'older']);
    expect(filterDocuments([d('a', { categoryId: 'x' }), d('b')], { ...NO_DOCUMENT_FILTERS, categoryId: 'x' }, TODAY).map((x) => x.id)).toEqual(['a']);
    expect(filterDocuments([d('Assurance PCX', { notes: 'Wafa' })], { ...NO_DOCUMENT_FILTERS, query: 'wafa' }, TODAY)).toHaveLength(1);
    expect(filterDocuments([d('Carte Grise')], { ...NO_DOCUMENT_FILTERS, query: 'grisé' }, TODAY)).toHaveLength(1); // accent-insensitive
    expect(filterDocuments([d('Carte Grise')], { ...NO_DOCUMENT_FILTERS, query: 'permis' }, TODAY)).toHaveLength(0);
  });
  it('findDocumentIssue mirrors the DB CHECKs', () => {
    expect(findDocumentIssue(d('ok'))).toBeNull();
    expect(findDocumentIssue(d('x', { title: '  ' }))).toBe('title');
    expect(findDocumentIssue(d('x', { issuedOn: '2026-05-02', expiresOn: '2026-05-01' }))).toBe('dates');
    expect(findDocumentIssue(d('x', { issuedOn: '2026-05-01', expiresOn: '2026-05-01' }))).toBeNull();
    expect(findDocumentIssue(d('x', { reminderDaysBefore: 366 }))).toBe('warn');
    expect(findDocumentIssue(d('x', { reminderDaysBefore: -1 }))).toBe('warn');
    expect(findDocumentIssue(d('x', { notes: 'n'.repeat(1001) }))).toBe('notes');
    expect(findDocumentIssue(d('x', { sizeBytes: 0 }))).toBe('file');
    expect(findDocumentIssue(d('x', { mimeType: 'application/zip' as never }))).toBe('file');
  });
  it('orphan detection: unreferenced AND older than the grace period only', () => {
    const now = 1_700_000_000_000 + ORPHAN_GRACE_MS + 1;
    expect(findOrphanFiles(['u/doc-1700000000000-aaa.pdf', 'u/doc-1700000000000-bbb.png'], ['u/doc-1700000000000-bbb.png'], now)).toEqual(['u/doc-1700000000000-aaa.pdf']);
    expect(findOrphanFiles(['u/doc-1700000000000-aaa.pdf'], [], 1_700_000_000_000 + ORPHAN_GRACE_MS)).toEqual([]); // upload may still be in flight
    expect(findOrphanFiles(['u/receipt-1.jpg', 'u/whatever.pdf'], [], now)).toEqual([]); // never touches files it did not name
  });
});

describe('demo repository + service: upload, failure, recovery, ownership', () => {
  const mk = () => new DemoRepository(new Date(TODAY + 'T12:00:00'), 0);
  const details = (o: Partial<DocumentDetails> = {}): DocumentDetails => ({ motorcycleId: 'moto-001', categoryId: 'cat-insurance', title: 'Assurance 2027', issuedOn: '2026-12-01', expiresOn: '2027-12-01', reminderDaysBefore: 45, notes: null, ...o });
  const file = (b = PDF, mimeType: string | null = 'application/pdf') => ({ bytes: b, mimeType });
  const code = async (p: Promise<unknown>) => ((await p.then(() => null, (x) => x)) as RepoError | null)?.code;

  it('seed documents: system categories incl. purchase + maintenance invoice, all statuses present', async () => {
    const r = mk();
    const cats = (await r.listDocumentCategories()).map((c) => c.key);
    for (const k of ['registration', 'insurance', 'technical_inspection', 'purchase', 'maintenance_invoice', 'other']) expect(cats).toContain(k);
    const s = summarizeDocuments(await r.listDocuments(), TODAY);
    expect(s.expired.length).toBeGreaterThan(0);
    expect(s.expiringSoon.length).toBeGreaterThan(0);
    expect(s.valid).toBeGreaterThan(0);
  });
  it('create: uploads first, stores type and size from the real bytes, file is retrievable', async () => {
    const r = mk();
    const doc = await saveDocument(r, { details: details(), newFile: file() });
    expect(doc).toMatchObject({ mimeType: 'application/pdf', sizeBytes: PDF.length, title: 'Assurance 2027' });
    expect(doc.filePath.startsWith('demo-user/doc-')).toBe(true);
    expect(r.hasFile(doc.filePath)).toBe(true);
    expect(await r.resolveDocumentUrl(doc.filePath)).toMatch(/^data:application\/pdf;base64,/);
    expect((await r.listDocuments()).filter((d) => d.id === doc.id)).toHaveLength(1);
  });
  it('a file is required on create; invalid files are rejected before anything is stored', async () => {
    const r = mk();
    const n = (await r.listDocuments()).length;
    expect(await code(saveDocument(r, { details: details() }))).toBe('invalid_data');
    expect(await code(saveDocument(r, { details: details(), newFile: file(bytes(0x4d, 0x5a)) }))).toBe('file_type');
    expect(await code(saveDocument(r, { details: details(), newFile: file(PNG, 'application/pdf') }))).toBe('file_mismatch');
    expect(await code(saveDocument(r, { details: details(), newFile: file(new Uint8Array()) }))).toBe('file_empty');
    expect(await code(saveDocument(r, { details: details(), newFile: file(new Uint8Array(DOCUMENT_MAX_BYTES + 1).fill(0).map((_, i) => (i < 5 ? [0x25, 0x50, 0x44, 0x46, 0x2d][i] : 0))) }))).toBe('file_too_large');
    expect((await r.listDocuments()).length).toBe(n);
    expect(r.fileCount()).toBe(0);
  });
  it('upload failure: nothing is created, and a retry works', async () => {
    const r = mk();
    const n = (await r.listDocuments()).length;
    r.failUploadNext = 1;
    expect(await code(saveDocument(r, { details: details(), newFile: file() }))).toBe('upload_failed');
    expect((await r.listDocuments()).length).toBe(n);
    expect(r.fileCount()).toBe(0);
    const ok = await saveDocument(r, { details: details(), newFile: file() });
    expect((await r.listDocuments()).length).toBe(n + 1);
    expect(r.hasFile(ok.filePath)).toBe(true);
  });
  it('row failure after a successful upload: the new file is removed again (no orphan)', async () => {
    const r = mk();
    expect(await code(saveDocument(r, { details: details({ categoryId: 'missing' }), newFile: file() }))).toBe('invalid_data');
    expect(r.fileCount()).toBe(0);
    expect(await code(saveDocument(r, { details: details({ expiresOn: '2020-01-01' /* before issue */ }), newFile: file() }))).toBe('invalid_data');
    expect(r.fileCount()).toBe(0);
  });
  it('edit without a new file keeps the stored file; replacing swaps it and removes the old one', async () => {
    const r = mk();
    const doc = await saveDocument(r, { details: details(), newFile: file() });
    const renamed = await saveDocument(r, { existing: doc, details: details({ title: 'Renamed' }) });
    expect(renamed).toMatchObject({ title: 'Renamed', filePath: doc.filePath });
    const replaced = await saveDocument(r, { existing: renamed, details: details({ title: 'Renamed' }), newFile: file(PNG, 'image/png') });
    expect(replaced).toMatchObject({ mimeType: 'image/png', sizeBytes: PNG.length });
    expect(replaced.filePath).not.toBe(doc.filePath);
    await Promise.resolve();
    expect(r.hasFile(doc.filePath)).toBe(false);
    expect(r.hasFile(replaced.filePath)).toBe(true);
  });
  it('failed replacement keeps the document and its old file intact', async () => {
    const r = mk();
    const doc = await saveDocument(r, { details: details(), newFile: file() });
    r.failUploadNext = 1;
    expect(await code(saveDocument(r, { existing: doc, details: details(), newFile: file(PNG, 'image/png') }))).toBe('upload_failed');
    expect((await r.listDocuments()).find((d) => d.id === doc.id)).toMatchObject({ filePath: doc.filePath, mimeType: 'application/pdf' });
    expect(r.hasFile(doc.filePath)).toBe(true);
  });
  it('delete removes the row and its file; a repeat is "not found"', async () => {
    const r = mk();
    const doc = await saveDocument(r, { details: details(), newFile: file() });
    await deleteDocument(r, doc);
    await Promise.resolve();
    expect((await r.listDocuments()).some((d) => d.id === doc.id)).toBe(false);
    expect(r.hasFile(doc.filePath)).toBe(false);
    expect(await code(deleteDocument(r, doc))).toBe('not_found');
  });
  it('sweep removes only old unreferenced files and keeps referenced / recent ones', async () => {
    const r = mk();
    const doc = await saveDocument(r, { details: details(), newFile: file() });
    const stray = await r.uploadDocumentFile(file(PNG, 'image/png')); // uploaded but never referenced
    expect(await sweepOrphanFiles(r, Date.now())).toBe(0); // too recent: could still be in flight
    expect(await sweepOrphanFiles(r, Date.now() + ORPHAN_GRACE_MS + 60_000)).toBe(1);
    expect(r.hasFile(stray)).toBe(false);
    expect(r.hasFile(doc.filePath)).toBe(true);
  });
  it('ownership: a row cannot point outside the user folder or at another document\'s file; foreign paths are never deleted', async () => {
    const r = mk();
    const doc = await saveDocument(r, { details: details(), newFile: file() });
    expect(await code(r.updateDocument(doc.id, { filePath: 'someone-else/doc-1700000000000-x.pdf' }))).toBe('invalid_data');
    const other = await saveDocument(r, { details: details({ title: 'Other' }), newFile: file() });
    expect(await code(r.updateDocument(other.id, { filePath: doc.filePath }))).toBe('invalid_data'); // one file per document
    await r.removeDocumentFile('someone-else/doc-1700000000000-x.pdf');
    expect(r.fileCount()).toBe(2);
  });
  it('isolation: two sessions never share documents or files; demo files are RAM-only per repository', async () => {
    const a = mk();
    const b = mk();
    const doc = await saveDocument(a, { details: details(), newFile: file() });
    expect(await b.resolveDocumentUrl(doc.filePath)).toBeNull();
    expect((await b.listDocuments()).some((d) => d.id === doc.id)).toBe(false);
    expect(await b.listDocumentFiles()).toEqual([]);
  });
  it('deleting a motorcycle removes its documents', async () => {
    const r = mk();
    await r.deleteMotorcycle('moto-001');
    expect((await r.listDocuments()).some((d) => d.motorcycleId === 'moto-001')).toBe(false);
  });
});

describe('default warning period setting', () => {
  it('defaults to 30 and only accepts 0–365 whole days', () => {
    expect(useSettings.getState().documentWarningDays).toBe(30);
    useSettings.getState().setDocumentWarningDays(60);
    expect(useSettings.getState().documentWarningDays).toBe(60);
    useSettings.getState().setDocumentWarningDays(9999);
    expect(useSettings.getState().documentWarningDays).toBe(30);
    useSettings.getState().setDocumentWarningDays(0);
    expect(useSettings.getState().documentWarningDays).toBe(0);
    useSettings.getState().setDocumentWarningDays(30);
  });
});
