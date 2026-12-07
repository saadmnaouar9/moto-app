import { DemoRepository } from '@/data/demo/demoRepository';
import { RepoError } from '@/data/repository';
import { computeFuelStats, estimateRange } from '@/domain/fuel';
import {
  checkFuelExpenseSync, consumptionTrend, filterFuel, findFuelConflict, findInconsistentFills, fuelByMonth, fuelDataGap, NO_FUEL_FILTERS,
  priceTrend, pricePerLiter, sortFuel, summarizeFuelPeriod, totalFromUnitPrice,
} from '@/domain/fuelAnalysis';
import type { Expense, FuelInput, FuelRecord } from '@/domain/types';
import { checkFuelResync, deleteFuel, resyncFuelExpenses, saveFuel } from '@/features/fuel/service';

const TODAY = '2026-12-07';
let n = 0;
const rec = (odometer: number, liters: number, totalPrice: number, o: Partial<FuelRecord> = {}): FuelRecord => ({
  id: `f${++n}`, motorcycleId: 'm', filledOn: '2026-06-01', filledTime: null, odometer, liters, totalPrice, pricePerLiter: totalPrice / liters,
  isFullTank: true, station: null, notes: null, receiptPath: null, ...o,
});

describe('price helpers', () => {
  it('price per litre has 3 decimals and is null without litres', () => {
    expect(pricePerLiter(90, 7.33)).toBe(12.278);
    expect(pricePerLiter(0, 5)).toBe(0);
    expect(pricePerLiter(10, 0)).toBeNull();
    expect(pricePerLiter(-1, 5)).toBeNull();
  });
  it('total from a unit price rounds to centimes', () => {
    expect(totalFromUnitPrice(12.278, 7.33)).toBe(90);
    expect(totalFromUnitPrice(12, 0)).toBeNull();
  });
});

describe('full-to-full consumption', () => {
  it('uses only full-to-full intervals and adds partial fills to the closing fill', () => {
    const r = computeFuelStats([rec(1000, 10, 120), rec(1200, 4, 48, { isFullTank: false }), rec(1400, 6, 72)]);
    expect(r.status).toBe('ok');
    expect(r.intervals).toHaveLength(1);
    expect(r.intervals[0]).toMatchObject({ distanceKm: 400, liters: 10, lPer100: 2.5 });
  });
  it('a partial fill alone (or at an end) never produces a figure', () => {
    const r = computeFuelStats([rec(1000, 10, 120, { isFullTank: false }), rec(1300, 10, 120, { isFullTank: false })]);
    expect(r).toMatchObject({ status: 'insufficient', reason: 'needTwoFullFills', avgLPer100: null, costPerKm: null, fullFills: 0 });
    expect(fuelDataGap(r, [rec(1, 1, 1, { isFullTank: false })])).toMatchObject({ fullFillsNeeded: 2, onlyPartial: true });
  });
  it('one full fill needs exactly one more', () => {
    const recs = [rec(1000, 10, 120), rec(1100, 3, 36, { isFullTank: false })];
    const s = computeFuelStats(recs);
    expect(s.reason).toBe('needTwoFullFills');
    expect(fuelDataGap(s, recs)).toMatchObject({ fullFillsNeeded: 1, onlyPartial: false });
  });
  it('trailing partial fills do not distort the average', () => {
    const base = [rec(1000, 10, 120), rec(1300, 15, 180)];
    const withTail = [...base, rec(1400, 5, 60, { isFullTank: false })];
    expect(computeFuelStats(withTail).avgLPer100).toBe(computeFuelStats(base).avgLPer100);
    expect(computeFuelStats(withTail).totalLiters).toBe(30); // but the litres bought are still counted in totals
  });
  it('cost per km and average price come from the same valid intervals', () => {
    const s = computeFuelStats([rec(1000, 10, 100), rec(1200, 10, 120), rec(1400, 10, 140)]);
    expect(s).toMatchObject({ avgLPer100: 5, costPerKm: 0.65, avgPricePerLiter: 12 });
  });
  it('zero distance (same odometer) is ignored instead of dividing by zero', () => {
    const s = computeFuelStats([rec(1000, 10, 120), rec(1000, 10, 120, { filledOn: '2026-06-02' }), rec(1300, 12, 144)]);
    expect(s.ignoredFills).toBe(1);
    expect(Number.isFinite(s.avgLPer100)).toBe(true);
    expect(s.intervals[0].distanceKm).toBe(300);
  });
  it('an odometer that goes backwards in time is ignored, not used', () => {
    const s = computeFuelStats([rec(1000, 10, 120, { filledOn: '2026-05-01' }), rec(1300, 12, 144, { filledOn: '2026-05-10' }), rec(1250, 12, 144, { filledOn: '2026-05-20' })]);
    expect(s.ignoredFills).toBe(1); // 1250 was logged LAST but sits below 1300: the contradicting entry is skipped
    const t = computeFuelStats([rec(1000, 10, 120, { filledOn: '2026-05-10' }), rec(1300, 12, 144, { filledOn: '2026-05-01' })]);
    expect(t.ignoredFills).toBe(1);
    expect(t.status).toBe('insufficient');
  });
  it('implausible intervals (a missed fill) are excluded and explained, not averaged in', () => {
    const s = computeFuelStats([rec(1000, 10, 120), rec(1020, 20, 240)]);
    expect(s).toMatchObject({ status: 'insufficient', reason: 'noValidInterval', excludedIntervals: 1, avgLPer100: null });
    expect(fuelDataGap(s, []).implausible).toBe(true);
  });
  it('no records → clear reason, zero totals, no fabricated numbers', () => {
    expect(computeFuelStats([])).toMatchObject({ status: 'insufficient', reason: 'noRecords', avgLPer100: null, costPerKm: null, avgPricePerLiter: null, totalSpent: 0 });
  });
  it('input order does not matter', () => {
    const a = [rec(1000, 10, 120), rec(1300, 12, 144), rec(1600, 11, 132)];
    expect(computeFuelStats([...a].reverse())).toEqual(computeFuelStats(a));
  });
});

describe('range estimate', () => {
  const recs = [rec(1000, 10, 120), rec(1300, 12, 144), rec(1600, 12, 144)];
  const stats = computeFuelStats(recs);
  const base = { tankCapacityL: 14, declaredLPer100: null, records: recs, stats };
  it('subtracts consumption since the last full fill, adds later partial fills', () => {
    const r = estimateRange({ ...base, currentMileage: 1800 });
    expect(r.status).toBe('ok');
    expect(r.kmSinceFullFill).toBe(200);
    const p = [...recs, rec(1700, 3, 36, { isFullTank: false })];
    const r2 = estimateRange({ ...base, records: p, stats: computeFuelStats(p), currentMileage: 1800 });
    expect(r2.remainingLiters!).toBeGreaterThan(r.remainingLiters!);
  });
  it('explains why it is unavailable', () => {
    expect(estimateRange({ ...base, tankCapacityL: null, currentMileage: 1800 }).reason).toBe('noTank');
    expect(estimateRange({ ...base, records: [rec(1, 1, 1, { isFullTank: false })], currentMileage: 1800 }).reason).toBe('noFullFill');
  });
  it('never exceeds the tank and never goes below zero', () => {
    expect(estimateRange({ ...base, currentMileage: 1600 }).remainingLiters).toBe(14);
    const far = estimateRange({ ...base, currentMileage: 9000 });
    expect(far.remainingLiters).toBe(0);
    expect(far.stale).toBe(true);
  });
});

describe('conflicts with other entries', () => {
  const others = [rec(1000, 10, 100, { filledOn: '2026-06-01' }), rec(2000, 10, 100, { filledOn: '2026-07-01' })];
  it('future date', () => expect(findFuelConflict({ filledOn: '2026-12-08', odometer: 3000 }, others, TODAY)?.conflict).toBe('futureDate'));
  it('today is allowed', () => expect(findFuelConflict({ filledOn: TODAY, odometer: 3000 }, others, TODAY)).toBeNull());
  it('duplicate odometer', () => expect(findFuelConflict({ filledOn: '2026-08-01', odometer: 2000 }, others, TODAY)).toMatchObject({ conflict: 'duplicateOdometer', other: others[1] }));
  it('odometer lower than an earlier fill', () => expect(findFuelConflict({ filledOn: '2026-08-01', odometer: 1500 }, others, TODAY)?.conflict).toBe('odometerTooLow'));
  it('odometer higher than a later fill', () => expect(findFuelConflict({ filledOn: '2026-06-15', odometer: 2500 }, others, TODAY)?.conflict).toBe('odometerTooHigh'));
  it('a fill squeezed in between in the right order is fine', () => expect(findFuelConflict({ filledOn: '2026-06-15', odometer: 1500 }, others, TODAY)).toBeNull());
  it('same-day fills only need distinct odometers', () => expect(findFuelConflict({ filledOn: '2026-06-01', odometer: 1100 }, others, TODAY)).toBeNull());
  it('flags existing inconsistent data defensively', () => {
    const bad = [rec(1000, 1, 1, { filledOn: '2026-06-10' }), rec(1500, 1, 1, { filledOn: '2026-06-01' })];
    expect(findInconsistentFills(bad).map((r) => r.odometer)).toEqual([1500]);
    expect(findInconsistentFills(others)).toEqual([]);
  });
});

describe('filters, spending, trends', () => {
  const recs = [
    rec(1000, 10, 100, { filledOn: '2026-12-02', station: 'Afriquia' }),
    rec(900, 5, 55, { filledOn: '2026-11-20', isFullTank: false, notes: 'Voyage à Fès' }),
    rec(700, 10, 110, { filledOn: '2026-10-05', station: 'Total Énergies' }),
    rec(500, 10, 120, { filledOn: '2026-03-01' }),
  ];
  it('search is accent/case-insensitive and covers station, notes, date and odometer', () => {
    const f = (query: string) => filterFuel(recs, { ...NO_FUEL_FILTERS, query }, TODAY).length;
    expect(f('total energies')).toBe(1);
    expect(f('fes')).toBe(1);
    expect(f('02/12/2026')).toBe(1);
    expect(f('2026-11')).toBe(1);
    expect(f('700')).toBe(1);
    expect(f('zzz')).toBe(0);
  });
  it('full / partial and period filters combine', () => {
    expect(filterFuel(recs, { ...NO_FUEL_FILTERS, fill: 'partial' }, TODAY)).toHaveLength(1);
    expect(filterFuel(recs, { ...NO_FUEL_FILTERS, fill: 'full' }, TODAY)).toHaveLength(3);
    expect(filterFuel(recs, { ...NO_FUEL_FILTERS, period: 'month' }, TODAY)).toHaveLength(1);
    expect(filterFuel(recs, { ...NO_FUEL_FILTERS, period: '3months' }, TODAY)).toHaveLength(3);
    expect(filterFuel(recs, { ...NO_FUEL_FILTERS, period: 'year', fill: 'full' }, TODAY)).toHaveLength(3);
    expect(filterFuel(recs, { ...NO_FUEL_FILTERS, from: '2026-10-01', to: '2026-11-30' }, TODAY)).toHaveLength(2);
  });
  it('spending over a period and per month (empty months kept)', () => {
    expect(summarizeFuelPeriod(recs, 'month', TODAY)).toEqual({ fills: 1, liters: 10, spent: 100, avgPricePerLiter: 10 });
    expect(summarizeFuelPeriod(recs, 'all', TODAY)).toMatchObject({ fills: 4, spent: 385, liters: 35 });
    expect(summarizeFuelPeriod([], 'all', TODAY)).toEqual({ fills: 0, liters: 0, spent: 0, avgPricePerLiter: null });
    const months = fuelByMonth(recs, TODAY, 3);
    expect(months.map((m) => [m.key, m.spent])).toEqual([['2026-10', 110], ['2026-11', 55], ['2026-12', 100]]);
    expect(fuelByMonth(recs, '2026-02-10', 3).map((m) => m.key)).toEqual(['2025-12', '2026-01', '2026-02']); // crosses a year
  });
  it('sorts newest first by date then time then odometer', () => {
    const s = sortFuel([rec(1, 1, 1, { filledOn: '2026-01-01', filledTime: '08:00' }), rec(2, 1, 1, { filledOn: '2026-01-01', filledTime: '18:00' }), rec(3, 1, 1, { filledOn: '2026-02-01' })]);
    expect(s.map((r) => r.odometer)).toEqual([3, 2, 1]);
  });
  it('consumption trend needs three intervals, then compares recent to earlier', () => {
    const mk = (l: number[]) => computeFuelStats(l.reduce<FuelRecord[]>((acc, lit, i) => [...acc, rec(1000 + i * 200, lit, lit * 12)], []));
    expect(consumptionTrend(mk([10, 10, 10]))).toBeNull(); // only 2 intervals
    expect(consumptionTrend(mk([10, 10, 10, 10]))?.direction).toBe('stable');
    expect(consumptionTrend(mk([10, 10, 10, 14, 14]))).toMatchObject({ direction: 'up', deltaPct: 40 });
    expect(consumptionTrend(mk([10, 14, 14, 10, 10]))?.direction).toBe('down');
  });
  it('price trend needs three priced fills', () => {
    expect(priceTrend(recs.slice(0, 2))).toBeNull();
    expect(priceTrend(recs)?.latest).toBe(10);
  });
});

describe('expense mirror check', () => {
  const r1 = rec(1000, 10, 100, { filledOn: '2026-06-01' });
  const r2 = rec(1100, 10, 120, { filledOn: '2026-06-02' });
  const e = (r: FuelRecord, o: Partial<Expense> = {}): Expense => ({ id: `e-${r.id}`, motorcycleId: 'm', category: 'fuel', amount: r.totalPrice, spentOn: r.filledOn, description: null, sourceTable: 'fuel_records', sourceId: r.id, ...o });
  it('is ok when every record has exactly one matching expense', () => expect(checkFuelExpenseSync([r1, r2], [e(r1), e(r2)]).ok).toBe(true));
  it('finds missing, orphan, mismatched and duplicated mirrors', () => {
    const d = checkFuelExpenseSync([r1, r2], [e(r1, { amount: 1 }), e(r1, { id: 'dup' }), { ...e(r2), sourceId: 'gone' }]);
    expect(d.ok).toBe(false);
    expect(d.missing.map((r) => r.id)).toEqual([r2.id]);
    expect(d.orphans).toHaveLength(1);
    expect(d.duplicates).toHaveLength(1);
    const m = checkFuelExpenseSync([r1], [e(r1, { amount: 99 })]);
    expect(m.mismatched).toHaveLength(1);
    expect(checkFuelExpenseSync([r1], [e(r1, { spentOn: '2026-06-09' })]).mismatched).toHaveLength(1);
  });
  it('manual (non-fuel) expenses are never treated as drift', () => {
    expect(checkFuelExpenseSync([r1], [e(r1), { ...e(r1), id: 'x', sourceTable: null, sourceId: null }]).ok).toBe(true);
  });
});

/* ---------------------------------------------------------------- repository + service (demo backend mirrors the DB) */

const NOW = new Date(2026, 11, 7, 12);
const input = (o: Partial<FuelInput> = {}): FuelInput => ({
  motorcycleId: 'moto-001', filledOn: '2026-12-06', filledTime: '09:30', odometer: 99_000, liters: 8.5, totalPrice: 102, isFullTank: true,
  station: 'Afriquia', notes: null, receiptPath: null, ...o,
});
const fuelExpenses = async (repo: DemoRepository, id: string) => (await repo.listExpenses()).filter((e) => e.sourceTable === 'fuel_records' && e.sourceId === id);
const code = async (p: Promise<unknown>) => p.then(() => 'ok', (e: unknown) => (e as RepoError).code);

describe('fuel CRUD on the demo backend (mirrors the database)', () => {
  let repo: DemoRepository;
  beforeEach(() => { repo = new DemoRepository(NOW, 0); });

  it('creates a record with computed price per litre, a mirrored expense and a bumped odometer', async () => {
    const { record } = await saveFuel(repo, { input: input() });
    expect(record.pricePerLiter).toBe(12);
    expect(record.filledTime).toBe('09:30');
    expect((await fuelExpenses(repo, record.id))).toMatchObject([{ category: 'fuel', amount: 102, spentOn: '2026-12-06', description: 'Afriquia' }]);
    expect((await repo.listMotorcycles()).find((m) => m.id === 'moto-001')!.currentMileage).toBe(99_000);
  });
  it('is isolated per motorcycle', async () => {
    const before2 = (await repo.listFuel('moto-002')).length;
    await saveFuel(repo, { input: input() });
    expect((await repo.listFuel('moto-002')).length).toBe(before2);
    expect(await code(repo.createFuel(input({ motorcycleId: 'nope' })))).toBe('invalid_data');
  });
  it('edit updates the same expense; no duplicates appear', async () => {
    const { record } = await saveFuel(repo, { input: input() });
    const { record: edited } = await saveFuel(repo, { existing: record, input: input({ totalPrice: 110.5, liters: 9, filledOn: '2026-12-05', station: 'Total' }) });
    expect(edited.pricePerLiter).toBe(12.278);
    const list = await fuelExpenses(repo, record.id);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ amount: 110.5, spentOn: '2026-12-05', description: 'Total' });
  });
  it('delete removes the record and its expense', async () => {
    const { record } = await saveFuel(repo, { input: input() });
    await deleteFuel(repo, record);
    expect((await repo.listFuel('moto-001')).some((r) => r.id === record.id)).toBe(false);
    expect(await fuelExpenses(repo, record.id)).toHaveLength(0);
    expect(await code(repo.deleteFuel(record.id))).toBe('not_found');
  });
  it('free fuel (0 DH) still mirrors exactly one expense', async () => {
    const { record } = await saveFuel(repo, { input: input({ totalPrice: 0 }) });
    expect(await fuelExpenses(repo, record.id)).toMatchObject([{ amount: 0 }]);
  });
  it('rejects invalid values the way the database CHECKs would', async () => {
    expect(await code(repo.createFuel(input({ liters: 0 })))).toBe('invalid_data');
    expect(await code(repo.createFuel(input({ liters: -2 })))).toBe('invalid_data');
    expect(await code(repo.createFuel(input({ totalPrice: -1 })))).toBe('invalid_data');
    expect(await code(repo.createFuel(input({ odometer: -1 })))).toBe('invalid_data');
    expect(await code(repo.createFuel(input({ odometer: 1.5 })))).toBe('invalid_data');
    expect(await code(repo.createFuel(input({ filledTime: '25:00' })))).toBe('invalid_data');
    expect(await code(repo.createFuel(input({ station: 'x'.repeat(81) })))).toBe('invalid_data');
  });
  it('rejects duplicates, future dates and odometer/date contradictions', async () => {
    const last = (await repo.listFuel('moto-001')).sort((a, b) => b.odometer - a.odometer)[0];
    expect(await code(repo.createFuel(input({ odometer: last.odometer, filledOn: '2026-12-06' })))).toBe('fuel_duplicate_odometer');
    expect(await code(repo.createFuel(input({ filledOn: '2026-12-20', odometer: 150_000 })))).toBe('fuel_future_date');
    expect(await code(repo.createFuel(input({ filledOn: '2026-12-06', odometer: last.odometer - 5_000 })))).toBe('fuel_odometer_order');
    expect(await code(repo.createFuel(input({ filledOn: '2020-01-01', odometer: last.odometer + 10 })))).toBe('fuel_odometer_order');
    const { record } = await saveFuel(repo, { input: input() });
    expect(await code(repo.updateFuel(record.id, { odometer: 5 }))).toBe('fuel_odometer_order');
    expect(await code(repo.updateFuel(record.id, { liters: 8 }))).toBe('ok');
  });
  it('a record can be edited without conflicting with itself', async () => {
    const { record } = await saveFuel(repo, { input: input() });
    expect(await code(repo.updateFuel(record.id, { odometer: record.odometer, filledOn: record.filledOn }))).toBe('ok');
  });
});

describe('expense synchronisation: failure and recovery', () => {
  let repo: DemoRepository;
  beforeEach(() => { repo = new DemoRepository(NOW, 0); });

  it('a failed expense sync rolls the whole create back; retrying produces exactly one record and one expense', async () => {
    const records = (await repo.listFuel('moto-001')).length;
    const expenses = (await repo.listExpenses()).length;
    const mileage = (await repo.listMotorcycles()).find((m) => m.id === 'moto-001')!.currentMileage;
    repo.failExpenseSyncNext = 1;
    await expect(saveFuel(repo, { input: input() })).rejects.toBeInstanceOf(RepoError);
    expect((await repo.listFuel('moto-001')).length).toBe(records);
    expect((await repo.listExpenses()).length).toBe(expenses);
    expect((await repo.listMotorcycles()).find((m) => m.id === 'moto-001')!.currentMileage).toBe(mileage);

    const { record } = await saveFuel(repo, { input: input() });
    expect((await repo.listFuel('moto-001')).length).toBe(records + 1);
    expect(await fuelExpenses(repo, record.id)).toHaveLength(1);
    expect((await repo.listExpenses()).length).toBe(expenses + 1);
  });
  it('a failed edit leaves the old record AND old expense untouched', async () => {
    const { record } = await saveFuel(repo, { input: input() });
    repo.failExpenseSyncNext = 1;
    await expect(saveFuel(repo, { existing: record, input: input({ totalPrice: 500 }) })).rejects.toBeInstanceOf(RepoError);
    expect((await repo.listFuel('moto-001')).find((r) => r.id === record.id)!.totalPrice).toBe(102);
    expect(await fuelExpenses(repo, record.id)).toMatchObject([{ amount: 102 }]);
  });
  it('a network failure before anything is written changes nothing; retry succeeds', async () => {
    const expenses = (await repo.listExpenses()).length;
    repo.failNext = 1;
    expect(await code(saveFuel(repo, { input: input() }))).toBe('network');
    expect((await repo.listExpenses()).length).toBe(expenses);
    await saveFuel(repo, { input: input() });
    expect((await repo.listExpenses()).length).toBe(expenses + 1);
  });
  it('seeded data starts consistent: one expense per fuel record', async () => {
    for (const id of ['moto-001', 'moto-002']) {
      const drift = checkFuelExpenseSync(await repo.listFuel(id), (await repo.listExpenses()).filter((e) => e.motorcycleId === id));
      expect(drift.ok).toBe(true);
    }
  });
  it('detects drift (e.g. a lost mirrored expense) and repairs it without duplicating', async () => {
    const { record } = await saveFuel(repo, { input: input() });
    // simulate drift: the mirrored expense vanished (partial failure on another device, manual change, ...)
    (repo as unknown as { db: { expenses: Expense[] } }).db.expenses = (await repo.listExpenses()).filter((e) => e.sourceId !== record.id);
    const check = await checkFuelResync(repo, 'moto-001');
    expect(check.ok).toBe(false);
    expect(check.missing.map((r) => r.id)).toContain(record.id);

    const fixed = await resyncFuelExpenses(repo, 'moto-001');
    expect(fixed.repaired).toBeGreaterThanOrEqual(1);
    expect(await fuelExpenses(repo, record.id)).toHaveLength(1);
    expect((await checkFuelResync(repo, 'moto-001')).ok).toBe(true);
    expect((await resyncFuelExpenses(repo, 'moto-001')).repaired).toBe(0); // idempotent
    expect(await fuelExpenses(repo, record.id)).toHaveLength(1);
  });
  it('a failed repair is reported and can be retried', async () => {
    const { record } = await saveFuel(repo, { input: input() });
    (repo as unknown as { db: { expenses: Expense[] } }).db.expenses = (await repo.listExpenses()).filter((e) => e.sourceId !== record.id);
    repo.failNext = 3; // list calls consume failures first
    await expect(resyncFuelExpenses(repo, 'moto-001')).rejects.toBeInstanceOf(RepoError);
    repo.failNext = 0;
    expect((await resyncFuelExpenses(repo, 'moto-001')).repaired).toBeGreaterThanOrEqual(1);
    expect(await fuelExpenses(repo, record.id)).toHaveLength(1);
  });
  it('expense totals equal the sum of fuel records after a series of operations', async () => {
    const a = (await saveFuel(repo, { input: input() })).record;
    const b = (await saveFuel(repo, { input: input({ odometer: 99_300, filledOn: '2026-12-07', totalPrice: 130 }) })).record;
    await saveFuel(repo, { existing: a, input: input({ totalPrice: 90 }) });
    await deleteFuel(repo, b);
    const fuel = await repo.listFuel('moto-001');
    const exp = (await repo.listExpenses()).filter((e) => e.motorcycleId === 'moto-001' && e.sourceTable === 'fuel_records');
    expect(Math.round(exp.reduce((s, e) => s + e.amount, 0) * 100)).toBe(Math.round(fuel.reduce((s, r) => s + r.totalPrice, 0) * 100));
    expect(exp).toHaveLength(fuel.length);
  });
});
