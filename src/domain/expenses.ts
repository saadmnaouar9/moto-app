import { addDays } from './dates';
import { AUTOMATIC_ONLY_CATEGORIES, EXPENSE_CATEGORIES, type Expense, type ExpenseCategory, type ExpenseInput } from './types';

export const monthKey = (iso: string) => iso.slice(0, 7);

export function previousMonthKey(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

export interface CategoryShare { category: ExpenseCategory; amount: number; share: number }

export interface MonthSummary {
  monthKey: string;
  total: number;
  /** Previous month's spend over the same day range (1..today's day). */
  previousTotal: number;
  /** Percentage change vs the SAME DAYS of the previous month (month-to-date), so the 3rd of the month is not
   *  compared against a full month. Null when there is no previous spend to compare with. */
  deltaPct: number | null;
  count: number;
  byCategory: CategoryShare[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Spending of one motorcycle for the month containing `todayIso`. */
export function summarizeMonth(expenses: readonly Expense[], motorcycleId: string, todayIso: string): MonthSummary {
  const key = monthKey(todayIso);
  const prev = previousMonthKey(key);
  const mine = expenses.filter((e) => e.motorcycleId === motorcycleId);
  const current = mine.filter((e) => monthKey(e.spentOn) === key);
  const total = r2(current.reduce((s, e) => s + e.amount, 0));
  const dayOfMonth = Number(todayIso.slice(8, 10));
  const previousTotal = r2(mine.filter((e) => monthKey(e.spentOn) === prev && Number(e.spentOn.slice(8, 10)) <= dayOfMonth).reduce((s, e) => s + e.amount, 0));
  const sums = new Map<ExpenseCategory, number>();
  for (const e of current) sums.set(e.category, (sums.get(e.category) ?? 0) + e.amount);
  const byCategory = [...sums.entries()]
    .map(([category, amount]) => ({ category, amount: r2(amount), share: total > 0 ? amount / total : 0 }))
    .sort((a, b) => b.amount - a.amount);
  return {
    monthKey: key, total, previousTotal, count: current.length, byCategory,
    deltaPct: previousTotal > 0 ? Math.round(((total - previousTotal) / previousTotal) * 100) : null,
  };
}

/* ================================================================== Phase 7: manual expenses, filters, statistics, CSV */


export const EXPENSE_LIMITS = { maxAmount: 99_999_999.99, maxDescription: 200 } as const;

/** An automatic expense is a mirror of a fuel / maintenance record: it is edited or deleted only through that record. */
export const isAutomatic = (e: Pick<Expense, 'sourceTable'>) => e.sourceTable !== null;

export type ExpenseIssue = 'amount' | 'amountPositive' | 'amountMax' | 'date' | 'dateFuture' | 'description' | 'categoryReserved' | 'category';

/** Same rules as migration 0009 for MANUAL expenses (shared by the form and the demo backend). */
export function findExpenseIssue(i: Pick<ExpenseInput, 'category' | 'amount' | 'spentOn' | 'description'>, todayIso: string): ExpenseIssue | null {
  if (!EXPENSE_CATEGORIES.includes(i.category)) return 'category';
  if (AUTOMATIC_ONLY_CATEGORIES.includes(i.category)) return 'categoryReserved';
  if (!Number.isFinite(i.amount)) return 'amount';
  if (!(i.amount > 0)) return 'amountPositive';
  if (i.amount > EXPENSE_LIMITS.maxAmount) return 'amountMax';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.spentOn)) return 'date';
  if (i.spentOn > addDays(todayIso, 1)) return 'dateFuture';
  if (i.description != null && i.description.length > EXPENSE_LIMITS.maxDescription) return 'description';
  return null;
}

export function sortExpenses<T extends Pick<Expense, 'spentOn' | 'id'>>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => b.spentOn.localeCompare(a.spentOn) || b.id.localeCompare(a.id));
}

export type ExpenseSource = 'all' | 'automatic' | 'manual';
export interface ExpenseFilters {
  query: string;
  /** Empty = every category. */
  categories: readonly ExpenseCategory[];
  /** null = every motorcycle. `'none'` = expenses not tied to a motorcycle. */
  motorcycleId: string | null;
  from: string | null;
  to: string | null;
  minAmount: number | null;
  maxAmount: number | null;
  source: ExpenseSource;
}
export const NO_EXPENSE_FILTERS: ExpenseFilters = { query: '', categories: [], motorcycleId: null, from: null, to: null, minAmount: null, maxAmount: null, source: 'all' };
export const isFilteringExpenses = (f: ExpenseFilters) =>
  f.query.trim() !== '' || f.categories.length > 0 || f.motorcycleId !== null || !!f.from || !!f.to || f.minAmount !== null || f.maxAmount !== null || f.source !== 'all';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Search covers the description, the localized category label, the date and the amount. */
export function filterExpenses(list: readonly Expense[], f: ExpenseFilters, categoryLabel: (c: ExpenseCategory) => string = (c) => c): Expense[] {
  const q = norm(f.query.trim());
  return list.filter((e) => {
    if (f.categories.length > 0 && !f.categories.includes(e.category)) return false;
    if (f.motorcycleId === 'none' ? e.motorcycleId !== null : f.motorcycleId !== null && e.motorcycleId !== f.motorcycleId) return false;
    if (f.from && e.spentOn < f.from) return false;
    if (f.to && e.spentOn > f.to) return false;
    if (f.minAmount !== null && e.amount < f.minAmount) return false;
    if (f.maxAmount !== null && e.amount > f.maxAmount) return false;
    if (f.source === 'automatic' && !isAutomatic(e)) return false;
    if (f.source === 'manual' && isAutomatic(e)) return false;
    if (q) {
      const [y, m, d] = e.spentOn.split('-');
      const hay = norm([e.description ?? '', categoryLabel(e.category), e.spentOn, `${d}/${m}/${y}`, String(e.amount), String(e.amount).replace('.', ',')].join(' '));
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export type ExpensePeriod = 'month' | 'year' | 'all';
export interface PeriodSummary {
  period: ExpensePeriod;
  total: number;
  count: number;
  average: number | null;
  /** Largest single expense, or null when empty. */
  biggest: Expense | null;
  automaticTotal: number;
  manualTotal: number;
  byCategory: CategoryShare[];
  /** Month-to-date vs the same days of the previous month, only for 'month'. */
  deltaPct: number | null;
}

export const periodRange = (period: ExpensePeriod, todayIso: string): { from: string | null; to: string } => ({
  from: period === 'month' ? `${todayIso.slice(0, 7)}-01` : period === 'year' ? `${todayIso.slice(0, 4)}-01-01` : null,
  to: todayIso,
});

/** Totals for a period over the given expenses (already narrowed to a motorcycle if wanted). Never invents data. */
export function summarizePeriod(expenses: readonly Expense[], period: ExpensePeriod, todayIso: string): PeriodSummary {
  const { from } = periodRange(period, todayIso);
  const inRange = expenses.filter((e) => (!from || e.spentOn >= from) && e.spentOn <= todayIso);
  const total = r2(inRange.reduce((s, e) => s + e.amount, 0));
  const sums = new Map<ExpenseCategory, number>();
  for (const e of inRange) sums.set(e.category, (sums.get(e.category) ?? 0) + e.amount);
  let deltaPct: number | null = null;
  if (period === 'month') {
    const prev = previousMonthKey(monthKey(todayIso));
    const day = Number(todayIso.slice(8, 10));
    const before = r2(expenses.filter((e) => monthKey(e.spentOn) === prev && Number(e.spentOn.slice(8, 10)) <= day).reduce((s, e) => s + e.amount, 0));
    deltaPct = before > 0 ? Math.round(((total - before) / before) * 100) : null;
  }
  return {
    period, total, count: inRange.length,
    average: inRange.length ? r2(total / inRange.length) : null,
    biggest: inRange.reduce<Expense | null>((b, e) => (!b || e.amount > b.amount ? e : b), null),
    automaticTotal: r2(inRange.filter(isAutomatic).reduce((s, e) => s + e.amount, 0)),
    manualTotal: r2(inRange.filter((e) => !isAutomatic(e)).reduce((s, e) => s + e.amount, 0)),
    byCategory: [...sums.entries()].map(([category, amount]) => ({ category, amount: r2(amount), share: total > 0 ? amount / total : 0 })).sort((a, b) => b.amount - a.amount),
    deltaPct,
  };
}

export interface MonthTotal { key: string; total: number }
/** Last `n` calendar months (oldest → newest, including the current one); empty months are 0, never skipped. */
export function monthlyTotals(expenses: readonly Expense[], todayIso: string, n = 6): MonthTotal[] {
  const keys: string[] = [];
  let k = monthKey(todayIso);
  for (let i = 0; i < n; i++) { keys.unshift(k); k = previousMonthKey(k); }
  return keys.map((key) => ({ key, total: r2(expenses.filter((e) => monthKey(e.spentOn) === key).reduce((s, e) => s + e.amount, 0)) }));
}

/** Average of the COMPLETED months in the window that have data (the running month would understate it). */
export function averageMonthly(totals: readonly MonthTotal[]): number | null {
  const done = totals.slice(0, -1).filter((m) => m.total > 0);
  return done.length ? r2(done.reduce((s, m) => s + m.total, 0) / done.length) : null;
}

/* ---------------------------------------------------------------------- CSV */

const csvCell = (v: string | number) => {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Semicolon-free, RFC-4180 style CSV (comma separated, "." decimals) so it opens everywhere; header labels are supplied (localized). */
export function expensesToCsv(
  list: readonly Expense[],
  o: { header: { date: string; category: string; amount: string; description: string; motorcycle: string; type: string }; categoryLabel: (c: ExpenseCategory) => string; motorcycleLabel: (id: string | null) => string; typeLabel: (auto: boolean) => string },
): string {
  const rows = sortExpenses(list).map((e) => [e.spentOn, o.categoryLabel(e.category), e.amount.toFixed(2), e.description ?? '', o.motorcycleLabel(e.motorcycleId), o.typeLabel(isAutomatic(e))].map(csvCell).join(','));
  const h = o.header;
  return ['﻿' + [h.date, h.category, h.amount, h.description, h.motorcycle, h.type].map(csvCell).join(','), ...rows].join('\r\n');
}
