import { useMemo } from 'react';
import { toISODate } from '@/domain/dates';
import { sortTrips, tripStats } from '@/domain/trips';
import { useMotorcycleBundle, useSelectedMotorcycle } from '@/features/garage/queries';

/** Everything the trip screens need for the SELECTED motorcycle only (trips are isolated per motorcycle). */
export function useTripData() {
  const sel = useSelectedMotorcycle();
  const bundle = useMotorcycleBundle(sel.selected?.id ?? null);
  const moto = sel.selected;
  const today = toISODate(new Date());

  const view = useMemo(() => {
    if (!moto || bundle.trips === undefined) return null;
    const trips = sortTrips(bundle.trips);
    return { trips, stats: tripStats(bundle.trips, today), favorites: trips.filter((t) => t.isFavorite), fuel: bundle.fuel ?? [] };
  }, [moto, bundle.trips, bundle.fuel, today]);

  return {
    moto, motorcycles: sel.motorcycles, view, today,
    isPending: sel.isPending,
    isLoading: sel.isPending || (!!moto && !view && bundle.isLoading),
    isError: sel.isError || (!!moto && !view && bundle.isError),
    isRefetching: sel.isRefetching || bundle.isRefetching,
    refetch: () => void Promise.all([sel.refetch(), bundle.refetch()]),
  };
}
