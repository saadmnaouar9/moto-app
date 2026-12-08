import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { getRepository } from '@/data';
import type { DocumentCategory, MotoDocument } from '@/domain/types';
import { useScope } from '@/features/garage/queries';
import { useAuth } from '@/store/auth';
import { deleteDocument, saveDocument, sweepOrphanFiles, type SaveDocumentArgs } from './service';

const useSignedIn = () => useAuth((s) => s.status === 'signedIn');

export function useDocuments() {
  const scope = useScope();
  const enabled = useSignedIn();
  return useQuery({ queryKey: [scope, 'documents'], queryFn: () => getRepository().listDocuments(), enabled });
}

export function useDocumentCategories() {
  const scope = useScope();
  const enabled = useSignedIn();
  return useQuery({ queryKey: [scope, 'documentCategories'], queryFn: () => getRepository().listDocumentCategories(), enabled, staleTime: 10 * 60 * 1000 });
}

/** Signed (short-lived) URL of a stored file. Renewed before it expires; never persisted. */
export function useDocumentUrl(path: string | null | undefined) {
  const scope = useScope();
  const q = useQuery({
    queryKey: [scope, 'documentUrl', path],
    queryFn: () => getRepository().resolveDocumentUrl(path as string),
    enabled: !!path && useAuth.getState().status === 'signedIn',
    staleTime: 50 * 60 * 1000,
  });
  return { url: q.data ?? null, isLoading: q.isLoading, isError: q.isError || (q.isSuccess && !q.data), refetch: q.refetch };
}

export function useSaveDocument() {
  const qc = useQueryClient();
  const scope = useScope();
  return useMutation({
    mutationFn: (a: SaveDocumentArgs) => saveDocument(getRepository(), a),
    onSuccess: (row) => {
      qc.setQueryData<MotoDocument[]>([scope, 'documents'], (old) => {
        const list = old ?? [];
        return list.some((x) => x.id === row.id) ? list.map((x) => (x.id === row.id ? row : x)) : [...list, row];
      });
      void qc.invalidateQueries({ queryKey: [scope, 'documents'] });
      void qc.invalidateQueries({ queryKey: [scope, 'documentUrl'] });
    },
  });
}

export function useDeleteDocument() {
  const qc = useQueryClient();
  const scope = useScope();
  return useMutation({
    mutationFn: (d: MotoDocument) => deleteDocument(getRepository(), d),
    onSuccess: (_v, d) => {
      qc.setQueryData<MotoDocument[]>([scope, 'documents'], (old) => old?.filter((x) => x.id !== d.id));
      void qc.invalidateQueries({ queryKey: [scope, 'documents'] });
    },
  });
}

/** Once per mount (after the list is known): removes stored files no document references. Silent; failures retry next time. */
export function useOrphanSweep(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    void sweepOrphanFiles(getRepository(), Date.now()).catch(() => undefined);
  }, [ready]);
}

export const categoryById = (cats: readonly DocumentCategory[] | undefined, id: string) => cats?.find((c) => c.id === id);
