import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { getRepository } from '@/data';
import type { Trip, TripInput } from '@/domain/types';
import { useScope } from '@/features/garage/queries';
import { deleteTrip, saveTrip, setFavorite } from './service';

function upsert(qc: QueryClient, key: unknown[], row: Trip) {
  qc.setQueryData<Trip[]>(key, (old) => {
    const list = old ?? [];
    return list.some((x) => x.id === row.id) ? list.map((x) => (x.id === row.id ? row : x)) : [...list, row];
  });
}

/** A trip write changes the list and (forward-only) the odometer. */
function refresh(qc: QueryClient, scope: string, motorcycleId: string) {
  void qc.invalidateQueries({ queryKey: [scope, 'trips', motorcycleId] });
  void qc.invalidateQueries({ queryKey: [scope, 'motorcycles'] });
}

export function useSaveTrip() {
  const qc = useQueryClient();
  const scope = useScope();
  return useMutation({
    mutationFn: (a: { existing?: Trip; input: TripInput }) => saveTrip(getRepository(), a),
    onSuccess: (row) => { upsert(qc, [scope, 'trips', row.motorcycleId], row); refresh(qc, scope, row.motorcycleId); },
  });
}

export function useDeleteTrip() {
  const qc = useQueryClient();
  const scope = useScope();
  return useMutation({
    mutationFn: (t: Trip) => deleteTrip(getRepository(), t),
    onSuccess: (_v, t) => {
      qc.setQueryData<Trip[]>([scope, 'trips', t.motorcycleId], (old) => old?.filter((x) => x.id !== t.id));
      refresh(qc, scope, t.motorcycleId);
    },
  });
}

export function useToggleFavorite() {
  const qc = useQueryClient();
  const scope = useScope();
  return useMutation({
    mutationFn: (t: Trip) => setFavorite(getRepository(), t, !t.isFavorite),
    onSuccess: (row) => { upsert(qc, [scope, 'trips', row.motorcycleId], row); refresh(qc, scope, row.motorcycleId); },
  });
}
