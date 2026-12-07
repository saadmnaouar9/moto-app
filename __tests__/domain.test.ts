import { recentActivity } from '@/domain/activity';
import { buildDashboard } from '@/domain/dashboard';
import { computeFuelStats, estimateRange } from '@/domain/fuel';
import { evaluateSchedule, rankSchedules } from '@/domain/maintenance';
import { previousMonthKey, summarizeMonth } from '@/domain/expenses';
import { buildDemoData } from '@/data/demo/seed';
import type { Expense, FuelRecord, MaintenanceSchedule, Motorcycle } from '@/domain/types';

const fuel = (n: number, odometer: number, liters: number, totalPrice: number, isFullTank = true, filledOn = '2026-01-01'): FuelRecord => ({
  id: `f${n}`, motorcycleId: 'm', filledOn, odometer, liters, totalPrice, pricePerLiter: totalPrice / liters, isFullTank, station: null,
});

describe('computeFuelStats (full-to-full)', () => {
  // f1 full(ref) -> f2 full: 12 L / 300 km = 4.0 | f3 partial 4 L, f4 full 12 L: 16 L / 500 km = 3.2
  const records = [fuel(1, 1000, 10, 120), fuel(2, 1300, 12, 144), fuel(3, 1500, 4, 48, false), fuel(4, 1800, 12, 144)];
  const s = computeFuelStats(records);

  it('measures each full-to-full interval and folds partial fills into the closing fill', () => {
    expect(s.status).toBe('ok');
    expect(s.intervals.map((i) => [i.distanceKm, i.liters, i.lPer100])).toEqual([[300, 12, 4], [500, 16, 3.2]]);
  });
  it('averages by distance, not by interval: (12+16)/800*100 = 3.5', () => {
    expect(s.avgLPer100).toBe(3.5);
    expect(s.lastLPer100).toBe(3.2);
  });
  it('cost per km = (144 + 192) / 800 = 0.42; average price per litre = 456 / 38 = 12', () => {
    expect(s.costPerKm).toBe(0.42);
    expect(s.avgPricePerLiter).toBe(12);
    expect(s.totalLiters).toBe(38);
    expect(s.totalSpent).toBe(456);
  });
  it('does not depend on input order', () => {
    expect(computeFuelStats([...records].reverse())).toEqual(s);
  });
  it('explains insufficient data instead of inventing a number', () => {
    expect(computeFuelStats([])).toMatchObject({ status: 'insufficient', reason: 'noRecords', avgLPer100: null });
    expect(computeFuelStats([fuel(1, 1000, 10, 120)])).toMatchObject({ status: 'insufficient', reason: 'needTwoFullFills', avgLPer100: null });
    expect(computeFuelStats([fuel(1, 1000, 10, 120), fuel(2, 1200, 6, 70, false)])).toMatchObject({ status: 'insufficient', reason: 'needTwoFullFills' });
  });
  it('a leading partial fill can never start an interval', () => {
    const r = computeFuelStats([fuel(1, 900, 3, 36, false), fuel(2, 1000, 10, 120), fuel(3, 1250, 10, 120)]);
    expect(r.intervals).toHaveLength(1);
    expect(r.intervals[0]).toMatchObject({ fromOdometer: 1000, liters: 10, lPer100: 4 });
  });
  it('ignores non-increasing odometer readings and counts them', () => {
    const r = computeFuelStats([fuel(1, 1000, 10, 120), fuel(2, 1000, 5, 60), fuel(3, 1250, 10, 120)]);
    expect(r.ignoredFills).toBe(1);
    expect(r.intervals).toHaveLength(1);
  });
  it('excludes implausible intervals (typo) from the average', () => {
    const r = computeFuelStats([fuel(1, 1000, 10, 120), fuel(2, 1010, 12, 144), fuel(3, 1310, 12, 144)]);
    expect(r.excludedIntervals).toBe(1);
    expect(r.intervals).toHaveLength(1);
    expect(r.avgLPer100).toBe(4);
  });
});

describe('estimateRange', () => {
  const recs = [fuel(1, 1000, 10, 120), fuel(2, 1300, 12, 144), fuel(3, 1500, 4, 48, false), fuel(4, 1800, 12, 144)];
  const stats = computeFuelStats(recs);
  const base = { tankCapacityL: 14, declaredLPer100: 4.5, records: recs, stats };

  it('measured consumption: 14 L − 200 km × 3.5/100 = 7 L left → 200 km range', () => {
    expect(estimateRange({ ...base, currentMileage: 2000 })).toMatchObject({ status: 'ok', remainingLiters: 7, fraction: 0.5, rangeKm: 200, consumptionSource: 'measured', kmSinceFullFill: 200 });
  });
  it('adds partial fills made after the last full fill, capped at tank capacity', () => {
    const withPartial = [...recs, fuel(5, 1900, 3, 36, false)];
    const r = estimateRange({ ...base, records: withPartial, stats: computeFuelStats(withPartial), currentMileage: 2000 });
    expect(r).toMatchObject({ remainingLiters: 10, rangeKm: 286 });
    const huge = [...recs, fuel(6, 1801, 30, 360, false)];
    expect(estimateRange({ ...base, records: huge, stats: computeFuelStats(huge), currentMileage: 1801 }).remainingLiters).toBe(14);
  });
  it('falls back to the declared consumption with a single interval: 14 → 5 L, 111 km', () => {
    const two = recs.slice(0, 2);
    expect(estimateRange({ ...base, records: two, stats: computeFuelStats(two), currentMileage: 1500 })).toMatchObject({ remainingLiters: 5, rangeKm: 111, consumptionSource: 'declared' });
  });
  it('never goes below zero and flags a stale estimate', () => {
    const r = estimateRange({ ...base, currentMileage: 5000 });
    expect(r.remainingLiters).toBe(0);
    expect(r.rangeKm).toBe(0);
    expect(r.stale).toBe(true);
  });
  it('does not go negative when mileage is below the last fill (inconsistent data)', () => {
    expect(estimateRange({ ...base, currentMileage: 1000 })).toMatchObject({ kmSinceFullFill: 0, remainingLiters: 14 });
  });
  it('states exactly why it is unavailable', () => {
    expect(estimateRange({ ...base, tankCapacityL: null, currentMileage: 2000 })).toMatchObject({ status: 'unavailable', reason: 'noTank' });
    expect(estimateRange({ ...base, records: [], stats: computeFuelStats([]), currentMileage: 2000 })).toMatchObject({ reason: 'noFullFill' });
    const one = [fuel(1, 1000, 10, 120)];
    expect(estimateRange({ ...base, declaredLPer100: null, records: one, stats: computeFuelStats(one), currentMileage: 1100 })).toMatchObject({ reason: 'noConsumption' });
  });
});

describe('maintenance scheduling', () => {
  const TODAY = '2026-12-07';
  const sch = (o: Partial<MaintenanceSchedule>): MaintenanceSchedule => ({
    id: 's', motorcycleId: 'm', serviceType: 'oil_change', title: 'T', intervalKm: 4000, intervalDays: null,
    lastDoneMileage: 16000, lastDoneOn: null, nextDueMileage: null, nextDueOn: null, isActive: true, ...o,
  });
  it('classifies by mileage: overdue / due soon (<=300 km) / upcoming', () => {
    expect(evaluateSchedule(sch({ nextDueMileage: 19700 }), 20000, TODAY)).toMatchObject({ status: 'overdue', remainingKm: -300 });
    expect(evaluateSchedule(sch({ nextDueMileage: 20000 }), 20000, TODAY).status).toBe('overdue');
    expect(evaluateSchedule(sch({ nextDueMileage: 20300 }), 20000, TODAY)).toMatchObject({ status: 'dueSoon', remainingKm: 300 });
    expect(evaluateSchedule(sch({ nextDueMileage: 23000 }), 20000, TODAY).status).toBe('upcoming');
  });
  it('classifies by calendar: past = overdue, today and <=7 days = due soon', () => {
    const d = (n: string) => evaluateSchedule(sch({ intervalKm: null, intervalDays: 90, lastDoneMileage: null, nextDueOn: n }), 0, TODAY);
    expect(d('2026-12-06')).toMatchObject({ status: 'overdue', remainingDays: -1 });
    expect(d('2026-12-07')).toMatchObject({ status: 'dueSoon', remainingDays: 0 });
    expect(d('2026-12-14').status).toBe('dueSoon');
    expect(d('2026-12-15').status).toBe('upcoming');
  });
  it('derives the due point from last service + interval when no explicit next-due is stored', () => {
    const r = evaluateSchedule(sch({ lastDoneMileage: 16000, intervalKm: 4000 }), 19000, TODAY);
    expect(r).toMatchObject({ dueMileage: 20000, remainingKm: 1000 });
    const c = evaluateSchedule(sch({ intervalKm: null, intervalDays: 30, lastDoneMileage: null, lastDoneOn: '2026-11-20' }), 0, TODAY);
    expect(c).toMatchObject({ dueOn: '2026-12-20', remainingDays: 13 });
  });
  it('whichever limit is hit first wins when both km and days are set', () => {
    const r = evaluateSchedule(sch({ intervalDays: 180, nextDueMileage: 25000, nextDueOn: '2026-12-01' }), 20000, TODAY);
    expect(r.status).toBe('overdue');
  });
  it('ranks overdue before due soon before upcoming, most urgent first, ignoring inactive', () => {
    const list = [
      sch({ id: 'up', nextDueMileage: 23000 }),
      sch({ id: 'soon', nextDueMileage: 20200 }),
      sch({ id: 'od-small', nextDueMileage: 19900 }),
      sch({ id: 'od-big', nextDueMileage: 18000 }),
      sch({ id: 'off', nextDueMileage: 1, isActive: false }),
    ];
    expect(rankSchedules(list, 20000, TODAY).map((d) => d.schedule.id)).toEqual(['od-big', 'od-small', 'soon', 'up']);
  });
  it('progress exceeds 1 when overdue', () => {
    // cycle = 16 000 -> 19 700 (3 700 km); driven 4 300 km of it
    expect(evaluateSchedule(sch({ nextDueMileage: 19700 }), 20300, TODAY).progress).toBeCloseTo(4300 / 3700, 3);
  });
});

describe('summarizeMonth', () => {
  const e = (id: string, motorcycleId: string | null, category: Expense['category'], amount: number, spentOn: string): Expense =>
    ({ id, motorcycleId, category, amount, spentOn, description: null, sourceTable: null, sourceId: null });
  const list = [
    e('1', 'a', 'fuel', 100, '2026-12-02'), e('2', 'a', 'maintenance', 300, '2026-12-05'),
    e('3', 'a', 'fuel', 200, '2026-11-03'), e('3b', 'a', 'repair', 700, '2026-11-20'), e('4', 'b', 'fuel', 999, '2026-12-03'), e('5', null, 'other', 50, '2026-12-03'),
  ];
  it('compares with the same days of last month, not the whole month (the 20 Nov repair is excluded on 7 Dec)', () => {
    const s = summarizeMonth(list, 'a', '2026-12-07');
    expect(s).toMatchObject({ total: 400, previousTotal: 200, deltaPct: 100, count: 2 });
    expect(s.byCategory.map((c) => [c.category, c.amount, c.share])).toEqual([['maintenance', 300, 0.75], ['fuel', 100, 0.25]]);
  });
  it('null delta when there is nothing to compare with; zero total for an empty month', () => {
    expect(summarizeMonth(list, 'a', '2026-11-15')).toMatchObject({ total: 900, previousTotal: 0, deltaPct: null });
    expect(summarizeMonth(list, 'a', '2026-12-25')).toMatchObject({ total: 400, previousTotal: 900, deltaPct: -56 });
    expect(summarizeMonth(list, 'a', '2026-02-10')).toMatchObject({ total: 0, byCategory: [], deltaPct: null });
  });
  it('handles the January → December boundary', () => {
    expect(previousMonthKey('2026-01')).toBe('2025-12');
    expect(previousMonthKey('2026-12')).toBe('2026-11');
  });
});

describe('recentActivity', () => {
  it('merges, sorts newest first with a stable tie-break, and limits', () => {
    const items = recentActivity({
      fuel: [fuel(1, 1, 1, 1, true, '2026-12-01'), fuel(2, 2, 1, 1, true, '2026-12-05')],
      maintenance: [{ id: 'm1', motorcycleId: 'm', scheduleId: null, serviceType: 'chain', title: 'x', performedOn: '2026-12-05', mileage: 1, cost: 1, notes: null, receiptPath: null, provider: null, nextDueMileage: null, nextDueOn: null }],
      trips: [{ id: 't1', motorcycleId: 'm', title: 't', destination: null, startedOn: '2026-12-03', startOdometer: 0, endOdometer: 5, distanceKm: 5, trackedWithGps: false, notes: null, isFavorite: false }],
    }, 3);
    expect(items.map((i) => i.id)).toEqual(['m1', 'f2', 't1']);
  });
});

describe('buildDashboard on realistic data', () => {
  const TODAY = new Date(2026, 11, 7);
  const data = buildDemoData(TODAY);
  const moto = data.motorcycles[0];
  const input = (m: Motorcycle) => ({
    motorcycle: m,
    schedules: data.maintenanceSchedules.filter((s) => s.motorcycleId === m.id),
    maintenance: data.maintenanceRecords.filter((r) => r.motorcycleId === m.id),
    fuel: data.fuelRecords.filter((r) => r.motorcycleId === m.id),
    trips: data.trips.filter((r) => r.motorcycleId === m.id),
    expenses: data.expenses,
  });
  const d = buildDashboard(input(moto), TODAY);

  it('surfaces the overdue oil change as the next maintenance', () => {
    expect(d.nextMaintenance?.schedule.serviceType).toBe('oil_change');
    expect(d.nextMaintenance?.status).toBe('overdue');
    expect(d.overdueCount).toBe(1);
  });
  it('fuel stats are measured and plausible for a 689 cc twin', () => {
    expect(d.fuelStats.status).toBe('ok');
    expect(d.fuelStats.avgLPer100).toBeGreaterThan(3);
    expect(d.fuelStats.avgLPer100).toBeLessThan(6.5);
  });
  it('monthly total equals an independent sum of this bike\'s current-month expenses', () => {
    const month = '2026-12';
    const expected = data.expenses.filter((e) => e.motorcycleId === moto.id && e.spentOn.startsWith(month)).reduce((s, e) => s + e.amount, 0);
    expect(d.month.total).toBeCloseTo(expected, 2);
  });
  it('range estimate stays within [0, tank capacity] with a km figure', () => {
    expect(d.range.status).toBe('ok');
    expect(d.range.remainingLiters).toBeGreaterThanOrEqual(0);
    expect(d.range.remainingLiters).toBeLessThanOrEqual(moto.tankCapacityL!);
    expect(d.range.rangeKm).toBeGreaterThanOrEqual(0);
  });
  it('activity is newest-first and capped at 6', () => {
    expect(d.activity.length).toBeLessThanOrEqual(6);
    const dates = d.activity.map((a) => a.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });
  it('a motorcycle with no records yields honest empty results, not fake numbers', () => {
    const empty: Motorcycle = { id: 'new', brand: 'Kawasaki', model: 'Z650', year: 2022, engineCc: 649, registrationNumber: null, currentMileage: 0, purchaseDate: null, tankCapacityL: 15, avgConsumptionL100: null, photoPath: null, notes: null };
    const e = buildDashboard({ motorcycle: empty, schedules: [], maintenance: [], fuel: [], trips: [], expenses: [] }, TODAY);
    expect(e.hasAnyData).toBe(false);
    expect(e.nextMaintenance).toBeNull();
    expect(e.fuelStats).toMatchObject({ status: 'insufficient', reason: 'noRecords' });
    expect(e.range).toMatchObject({ status: 'unavailable', reason: 'noFullFill' });
    expect(e.month).toMatchObject({ total: 0, deltaPct: null, count: 0 });
    expect(e.activity).toEqual([]);
  });
});

import { bindingLimit } from '@/domain/maintenance';
describe('bindingLimit', () => {
  const S = (o: Partial<MaintenanceSchedule>): MaintenanceSchedule => ({
    id: 's', motorcycleId: 'm', serviceType: 'oil_change', title: 'T', intervalKm: 4000, intervalDays: 180, lastDoneMileage: 16000, lastDoneOn: '2026-06-01',
    nextDueMileage: null, nextDueOn: null, isActive: true, ...o,
  });
  const TODAY = '2026-12-07';
  it('overdue by km wins even when the calendar date is still ahead', () => {
    const d = evaluateSchedule(S({ nextDueMileage: 19700, nextDueOn: '2026-12-17' }), 20000, TODAY);
    expect(bindingLimit(d)).toEqual({ kind: 'km', value: -300 });
  });
  it('overdue by calendar only reports days', () => {
    const d = evaluateSchedule(S({ nextDueMileage: 25000, nextDueOn: '2026-12-01' }), 20000, TODAY);
    expect(bindingLimit(d)).toEqual({ kind: 'days', value: -6 });
  });
  it('upcoming: picks whichever is closer to running out relative to its interval', () => {
    // km: 2000/4000 = 0.5 left; days: 18/180 = 0.1 left -> days
    expect(bindingLimit(evaluateSchedule(S({ nextDueMileage: 22000, nextDueOn: '2026-12-25' }), 20000, TODAY))).toEqual({ kind: 'days', value: 18 });
    // km: 400/4000 = 0.1 left; days: 90/180 = 0.5 left -> km
    expect(bindingLimit(evaluateSchedule(S({ nextDueMileage: 20400, nextDueOn: '2027-03-07' }), 20000, TODAY))).toEqual({ kind: 'km', value: 400 });
  });
  it('single-limit schedules and no due point', () => {
    expect(bindingLimit(evaluateSchedule(S({ intervalDays: null, lastDoneOn: null, nextDueMileage: 23000 }), 20000, TODAY))).toEqual({ kind: 'km', value: 3000 });
    expect(bindingLimit(evaluateSchedule(S({ intervalKm: null, lastDoneMileage: null, nextDueOn: '2027-01-01' }), 20000, TODAY))).toEqual({ kind: 'days', value: 25 });
    expect(bindingLimit(evaluateSchedule(S({ intervalKm: null, intervalDays: 30, lastDoneMileage: null, lastDoneOn: null }), 20000, TODAY))).toBeNull();
  });
});
