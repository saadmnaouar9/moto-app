import { DemoRepository } from '@/data/demo/demoRepository';
import { RepoError } from '@/data/repository';
import {
  averageMonthly, expensesToCsv, filterExpenses, findExpenseIssue, isAutomatic, isFilteringExpenses, monthlyTotals, NO_EXPENSE_FILTERS, periodRange, sortExpenses, summarizePeriod,
} from '@/domain/expenses';
import type { Expense, ExpenseInput } from '@/domain/types';
import { saveExpense } from '@/features/expenses/service';

const TODAY = '2026-12-08';
const e = (o: Partial<Expense> & Pick<Expense, 'id'>): Expense => ({ motorcycleId: 'm1', category: 'insurance', amount: 100, spentOn: '2026-12-01', description: null, sourceTable: null, sourceId: null, ...o });

describe('findExpenseIssue (manual expense rules, same as migration 0009)', () => {
  const ok = { category: 'insurance', amount: 100, spentOn: '2026-12-01', description: 'x' } as const;
  it('accepts a normal expense and tomorrow (device/server clock skew)', () => {
    expect(findExpenseIssue(ok, TODAY)).toBeNull();
    expect(findExpenseIssue({ ...ok, spentOn: '2026-12-09' }, TODAY)).toBeNull();
  });
  it.each([
    [{ category: 'fuel' as const }, 'categoryReserved'], [{ category: 'maintenance' as const }, 'categoryReserved'],
    [{ amount: 0 }, 'amountPositive'], [{ amount: -3 }, 'amountPositive'], [{ amount: Number.NaN }, 'amount'], [{ amount: 1e9 }, 'amountMax'],
    [{ spentOn: '2026-12-10' }, 'dateFuture'], [{ spentOn: '12/01/2026' }, 'date'], [{ description: 'x'.repeat(201) }, 'description'],
  ])('rejects %j as %s', (patch, issue) => expect(findExpenseIssue({ ...ok, ...patch } as never, TODAY)).toBe(issue));
  it('accessories is a valid manual category', () => expect(findExpenseIssue({ ...ok, category: 'accessories' }, TODAY)).toBeNull());
});

describe('filters', () => {
  const list = [
    e({ id: 'a', category: 'insurance', amount: 1200, spentOn: '2026-11-15', description: 'Assurance annuelle' }),
    e({ id: 'b', category: 'fuel', amount: 96, spentOn: '2026-12-02', sourceTable: 'fuel_records', sourceId: 'f1', description: 'Afriquia' }),
    e({ id: 'c', category: 'accessories', amount: 350.5, spentOn: '2026-12-05', description: 'Top case', motorcycleId: 'm2' }),
    e({ id: 'd', category: 'other', amount: 120, spentOn: '2026-10-20', description: 'Parking mensuel', motorcycleId: null }),
  ];
  const ids = (f: Partial<typeof NO_EXPENSE_FILTERS>) => filterExpenses(list, { ...NO_EXPENSE_FILTERS, ...f }).map((x) => x.id).sort();
  it('no filter returns everything and is not "filtering"', () => { expect(ids({})).toEqual(['a', 'b', 'c', 'd']); expect(isFilteringExpenses(NO_EXPENSE_FILTERS)).toBe(false); });
  it('by category (multi-select)', () => expect(ids({ categories: ['insurance', 'other'] })).toEqual(['a', 'd']));
  it('by motorcycle, including "no motorcycle"', () => { expect(ids({ motorcycleId: 'm2' })).toEqual(['c']); expect(ids({ motorcycleId: 'none' })).toEqual(['d']); });
  it('by inclusive date range', () => { expect(ids({ from: '2026-12-02', to: '2026-12-05' })).toEqual(['b', 'c']); expect(ids({ from: '2026-12-06' })).toEqual([]); });
  it('by amount range (inclusive)', () => expect(ids({ minAmount: 120, maxAmount: 350.5 })).toEqual(['c', 'd']));
  it('by source: automatic vs manual', () => { expect(ids({ source: 'automatic' })).toEqual(['b']); expect(ids({ source: 'manual' })).toEqual(['a', 'c', 'd']); });
  it('search is accent/case-insensitive and covers description, category label, date and amount', () => {
    expect(ids({ query: 'assurance' })).toEqual(['a']);
    expect(ids({ query: 'TOP CASE' })).toEqual(['c']);
    expect(ids({ query: '05/12/2026' })).toEqual(['c']);
    expect(ids({ query: '350,5' })).toEqual(['c']);
    expect(filterExpenses(list, { ...NO_EXPENSE_FILTERS, query: 'carburant' }, (c) => (c === 'fuel' ? 'Carburant' : c)).map((x) => x.id)).toEqual(['b']);
  });
  it('combines filters (AND)', () => expect(ids({ categories: ['accessories'], source: 'automatic' })).toEqual([]));
});

describe('summaries', () => {
  const list = [
    e({ id: '1', category: 'fuel', amount: 100, spentOn: '2026-12-02', sourceTable: 'fuel_records', sourceId: 'f1' }),
    e({ id: '2', category: 'maintenance', amount: 300, spentOn: '2026-12-03', sourceTable: 'maintenance_records', sourceId: 'm1' }),
    e({ id: '3', category: 'insurance', amount: 600, spentOn: '2026-12-04' }),
    e({ id: '4', category: 'equipment', amount: 200, spentOn: '2026-11-04' }),
    e({ id: '5', category: 'other', amount: 50, spentOn: '2025-12-20' }),
    e({ id: '6', category: 'other', amount: 80, spentOn: '2026-12-20' }), // later than today: not counted yet
  ];
  it('month: total, count, average, biggest, automatic vs manual and category breakdown', () => {
    const s = summarizePeriod(list, 'month', TODAY);
    expect(s).toMatchObject({ total: 1000, count: 3, average: 333.33, automaticTotal: 400, manualTotal: 600 });
    expect(s.biggest?.id).toBe('3');
    expect(s.byCategory.map((c) => [c.category, c.amount])).toEqual([['insurance', 600], ['maintenance', 300], ['fuel', 100]]);
    expect(s.byCategory.reduce((t, c) => t + c.share, 0)).toBeCloseTo(1, 10);
  });
  it('year and all-time', () => {
    expect(summarizePeriod(list, 'year', TODAY).total).toBe(1200);
    expect(summarizePeriod(list, 'all', TODAY)).toMatchObject({ total: 1250, count: 5 });
  });
  it('empty period never invents numbers', () => expect(summarizePeriod([], 'month', TODAY)).toMatchObject({ total: 0, count: 0, average: null, biggest: null, byCategory: [], deltaPct: null }));
  it('month delta compares with the same days of last month', () => {
    const l = [e({ id: 'a', amount: 200, spentOn: '2026-11-03' }), e({ id: 'b', amount: 900, spentOn: '2026-11-25' }), e({ id: 'c', amount: 300, spentOn: '2026-12-03' })];
    expect(summarizePeriod(l, 'month', TODAY).deltaPct).toBe(50); // 300 vs 200 (the 25th is after day 8)
  });
  it('periodRange boundaries', () => { expect(periodRange('month', TODAY)).toEqual({ from: '2026-12-01', to: TODAY }); expect(periodRange('year', TODAY).from).toBe('2026-01-01'); expect(periodRange('all', TODAY).from).toBeNull(); });
  it('monthlyTotals: 6 consecutive months, empty months are 0, across a year boundary', () => {
    const m = monthlyTotals(list, '2026-02-10', 6);
    expect(m.map((x) => x.key)).toEqual(['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02']);
    expect(m.find((x) => x.key === '2025-12')?.total).toBe(50);
    expect(monthlyTotals(list, TODAY, 3).map((x) => x.total)).toEqual([0, 200, 1080]);
  });
  it('averageMonthly ignores the running month and empty months', () => {
    expect(averageMonthly([{ key: 'a', total: 100 }, { key: 'b', total: 0 }, { key: 'c', total: 300 }, { key: 'd', total: 999 }])).toBe(200);
    expect(averageMonthly([{ key: 'a', total: 0 }, { key: 'b', total: 50 }])).toBeNull();
  });
  it('sortExpenses: newest first, stable by id', () => expect(sortExpenses(list).map((x) => x.id)).toEqual(['6', '3', '2', '1', '4', '5']));
});

describe('CSV export', () => {
  const o = { header: { date: 'Date', category: 'Cat', amount: 'Amt', description: 'Desc', motorcycle: 'Moto', type: 'Type' }, categoryLabel: (c: string) => c.toUpperCase(), motorcycleLabel: (id: string | null) => id ?? '', typeLabel: (a: boolean) => (a ? 'auto' : 'manual') };
  it('has a BOM, CRLF rows, 2-decimals, escaping and neutralises formula injection', () => {
    const csv = expensesToCsv([e({ id: '1', amount: 10, description: '=HYPERLINK("x")' }), e({ id: '2', amount: 5.5, description: 'a, "b"', spentOn: '2026-12-02', sourceTable: 'fuel_records', sourceId: 'x' })], o);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const rows = csv.split('\r\n');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toBe('2026-12-02,INSURANCE,5.50,"a, ""b""",m1,auto');
    expect(rows[2]).toContain("'=HYPERLINK");
  });
  it('empty list still has the header', () => expect(expensesToCsv([], o).split('\r\n')).toHaveLength(1));
});

describe('demo repository: manual expense CRUD and the automatic guard', () => {
  const repo = () => new DemoRepository(new Date(TODAY + 'T12:00:00'), 0);
  const input = (p: Partial<ExpenseInput> = {}): ExpenseInput => ({ motorcycleId: 'moto-001', category: 'accessories', amount: 250, spentOn: '2026-12-01', description: 'Top case', ...p });
  const code = async (p: Promise<unknown>) => ((await p.then(() => null, (x) => x)) as RepoError | null)?.code;

  it('creates, edits and deletes a manual expense and keeps the others untouched', async () => {
    const r = repo();
    const before = (await r.listExpenses()).length;
    const created = await r.createExpense(input());
    expect(isAutomatic(created)).toBe(false);
    expect((await r.listExpenses()).length).toBe(before + 1);
    const edited = await r.updateExpense(created.id, { amount: 300, category: 'equipment', motorcycleId: null });
    expect(edited).toMatchObject({ amount: 300, category: 'equipment', motorcycleId: null, spentOn: '2026-12-01' });
    await r.deleteExpense(created.id);
    expect((await r.listExpenses()).length).toBe(before);
    expect(await code(r.deleteExpense(created.id))).toBe('not_found');
  });
  it('rejects what the database would reject', async () => {
    const r = repo();
    expect(await code(r.createExpense(input({ category: 'fuel' })))).toBe('expense_category_reserved');
    expect(await code(r.createExpense(input({ category: 'maintenance' })))).toBe('expense_category_reserved');
    expect(await code(r.createExpense(input({ amount: 0 })))).toBe('invalid_data');
    expect(await code(r.createExpense(input({ spentOn: '2027-01-20' })))).toBe('expense_future_date');
    expect(await code(r.createExpense(input({ motorcycleId: 'nope' })))).toBe('invalid_data');
    expect(await code(r.createExpense(input({ category: 'tyres' as never })))).toBe('invalid_data');
  });
  it('automatic expenses cannot be edited or deleted directly, and are not duplicated by the service layer', async () => {
    const r = repo();
    const auto = (await r.listExpenses()).find((x) => x.sourceTable === 'fuel_records')!;
    expect(await code(r.updateExpense(auto.id, { amount: 1 }))).toBe('expense_automatic');
    expect(await code(r.deleteExpense(auto.id))).toBe('expense_automatic');
    expect(await code(saveExpense(r, { existing: auto, input: input() }))).toBe('expense_automatic');
    expect((await r.listExpenses()).find((x) => x.id === auto.id)).toEqual(auto);
  });
  it('totals follow the source records: edit and delete a fill / a service', async () => {
    const r = repo();
    const total = async () => summarizePeriod(await r.listExpenses(), 'all', TODAY).total;
    const t0 = await total();
    const fill = await r.createFuel({ motorcycleId: 'moto-001', filledOn: TODAY, filledTime: null, odometer: 99_000, liters: 10, totalPrice: 120, isFullTank: true, station: null, notes: null, receiptPath: null });
    expect(await total()).toBeCloseTo(t0 + 120, 2);
    expect((await r.listExpenses()).filter((x) => x.sourceId === fill.id)).toHaveLength(1);
    await r.updateFuel(fill.id, { totalPrice: 150 });
    expect(await total()).toBeCloseTo(t0 + 150, 2);
    expect((await r.listExpenses()).filter((x) => x.sourceId === fill.id)).toHaveLength(1); // still one: never duplicated
    await r.deleteFuel(fill.id);
    expect(await total()).toBeCloseTo(t0, 2);
    const svc = await r.createMaintenance({ motorcycleId: 'moto-001', serviceType: 'oil_change', title: 'Vidange', performedOn: '2026-12-06', mileage: 99_100, cost: 400, provider: null, notes: null, receiptPath: null, scheduleId: null, nextDueMileage: null, nextDueOn: null } as never);
    expect(await total()).toBeCloseTo(t0 + 400, 2);
    await r.deleteMaintenance(svc.id);
    expect(await total()).toBeCloseTo(t0, 2);
  });
  it('deleting a motorcycle removes its expenses', async () => {
    const r = repo();
    await r.deleteMotorcycle('moto-001');
    expect((await r.listExpenses()).some((x) => x.motorcycleId === 'moto-001')).toBe(false);
  });
});
