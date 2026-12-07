import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { getRepository } from '@/data';
import type { FuelRecord } from '@/domain/types';
import { useScope } from '@/features/garage/queries';
import { deleteFuel, resyncFuelExpenses, saveFuel, type SaveFuelArgs } from './service';

type Keys = { scope: string; motorcycleId: string };

function upsert(qc: QueryClient, key: unknown[], row: FuelRecord) {
  qc.setQueryData<FuelRecord[]>(key, (old) => {
    const list = old ?? [];
    return list.some((x) => x.id === row.id) ? list.map((x) => (x.id === row.id ? row : x)) : [...list, row];
  });
}

/** A fuel write changes the record list, the mirrored expense and (forward-only) the odometer. */
function refresh(qc: QueryClient, { scope, motorcycleId }: Keys, opts: { receipt?: boolean } = {}) {
  void qc.invalidateQueries({ queryKey: [scope, 'fuel', motorcycleId] });
  void qc.invalidateQueries({ queryKey: [scope, 'expenses'] });
  void qc.invalidateQueries({ queryKey: [scope, 'motorcycles'] });
  if (opts.receipt) void qc.invalidateQueries({ queryKey: [scope, 'receipt'] });
}

export function useSaveFuel() {
  const qc = useQueryClient();
  const scope = useScope();
  return useMutation({
    mutationFn: (args: SaveFuelArgs) => saveFuel(getRepository(), args),
    onSuccess: (res) => {
      upsert(qc, [scope, 'fuel', res.record.motorcycleId], res.record);
      refresh(qc, { scope, motorcycleId: res.record.motorcycleId }, { receipt: true });
    },
  });
}

export function useDeleteFuel() {
  const qc = useQueryClient();
  const scope = useScope();
  return useMutation({
    mutationFn: (r: FuelRecord) => deleteFuel(getRepository(), r),
    onSuccess: (_v, r) => {
      qc.setQueryData<FuelRecord[]>([scope, 'fuel', r.motorcycleId], (old) => old?.filter((x) => x.id !== r.id));
      qc.setQueryData<{ sourceTable: string | null; sourceId: string | null }[]>([scope, 'expenses'], (old) => old?.filter((e) => !(e.sourceTable === 'fuel_records' && e.sourceId === r.id)));
      refresh(qc, { scope, motorcycleId: r.motorcycleId });
    },
  });
}

/** Rebuilds missing/out-of-date mirrored expenses (see service.ts). */
export function useResyncFuelExpenses() {
  const qc = useQueryClient();
  const scope = useScope();
  return useMutation({
    mutationFn: (motorcycleId: string) => resyncFuelExpenses(getRepository(), motorcycleId),
    onSuccess: (_r, motorcycleId) => refresh(qc, { scope, motorcycleId }),
  });
}
