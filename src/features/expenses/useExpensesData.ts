import { useMemo, useState } from 'react';
import { toISODate } from '@/domain/dates';
import { averageMonthly, monthlyTotals, sortExpenses, summarizePeriod } from '@/domain/expenses';
import { useSelectedMotorcycle } from '@/features/garage/queries';
import { useExpenses } from './queries';

export type ExpenseScope = 'all' | 'moto';

/**
 * Everything the expenses screens need. Every figure comes from pure, unit-tested domain functions over the real
 * expenses (fuel / maintenance mirrors + manual ones); nothing is computed in the UI and nothing is invented.
 */
export function useExpensesData() {
  const sel = useSelectedMotorcycle();
  const q = useExpenses();
  const [scope, setScope] = useState<ExpenseScope>('all');
  const today = toISODate(new Date());
  const moto = sel.selected;

  const view = useMemo(() => {
    if (!q.data) return null;
    const list = sortExpenses(scope === 'moto' && moto ? q.data.filter((e) => e.motorcycleId === moto.id) : q.data);
    const months = monthlyTotals(list, today, 6);
    return {
      all: sortExpenses(q.data),
      list,
      months,
      monthlyAverage: averageMonthly(months),
      summaries: { month: summarizePeriod(list, 'month', today), year: summarizePeriod(list, 'year', today), all: summarizePeriod(list, 'all', today) },
    };
  }, [q.data, scope, moto, today]);

  const nameOf = useMemo(() => {
    const map = new Map(sel.motorcycles.map((m) => [m.id, `${m.brand} ${m.model}`]));
    return (id: string | null) => (id ? (map.get(id) ?? null) : null);
  }, [sel.motorcycles]);

  return {
    view, today, moto, motorcycles: sel.motorcycles, select: sel.select, nameOf, scope, setScope,
    isLoading: sel.isPending || q.isPending,
    isError: sel.isError || q.isError,
    isRefetching: sel.isRefetching || q.isRefetching,
    refetch: () => void Promise.all([sel.refetch(), q.refetch()]),
  };
}
