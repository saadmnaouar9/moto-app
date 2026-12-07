import type { Expense, ExpenseCategory } from './types';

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
