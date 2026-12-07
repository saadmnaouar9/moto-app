import { useMemo } from 'react';
import { toISODate } from '@/domain/dates';
import { computeFuelStats, estimateRange } from '@/domain/fuel';
import {
  checkFuelExpenseSync, consumptionTrend, fuelByMonth, fuelDataGap, priceTrend, sortFuel, summarizeFuelPeriod, daysSinceLastFill,
} from '@/domain/fuelAnalysis';
import { useMotorcycleBundle, useSelectedMotorcycle } from '@/features/garage/queries';

/**
 * Everything the fuel screens need for the SELECTED motorcycle only. Every figure comes from pure, unit-tested domain
 * functions over the real records: nothing is computed in the UI and nothing is invented when data is missing.
 */
export function useFuelData() {
  const sel = useSelectedMotorcycle();
  const bundle = useMotorcycleBundle(sel.selected?.id ?? null);
  const moto = sel.selected;
  const today = toISODate(new Date());

  const view = useMemo(() => {
    if (!moto || bundle.fuel === undefined) return null;
    const records = sortFuel(bundle.fuel);
    const stats = computeFuelStats(bundle.fuel);
    const range = estimateRange({ tankCapacityL: moto.tankCapacityL, declaredLPer100: moto.avgConsumptionL100, currentMileage: moto.currentMileage, records: bundle.fuel, stats });
    // interval consumption keyed by the closing fill's odometer, so history rows can show "L/100 km" for that fill
    const consumptionAt = new Map(stats.intervals.map((i) => [i.toOdometer, i.lPer100]));
    const drift = bundle.expenses ? checkFuelExpenseSync(bundle.fuel, bundle.expenses.filter((e) => e.motorcycleId === moto.id)) : null;
    return {
      records, stats, range, consumptionAt, drift,
      gap: fuelDataGap(stats, bundle.fuel),
      trend: consumptionTrend(stats),
      price: priceTrend(bundle.fuel),
      month: summarizeFuelPeriod(bundle.fuel, 'month', today),
      months: fuelByMonth(bundle.fuel, today, 6),
      summaries: {
        month: summarizeFuelPeriod(bundle.fuel, 'month', today),
        '3months': summarizeFuelPeriod(bundle.fuel, '3months', today),
        year: summarizeFuelPeriod(bundle.fuel, 'year', today),
        all: summarizeFuelPeriod(bundle.fuel, 'all', today),
      },
      daysSince: daysSinceLastFill(bundle.fuel, today),
    };
  }, [moto, bundle.fuel, bundle.expenses, today]);

  return {
    moto, motorcycles: sel.motorcycles, view, today,
    isPending: sel.isPending,
    isLoading: sel.isPending || (!!moto && !view && bundle.isLoading),
    isError: sel.isError || (!!moto && !view && bundle.isError),
    isRefetching: sel.isRefetching || bundle.isRefetching,
    refetch: () => void Promise.all([sel.refetch(), bundle.refetch()]),
  };
}
