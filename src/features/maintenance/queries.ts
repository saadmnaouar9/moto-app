import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { getRepository } from '@/data';
import type { MaintenanceRecord, MaintenanceSchedule, ScheduleInput } from '@/domain/types';
import { useScope } from '@/features/garage/queries';
import { useAuth } from '@/store/auth';
import { deleteMaintenance, saveMaintenance, saveSchedule, type SaveMaintenanceArgs } from './service';

type Keys = { scope: string; motorcycleId: string };

/** Put the saved/removed row into the cache synchronously (so the next screen never sees a stale list), then refetch for truth. */
function upsert<T extends { id: string }>(qc: QueryClient, key: unknown[], row: T) {
  qc.setQueryData<T[]>(key, (old) => {
    const list = old ?? [];
    return list.some((x) => x.id === row.id) ? list.map((x) => (x.id === row.id ? row : x)) : [...list, row];
  });
}
const remove = <T extends { id: string }>(qc: QueryClient, key: unknown[], id: string) => qc.setQueryData<T[]>(key, (old) => old?.filter((x) => x.id !== id));

/** A maintenance write can change: the record list, reminders, mirrored expenses and the odometer. */
function refresh(qc: QueryClient, { scope, motorcycleId }: Keys, opts: { photo?: boolean } = {}) {
  void qc.invalidateQueries({ queryKey: [scope, 'maintenance', motorcycleId] });
  void qc.invalidateQueries({ queryKey: [scope, 'schedules', motorcycleId] });
  void qc.invalidateQueries({ queryKey: [scope, 'expenses'] });
  void qc.invalidateQueries({ queryKey: [scope, 'motorcycles'] });
  if (opts.photo) void qc.invalidateQueries({ queryKey: [scope, 'receipt'] });
}

export function useSaveMaintenance() {
  const qc = useQueryClient();
  const scope = useScope();
  return useMutation({
    mutationFn: (args: SaveMaintenanceArgs) => saveMaintenance(getRepository(), args),
    onSuccess: (res) => {
      const motorcycleId = res.record.motorcycleId;
      upsert(qc, [scope, 'maintenance', motorcycleId], res.record);
      if (res.createdSchedule) upsert(qc, [scope, 'schedules', motorcycleId], res.createdSchedule);
      refresh(qc, { scope, motorcycleId }, { photo: true });
    },
  });
}

export function useDeleteMaintenance() {
  const qc = useQueryClient();
  const scope = useScope();
  return useMutation({
    mutationFn: (r: MaintenanceRecord) => deleteMaintenance(getRepository(), r),
    onSuccess: (_v, r) => {
      remove<MaintenanceRecord>(qc, [scope, 'maintenance', r.motorcycleId], r.id);
      qc.setQueryData<unknown[]>([scope, 'expenses'], (old) => (old as { sourceTable: string | null; sourceId: string | null }[] | undefined)?.filter((e) => !(e.sourceTable === 'maintenance_records' && e.sourceId === r.id)));
      refresh(qc, { scope, motorcycleId: r.motorcycleId });
    },
  });
}

export function useSaveSchedule() {
  const qc = useQueryClient();
  const scope = useScope();
  return useMutation({
    mutationFn: ({ existing, input }: { existing?: MaintenanceSchedule; input: ScheduleInput }) => saveSchedule(getRepository(), existing, input),
    onSuccess: (s) => {
      upsert(qc, [scope, 'schedules', s.motorcycleId], s);
      refresh(qc, { scope, motorcycleId: s.motorcycleId });
    },
  });
}

export function useDeleteSchedule() {
  const qc = useQueryClient();
  const scope = useScope();
  return useMutation({
    mutationFn: (s: MaintenanceSchedule) => getRepository().deleteSchedule(s.id),
    onSuccess: (_v, s) => {
      remove<MaintenanceSchedule>(qc, [scope, 'schedules', s.motorcycleId], s.id);
      // Records keep existing but lose the link.
      qc.setQueryData<MaintenanceRecord[]>([scope, 'maintenance', s.motorcycleId], (old) => old?.map((r) => (r.scheduleId === s.id ? { ...r, scheduleId: null } : r)));
      refresh(qc, { scope, motorcycleId: s.motorcycleId });
    },
  });
}

/** Signed URL (Supabase) / local URI (demo) for a stored receipt. */
export function useReceiptUrl(path: string | null | undefined) {
  const scope = useScope();
  const q = useQuery({
    queryKey: [scope, 'receipt', path],
    queryFn: () => getRepository().resolveReceiptUrl(path as string),
    enabled: !!path && useAuth.getState().status === 'signedIn',
    staleTime: 50 * 60 * 1000,
  });
  return q.data ?? null;
}
