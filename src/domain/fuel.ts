import type { FuelRecord } from './types';

/** Intervals outside this band are almost certainly data-entry errors (missed fill, typo) and are excluded. */
export const PLAUSIBLE_L_PER_100 = { min: 0.8, max: 30 } as const;

export interface FuelInterval {
  fromOdometer: number;
  toOdometer: number;
  distanceKm: number;
  liters: number;
  cost: number;
  lPer100: number;
  /** Date of the full fill that closed the interval. */
  date: string;
}

export type FuelInsufficiency = 'noRecords' | 'needTwoFullFills' | 'noValidInterval';

export interface FuelStats {
  status: 'ok' | 'insufficient';
  reason?: FuelInsufficiency;
  /** Valid full-to-full intervals, oldest first. */
  intervals: FuelInterval[];
  /** Distance-weighted average: total litres / total km of valid intervals. */
  avgLPer100: number | null;
  lastLPer100: number | null;
  /** Fuel cost per km over the same valid intervals. */
  costPerKm: number | null;
  /** Total spent / total litres over all usable records. */
  avgPricePerLiter: number | null;
  totalLiters: number;
  totalSpent: number;
  fillCount: number;
  /** Full fills that were usable (consumption needs at least two). */
  fullFills: number;
  /** Records skipped because their odometer did not increase or their date went backwards (duplicates / typos). */
  ignoredFills: number;
  /** Intervals excluded from averages as implausible. */
  excludedIntervals: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Full-to-full method (the standard, accurate way): consumption is only measured between two FULL fills.
 * Litres of any partial fills in between are added to the closing fill, because the tank is only known to be
 * at the same level (full) at both ends. Partial fills never start or end an interval.
 */
export function computeFuelStats(records: readonly FuelRecord[]): FuelStats {
  const empty: FuelStats = {
    status: 'insufficient', intervals: [], avgLPer100: null, lastLPer100: null, costPerKm: null,
    avgPricePerLiter: null, totalLiters: 0, totalSpent: 0, fillCount: 0, fullFills: 0, ignoredFills: 0, excludedIntervals: 0,
  };
  if (records.length === 0) return { ...empty, reason: 'noRecords' };

  const sorted = [...records].sort((a, b) => a.odometer - b.odometer || a.filledOn.localeCompare(b.filledOn));
  const usable: FuelRecord[] = [];
  let ignored = 0;
  for (const r of sorted) {
    const prev = usable[usable.length - 1];
    // Not usable: no litres, odometer did not advance (duplicate / typo), or the date runs backwards while the odometer advances.
    if (r.liters <= 0 || (prev && (r.odometer <= prev.odometer || r.filledOn < prev.filledOn))) ignored++;
    else usable.push(r);
  }

  const totalLiters = usable.reduce((s, r) => s + r.liters, 0);
  const totalSpent = usable.reduce((s, r) => s + r.totalPrice, 0);
  const base = {
    ...empty, totalLiters: r2(totalLiters), totalSpent: r2(totalSpent), fillCount: usable.length, ignoredFills: ignored,
    avgPricePerLiter: totalLiters > 0 ? r2(totalSpent / totalLiters) : null,
  };

  const intervals: FuelInterval[] = [];
  let excluded = 0;
  let ref: FuelRecord | null = null;
  let liters = 0;
  let cost = 0;
  let fullCount = 0;
  for (const r of usable) {
    if (ref) {
      liters += r.liters;
      cost += r.totalPrice;
    }
    if (!r.isFullTank) continue;
    fullCount++;
    if (ref) {
      const distance = r.odometer - ref.odometer;
      const lPer100 = (liters / distance) * 100;
      if (lPer100 >= PLAUSIBLE_L_PER_100.min && lPer100 <= PLAUSIBLE_L_PER_100.max) {
        intervals.push({ fromOdometer: ref.odometer, toOdometer: r.odometer, distanceKm: distance, liters: r2(liters), cost: r2(cost), lPer100: r2(lPer100), date: r.filledOn });
      } else excluded++;
    }
    ref = r;
    liters = 0;
    cost = 0;
  }

  base.fullFills = fullCount;
  if (intervals.length === 0) {
    return { ...base, reason: fullCount < 2 ? 'needTwoFullFills' : 'noValidInterval', excludedIntervals: excluded };
  }
  const km = intervals.reduce((s, i) => s + i.distanceKm, 0);
  const l = intervals.reduce((s, i) => s + i.liters, 0);
  const c = intervals.reduce((s, i) => s + i.cost, 0);
  return {
    ...base, status: 'ok', intervals, excludedIntervals: excluded,
    avgLPer100: r2((l / km) * 100), lastLPer100: intervals[intervals.length - 1].lPer100, costPerKm: r2(c / km),
  };
}

export type RangeUnavailable = 'noTank' | 'noFullFill' | 'noConsumption';
export type ConsumptionSource = 'measured' | 'declared';

export interface RangeEstimate {
  status: 'ok' | 'unavailable';
  reason?: RangeUnavailable;
  remainingLiters?: number;
  /** remainingLiters / tank capacity, 0..1 */
  fraction?: number;
  rangeKm?: number;
  kmSinceFullFill?: number;
  consumptionLPer100?: number;
  consumptionSource?: ConsumptionSource;
  /** Many more km than a tank allows since the last full fill: fills are probably missing, estimate is unreliable. */
  stale?: boolean;
}

/**
 * Estimated remaining range. We never read a fuel gauge, so this is an ESTIMATE:
 * level at last full fill = tank capacity, minus km driven since × consumption, plus any partial fills after it.
 * Uses measured consumption when ≥2 valid intervals exist, otherwise the consumption declared on the motorcycle.
 */
export function estimateRange(args: {
  tankCapacityL: number | null;
  declaredLPer100: number | null;
  currentMileage: number;
  records: readonly FuelRecord[];
  stats: FuelStats;
}): RangeEstimate {
  const { tankCapacityL, declaredLPer100, currentMileage, records, stats } = args;
  if (!tankCapacityL || tankCapacityL <= 0) return { status: 'unavailable', reason: 'noTank' };

  const sorted = [...records].sort((a, b) => a.odometer - b.odometer);
  const lastFull = [...sorted].reverse().find((r) => r.isFullTank);
  if (!lastFull) return { status: 'unavailable', reason: 'noFullFill' };

  let consumption: number | null = null;
  let source: ConsumptionSource | undefined;
  if (stats.avgLPer100 && stats.intervals.length >= 2) {
    consumption = stats.avgLPer100;
    source = 'measured';
  } else if (declaredLPer100 && declaredLPer100 > 0) {
    consumption = declaredLPer100;
    source = 'declared';
  } else if (stats.avgLPer100) {
    consumption = stats.avgLPer100;
    source = 'measured';
  }
  if (!consumption) return { status: 'unavailable', reason: 'noConsumption' };

  const kmSince = Math.max(0, currentMileage - lastFull.odometer);
  const added = sorted.filter((r) => r.odometer > lastFull.odometer && !r.isFullTank).reduce((s, r) => s + r.liters, 0);
  const consumed = (kmSince * consumption) / 100;
  const remaining = Math.min(tankCapacityL, Math.max(0, tankCapacityL - consumed + added));
  return {
    status: 'ok',
    remainingLiters: r2(remaining),
    fraction: remaining / tankCapacityL,
    rangeKm: Math.round((remaining / consumption) * 100),
    kmSinceFullFill: kmSince,
    consumptionLPer100: consumption,
    consumptionSource: source,
    stale: consumed > tankCapacityL * 1.15,
  };
}
