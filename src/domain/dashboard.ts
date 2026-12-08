import { toISODate } from './dates';
import { recentActivity, type ActivityItem } from './activity';
import { sortExpenses, summarizeMonth, type MonthSummary } from './expenses';
import { computeFuelStats, estimateRange, type FuelStats, type RangeEstimate } from './fuel';
import { daysSinceLastFill, sortFuel, summarizeFuelPeriod, type FuelPeriodSummary } from './fuelAnalysis';
import { sortTrips, tripStats } from './trips';
import { rankSchedules, resolveSchedules, type DueInfo } from './maintenance';
import type { Expense, FuelRecord, MaintenanceRecord, MaintenanceSchedule, Motorcycle, Trip } from './types';

export interface DashboardInput {
  motorcycle: Motorcycle;
  schedules: readonly MaintenanceSchedule[];
  maintenance: readonly MaintenanceRecord[];
  fuel: readonly FuelRecord[];
  trips: readonly Trip[];
  expenses: readonly Expense[];
}

export interface Dashboard {
  fuelStats: FuelStats;
  range: RangeEstimate;
  /** This calendar month's fuel purchases (from the real records). */
  fuelMonth: FuelPeriodSummary;
  /** Newest fill-up, or null when there are none. */
  lastFuel: FuelRecord | null;
  daysSinceFill: number | null;
  /** Most urgent active schedule, or null if none exist. */
  nextMaintenance: DueInfo | null;
  overdueCount: number;
  dueSoonCount: number;
  month: MonthSummary;
  /** The motorcycle's three newest expenses (automatic and manual). */
  recentExpenses: Expense[];
  /** This calendar month's trips and the newest ones, from the real trip records. */
  tripMonth: { km: number; count: number };
  recentTrips: Trip[];
  tripCount: number;
  activity: ActivityItem[];
  hasAnyData: boolean;
}

/** Single entry point for every dashboard figure: pure, so it is unit-tested without any UI. */
export function buildDashboard(input: DashboardInput, today: Date = new Date()): Dashboard {
  const { motorcycle: m } = input;
  const todayIso = toISODate(today);
  const fuelStats = computeFuelStats(input.fuel);
  // Reminders are evaluated against the latest linked service record, so editing/deleting a record updates this card.
  const ranked = rankSchedules(resolveSchedules(input.schedules, input.maintenance), m.currentMileage, todayIso);
  return {
    fuelStats,
    range: estimateRange({ tankCapacityL: m.tankCapacityL, declaredLPer100: m.avgConsumptionL100, currentMileage: m.currentMileage, records: input.fuel, stats: fuelStats }),
    fuelMonth: summarizeFuelPeriod(input.fuel, 'month', todayIso),
    lastFuel: sortFuel(input.fuel)[0] ?? null,
    daysSinceFill: daysSinceLastFill(input.fuel, todayIso),
    nextMaintenance: ranked[0] ?? null,
    overdueCount: ranked.filter((d) => d.status === 'overdue').length,
    dueSoonCount: ranked.filter((d) => d.status === 'dueSoon').length,
    month: summarizeMonth(input.expenses, m.id, todayIso),
    recentExpenses: sortExpenses(input.expenses.filter((e) => e.motorcycleId === m.id && e.spentOn <= todayIso)).slice(0, 3),
    tripMonth: { km: tripStats(input.trips, todayIso).monthKm, count: tripStats(input.trips, todayIso).monthCount },
    recentTrips: sortTrips(input.trips).slice(0, 3),
    tripCount: input.trips.length,
    activity: recentActivity({ fuel: input.fuel, maintenance: input.maintenance, trips: input.trips }),
    hasAnyData: input.fuel.length + input.maintenance.length + input.trips.length + input.expenses.length + input.schedules.length > 0,
  };
}
