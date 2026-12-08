import { z } from 'zod';
import { DOCUMENT_LIMITS } from '@/domain/documents';
import type { MotoDocument } from '@/domain/types';
import { isoToDateInput, parseDateInput, parseInteger } from '@/lib/input';
import type { DocumentDetails } from './service';

export interface DocumentFormValues {
  title: string;
  categoryId: string;
  motorcycleId: string | null;
  issuedOn: string;
  expiresOn: string;
  reminderDays: string;
  notes: string;
}

export const emptyDocumentForm = (categoryId: string, motorcycleId: string | null, warnDays: number): DocumentFormValues => ({
  title: '', categoryId, motorcycleId, issuedOn: '', expiresOn: '', reminderDays: String(warnDays), notes: '',
});
export const formFromDocument = (d: MotoDocument): DocumentFormValues => ({
  title: d.title, categoryId: d.categoryId, motorcycleId: d.motorcycleId, issuedOn: isoToDateInput(d.issuedOn), expiresOn: isoToDateInput(d.expiresOn),
  reminderDays: String(d.reminderDaysBefore), notes: d.notes ?? '',
});

type Check = (v: string) => string | undefined;
const field = (check: Check) =>
  z.string().superRefine((v, ctx) => {
    const m = check(v);
    if (m) ctx.addIssue({ code: 'custom', message: m });
  });
const K = 'documents.form.validation.';
const optionalDate = (v: string) => (v.trim() === '' ? undefined : parseDateInput(v) === undefined ? `${K}date` : undefined);

export function makeDocumentSchema() {
  return z.object({
    title: field((v) => (v.trim().length < 1 ? `${K}required` : v.length > DOCUMENT_LIMITS.maxTitle ? `${K}titleLong` : undefined)),
    categoryId: z.string().min(1, `${K}category`),
    motorcycleId: z.string().nullable(),
    issuedOn: field(optionalDate),
    expiresOn: field(optionalDate),
    reminderDays: field((v) => {
      const n = parseInteger(v);
      if (n === null) return `${K}required`;
      return Number.isNaN(n) || n < DOCUMENT_LIMITS.minWarnDays || n > DOCUMENT_LIMITS.maxWarnDays ? `${K}warn` : undefined;
    }),
    notes: field((v) => (v.length > DOCUMENT_LIMITS.maxNotes ? `${K}notesLong` : undefined)),
  }).superRefine((v, ctx) => {
    const a = parseDateInput(v.issuedOn);
    const b = parseDateInput(v.expiresOn);
    if (a && b && b < a) ctx.addIssue({ code: 'custom', path: ['expiresOn'], message: `${K}dateOrder` });
  });
}

/** Call only with values that passed `makeDocumentSchema`. */
export function toDocumentDetails(v: DocumentFormValues): DocumentDetails {
  return {
    motorcycleId: v.motorcycleId, categoryId: v.categoryId, title: v.title.trim(), issuedOn: parseDateInput(v.issuedOn) ?? null, expiresOn: parseDateInput(v.expiresOn) ?? null,
    reminderDaysBefore: parseInteger(v.reminderDays) ?? 30, notes: v.notes.trim() === '' ? null : v.notes.trim(),
  };
}
