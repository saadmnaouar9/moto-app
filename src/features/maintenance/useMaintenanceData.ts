import { useMemo } from 'react';
import { toISODate } from '@/domain/dates';
import { maintenanceStats, rankSchedules, resolveSchedules, sortRecords } from '@/domain/maintenance';
import { useMotorcycleBundle, useSelectedMotorcycle } from '@/features/garage/queries';

/**
 * Everything the maintenance screens need for the SELECTED motorcycle only: records, reminders resolved against the
 * latest linked record, their live statuses and the statistics. All derived by pure domain functions.
 */
export function useMaintenanceData() {
  const sel = useSelectedMotorcycle();
  const bundle = useMotorcycleBundle(sel.selected?.id ?? null);
  const moto = sel.selected;
  const today = toISODate(new Date());

  const view = useMemo(() => {
    if (!moto || bundle.maintenance === undefined || bundle.schedules === undefined) return null;
    const records = sortRecords(bundle.maintenance);
    const resolved = resolveSchedules(bundle.schedules, bundle.maintenance);
    const ranked = rankSchedules(resolved, moto.currentMileage, today);
    return {
      records,
      schedules: bundle.schedules,
      resolved,
      ranked,
      overdue: ranked.filter((d) => d.status === 'overdue'),
      upcoming: ranked.filter((d) => d.status !== 'overdue'),
      inactive: resolved.filter((s) => !s.isActive),
      stats: maintenanceStats(bundle.maintenance, today),
    };
  }, [moto, bundle.maintenance, bundle.schedules, today]);

  return {
    moto, motorcycles: sel.motorcycles, view, today,
    isPending: sel.isPending,
    isLoading: sel.isPending || (!!moto && !view && bundle.isLoading),
    isError: sel.isError || (!!moto && !view && bundle.isError),
    isRefetching: sel.isRefetching || bundle.isRefetching,
    refetch: () => void Promise.all([sel.refetch(), bundle.refetch()]),
  };
}
