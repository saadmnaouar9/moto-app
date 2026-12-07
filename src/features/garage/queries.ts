import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo } from 'react';
import { getRepository } from '@/data';
import { useAuth } from '@/store/auth';
import { useSettings } from '@/store/settings';
import type { Motorcycle } from '@/domain/types';
import { resolveSelectedId, selectionAfterDelete } from './selection';
import { deleteMotorcycle, saveMotorcycle, type SaveArgs } from './service';

/** Every cache key starts with the session scope so one user's/mode's data can never be served to another. */
export function useScope(): string {
  return useAuth((s) => `${s.mode}:${s.user?.id ?? 'anon'}`);
}
const useSignedIn = () => useAuth((s) => s.status === 'signedIn');

export function useMotorcycles() {
  const scope = useScope();
  const enabled = useSignedIn();
  return useQuery({ queryKey: [scope, 'motorcycles'], queryFn: () => getRepository().listMotorcycles(), enabled });
}

/** Everything the dashboard / details need for one motorcycle, fetched in parallel. */
export function useMotorcycleBundle(motorcycleId: string | null) {
  const scope = useScope();
  const enabled = useSignedIn() && !!motorcycleId;
  const id = motorcycleId ?? '';
  const results = useQueries({
    queries: [
      { queryKey: [scope, 'fuel', id], queryFn: () => getRepository().listFuel(id), enabled },
      { queryKey: [scope, 'maintenance', id], queryFn: () => getRepository().listMaintenance(id), enabled },
      { queryKey: [scope, 'schedules', id], queryFn: () => getRepository().listSchedules(id), enabled },
      { queryKey: [scope, 'trips', id], queryFn: () => getRepository().listTrips(id), enabled },
      { queryKey: [scope, 'expenses'], queryFn: () => getRepository().listExpenses(), enabled },
    ],
  });
  const [fuel, maintenance, schedules, trips, expenses] = results;
  return {
    fuel: fuel.data, maintenance: maintenance.data, schedules: schedules.data, trips: trips.data, expenses: expenses.data,
    isLoading: enabled && results.some((r) => r.isPending),
    isError: results.some((r) => r.isError),
    isRefetching: results.some((r) => r.isRefetching),
    ready: results.every((r) => r.data !== undefined),
    refetch: () => Promise.all(results.map((r) => r.refetch())),
  };
}

export function usePhotoUrl(path: string | null | undefined) {
  const scope = useScope();
  const q = useQuery({
    queryKey: [scope, 'photo', path],
    queryFn: () => getRepository().resolvePhotoUrl(path as string),
    enabled: !!path && useAuth.getState().status === 'signedIn',
    staleTime: 50 * 60 * 1000, // signed URLs live 60 min
  });
  return q.data ?? null;
}

export function useSelectedMotorcycle() {
  const query = useMotorcycles();
  const storedId = useSettings((s) => s.selectedMotorcycleId);
  const setStored = useSettings((s) => s.setSelectedMotorcycleId);
  const list = useMemo(() => query.data ?? [], [query.data]);
  const selectedId = useMemo(() => resolveSelectedId(list, storedId), [list, storedId]);

  // Repair a stale id (deleted bike, or an id left over from another account) once the list is known.
  useEffect(() => {
    if (query.isSuccess && selectedId !== storedId) setStored(selectedId);
  }, [query.isSuccess, selectedId, storedId, setStored]);

  const select = useCallback((id: string) => setStored(id), [setStored]);
  return { ...query, motorcycles: list, selected: list.find((m) => m.id === selectedId) ?? null, select };
}

export function useSaveMotorcycle() {
  const qc = useQueryClient();
  const scope = useScope();
  const setStored = useSettings((s) => s.setSelectedMotorcycleId);
  return useMutation({
    mutationFn: (args: SaveArgs) => saveMotorcycle(getRepository(), args),
    onSuccess: (res, args) => {
      // Put the saved bike into the cached list synchronously. Invalidation alone is not enough: with no
      // active observer nothing refetches, and the stale-id repair in useSelectedMotorcycle would then see a
      // list without the new bike and snap the selection back to another one.
      qc.setQueryData<Motorcycle[]>([scope, 'motorcycles'], (old) => {
        const list = old ?? [];
        return list.some((m) => m.id === res.motorcycle.id) ? list.map((m) => (m.id === res.motorcycle.id ? res.motorcycle : m)) : [...list, res.motorcycle];
      });
      if (!args.existing) setStored(res.motorcycle.id); // a newly added bike becomes the selected one
      void qc.invalidateQueries({ queryKey: [scope, 'motorcycles'] });
      void qc.invalidateQueries({ queryKey: [scope, 'photo'] });
    },
  });
}

export function useDeleteMotorcycle() {
  const qc = useQueryClient();
  const scope = useScope();
  const setStored = useSettings((s) => s.setSelectedMotorcycleId);
  return useMutation({
    mutationFn: async ({ motorcycle }: { motorcycle: Motorcycle; all: Motorcycle[] }) => deleteMotorcycle(getRepository(), motorcycle),
    onSuccess: (_r, { motorcycle, all }) => {
      setStored(selectionAfterDelete(all, motorcycle.id, useSettings.getState().selectedMotorcycleId));
      qc.setQueryData<Motorcycle[]>([scope, 'motorcycles'], (old) => old?.filter((m) => m.id !== motorcycle.id));
      for (const k of ['fuel', 'maintenance', 'schedules', 'trips']) qc.removeQueries({ queryKey: [scope, k, motorcycle.id] });
      void qc.invalidateQueries({ queryKey: [scope, 'motorcycles'] });
      void qc.invalidateQueries({ queryKey: [scope, 'expenses'] });
    },
  });
}
