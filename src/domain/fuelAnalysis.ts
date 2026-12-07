import { addDays, daysBetween } from './dates';
import type { Expense, FuelInput, FuelRecord } from './types';
import type { FuelStats } from './fuel';

const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** Same limits as the database CHECKs (fuel_records). */
export const FUEL_LIMITS = { maxLiters: 999, maxOdometer: 9_999_999, maxPrice: 99_999_999, maxStation: 80, maxNotes: 500 } as const;

/** Price per litre, rounded like the DB generated column (3 decimals). Null when it cannot be computed. */
export function pricePerLiter(totalPrice: number, liters: number): number | null {
  return liters > 0 && totalPrice >= 0 ? r3(totalPrice / liters) : null;
}

/** Total price from a price per litre (2 decimals, what you would pay at the pump). */
export function totalFromUnitPrice(unitPrice: number, liters: number): number | null {
  return liters > 0 && unitPrice >= 0 ? r2(unitPrice * liters) : null;
}

/** Newest first: by date, then time, then odometer. */
export function sortFuel<T extends Pick<FuelRecord, 'filledOn' | 'filledTime' | 'odometer'>>(records: readonly T[]): T[] {
  return [...records].sort(
    (a, b) => b.filledOn.localeCompare(a.filledOn) || (b.filledTime ?? '').localeCompare(a.filledTime ?? '') || b.odometer - a.odometer,
  );
}

/* ------------------------------------------------------------------ validation of one entry against the others */

export type FuelConflict =
  | 'futureDate'        // dated after today
  | 'duplicateOdometer' // another fill already has exactly this odometer
  | 'odometerTooLow'    // a fill on an earlier date has a HIGHER odometer
  | 'odometerTooHigh';  // a fill on a later date has a LOWER odometer

export interface FuelConflictInfo {
  conflict: FuelConflict;
  /** The other record involved (so the UI can say "see 12/05/2026 at 21 480 km"). */
  other?: FuelRecord;
}

/**
 * Mirrors the database rules (unique odometer per motorcycle, no future dates, odometer must follow date order) so the
 * form can explain a problem before saving and the demo backend rejects what production would.
 * `others` must be the OTHER records of the same motorcycle (exclude the one being edited).
 */
export function findFuelConflict(
  candidate: Pick<FuelInput, 'filledOn' | 'odometer'>,
  others: readonly FuelRecord[],
  todayIso: string,
): FuelConflictInfo | null {
  if (candidate.filledOn > todayIso) return { conflict: 'futureDate' };
  for (const o of others) {
    if (o.odometer === candidate.odometer) return { conflict: 'duplicateOdometer', other: o };
  }
  for (const o of others) {
    if (o.filledOn < candidate.filledOn && o.odometer > candidate.odometer) return { conflict: 'odometerTooLow', other: o };
    if (o.filledOn > candidate.filledOn && o.odometer < candidate.odometer) return { conflict: 'odometerTooHigh', other: o };
  }
  return null;
}

/** Records of one motorcycle whose odometer/date order contradict each other (should never exist; flagged defensively). */
export function findInconsistentFills(records: readonly FuelRecord[]): FuelRecord[] {
  const byOdo = [...records].sort((a, b) => a.odometer - b.odometer);
  const bad = new Set<string>();
  for (let i = 1; i < byOdo.length; i++) {
    if (byOdo[i].filledOn < byOdo[i - 1].filledOn) bad.add(byOdo[i].id);
    if (byOdo[i].odometer === byOdo[i - 1].odometer) bad.add(byOdo[i].id);
  }
  return byOdo.filter((r) => bad.has(r.id));
}

/* ------------------------------------------------------------------ search & filters */

export type FuelFillFilter = 'all' | 'full' | 'partial';
export type FuelPeriod = 'all' | 'month' | '3months' | 'year';
export interface FuelFilters {
  query: string;
  fill: FuelFillFilter;
  period: FuelPeriod;
  /** Optional explicit range (inclusive, ISO dates) – takes precedence over `period`. */
  from?: string | null;
  to?: string | null;
}
export const NO_FUEL_FILTERS: FuelFilters = { query: '', fill: 'all', period: 'all' };

export function periodStart(period: FuelPeriod, todayIso: string): string | null {
  switch (period) {
    case 'month': return `${todayIso.slice(0, 7)}-01`;
    case '3months': return addDays(todayIso, -90);
    case 'year': return `${todayIso.slice(0, 4)}-01-01`;
    default: return null;
  }
}

export function isFiltering(f: FuelFilters): boolean {
  return f.query.trim() !== '' || f.fill !== 'all' || f.period !== 'all' || !!f.from || !!f.to;
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Search matches station, notes, date text (ISO or dd/MM/yyyy) and odometer digits. */
export function filterFuel(records: readonly FuelRecord[], f: FuelFilters, todayIso: string): FuelRecord[] {
  const q = norm(f.query.trim());
  const from = f.from || periodStart(f.period, todayIso);
  const to = f.to || null;
  return records.filter((r) => {
    if (f.fill === 'full' && !r.isFullTank) return false;
    if (f.fill === 'partial' && r.isFullTank) return false;
    if (from && r.filledOn < from) return false;
    if (to && r.filledOn > to) return false;
    if (q) {
      const [y, m, d] = r.filledOn.split('-');
      const hay = norm([r.station ?? '', r.notes ?? '', r.filledOn, `${d}/${m}/${y}`, String(r.odometer)].join(' '));
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/* ------------------------------------------------------------------ spending over a period */

export interface FuelPeriodSummary {
  fills: number;
  liters: number;
  spent: number;
  /** Total spent / total litres of the period (null when nothing was bought). */
  avgPricePerLiter: number | null;
}

export function summarizeFuelPeriod(records: readonly FuelRecord[], period: FuelPeriod, todayIso: string): FuelPeriodSummary {
  const from = periodStart(period, todayIso);
  const list = records.filter((r) => (!from || r.filledOn >= from) && r.filledOn <= todayIso);
  const liters = list.reduce((s, r) => s + r.liters, 0);
  const spent = list.reduce((s, r) => s + r.totalPrice, 0);
  return { fills: list.length, liters: r2(liters), spent: r2(spent), avgPricePerLiter: liters > 0 ? r2(spent / liters) : null };
}

export interface FuelMonth {
  key: string; // 'YYYY-MM'
  fills: number;
  liters: number;
  spent: number;
  avgPricePerLiter: number | null;
}

/** Last `months` calendar months ending with the one containing `todayIso`, oldest first; empty months are kept (value 0). */
export function fuelByMonth(records: readonly FuelRecord[], todayIso: string, months = 6): FuelMonth[] {
  let y = Number(todayIso.slice(0, 4));
  let m = Number(todayIso.slice(5, 7));
  const keys: string[] = [];
  for (let i = 0; i < months; i++) {
    keys.unshift(`${y}-${String(m).padStart(2, '0')}`);
    m--;
    if (m === 0) { m = 12; y--; }
  }
  return keys.map((key) => {
    const list = records.filter((r) => r.filledOn.startsWith(key));
    const liters = list.reduce((s, r) => s + r.liters, 0);
    const spent = list.reduce((s, r) => s + r.totalPrice, 0);
    return { key, fills: list.length, liters: r2(liters), spent: r2(spent), avgPricePerLiter: liters > 0 ? r2(spent / liters) : null };
  });
}

/* ------------------------------------------------------------------ trends */

export type TrendDirection = 'up' | 'down' | 'stable';
export interface ConsumptionTrend {
  direction: TrendDirection;
  /** Percent change of the recent average vs the earlier average (positive = consumes more). */
  deltaPct: number;
  recentLPer100: number;
  earlierLPer100: number;
}

/**
 * Compares the last two measured intervals with all earlier ones. Needs at least three valid intervals, otherwise
 * there is nothing meaningful to compare and we return null (never a made-up trend).
 */
export function consumptionTrend(stats: Pick<FuelStats, 'intervals'>): ConsumptionTrend | null {
  const it = stats.intervals;
  if (it.length < 3) return null;
  const avg = (list: typeof it) => {
    const km = list.reduce((s, i) => s + i.distanceKm, 0);
    return (list.reduce((s, i) => s + i.liters, 0) / km) * 100;
  };
  const recent = avg(it.slice(-2));
  const earlier = avg(it.slice(0, -2));
  const delta = ((recent - earlier) / earlier) * 100;
  return {
    direction: Math.abs(delta) < 3 ? 'stable' : delta > 0 ? 'up' : 'down',
    deltaPct: Math.round(delta),
    recentLPer100: r2(recent),
    earlierLPer100: r2(earlier),
  };
}

export type PriceTrendDirection = TrendDirection;
/** Latest price per litre vs. the average of the previous fills (needs ≥3 fills with a price). */
export function priceTrend(records: readonly FuelRecord[]): { direction: TrendDirection; deltaPct: number; latest: number } | null {
  const priced = sortFuel(records).filter((r) => r.liters > 0 && r.totalPrice > 0);
  if (priced.length < 3) return null;
  const [latest, ...rest] = priced;
  const base = rest.reduce((s, r) => s + r.totalPrice, 0) / rest.reduce((s, r) => s + r.liters, 0);
  const now = latest.totalPrice / latest.liters;
  const delta = ((now - base) / base) * 100;
  return { direction: Math.abs(delta) < 2 ? 'stable' : delta > 0 ? 'up' : 'down', deltaPct: Math.round(delta), latest: r2(now) };
}

/* ------------------------------------------------------------------ "what is missing" for empty / insufficient states */

export interface FuelDataGap {
  /** Number of additional FULL fills needed before consumption can be measured (0 when it can). */
  fullFillsNeeded: number;
  /** Partial fills exist but cannot anchor a measurement. */
  onlyPartial: boolean;
  /** Fills were skipped because their odometer/date contradicted the others. */
  hasIgnored: boolean;
  /** Intervals were measured but all implausible (probably a missed fill). */
  implausible: boolean;
}

export function fuelDataGap(stats: FuelStats, records: readonly FuelRecord[]): FuelDataGap {
  return {
    fullFillsNeeded: stats.status === 'ok' ? 0 : Math.max(0, 2 - stats.fullFills),
    onlyPartial: records.length > 0 && !records.some((r) => r.isFullTank),
    hasIgnored: stats.ignoredFills > 0,
    implausible: stats.reason === 'noValidInterval',
  };
}

/* ------------------------------------------------------------------ expense mirror reconciliation */

export interface FuelExpenseDrift {
  /** Fuel records that have no mirrored expense. */
  missing: FuelRecord[];
  /** Fuel expenses pointing at a record that no longer exists. */
  orphans: Expense[];
  /** Mirrored expense whose amount/date does not match its record. */
  mismatched: { record: FuelRecord; expense: Expense }[];
  /** More than one expense for the same record. */
  duplicates: { record: FuelRecord; expenses: Expense[] }[];
  ok: boolean;
}

/** Pure check: one fuel record = exactly one fuel expense with the same amount and date. */
export function checkFuelExpenseSync(records: readonly FuelRecord[], expenses: readonly Expense[]): FuelExpenseDrift {
  const fuelExpenses = expenses.filter((e) => e.sourceTable === 'fuel_records');
  const byRecord = new Map<string, Expense[]>();
  for (const e of fuelExpenses) {
    if (!e.sourceId) continue;
    byRecord.set(e.sourceId, [...(byRecord.get(e.sourceId) ?? []), e]);
  }
  const ids = new Set(records.map((r) => r.id));
  const drift: FuelExpenseDrift = {
    missing: [], mismatched: [], duplicates: [], ok: true,
    orphans: fuelExpenses.filter((e) => !e.sourceId || !ids.has(e.sourceId)),
  };
  for (const r of records) {
    const list = byRecord.get(r.id) ?? [];
    if (list.length === 0) drift.missing.push(r);
    else if (list.length > 1) drift.duplicates.push({ record: r, expenses: list });
    else if (Math.abs(list[0].amount - r.totalPrice) > 0.005 || list[0].spentOn !== r.filledOn) drift.mismatched.push({ record: r, expense: list[0] });
  }
  drift.ok = !drift.missing.length && !drift.orphans.length && !drift.mismatched.length && !drift.duplicates.length;
  return drift;
}

/** Days since the latest fill (null when there is none). */
export function daysSinceLastFill(records: readonly FuelRecord[], todayIso: string): number | null {
  const last = sortFuel(records)[0];
  return last ? Math.max(0, daysBetween(last.filledOn, todayIso)) : null;
}
