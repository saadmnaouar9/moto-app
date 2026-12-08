import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRepository } from '@/data';
import type { Expense, ExpenseInput } from '@/domain/types';
import { useScope } from '@/features/garage/queries';
import { useAuth } from '@/store/auth';
import { deleteExpense, saveExpense } from './service';

/** Same key as the motorcycle bundle's expenses, so the dashboard and this module always share one cache entry. */
export function useExpenses() {
  const scope = useScope();
  const enabled = useAuth((s) => s.status === 'signedIn');
  return useQuery({ queryKey: [scope, 'expenses'], queryFn: () => getRepository().listExpenses(), enabled });
}

export function useSaveExpense() {
  const qc = useQueryClient();
  const scope = useScope();
  return useMutation({
    mutationFn: (a: { existing?: Expense; input: ExpenseInput }) => saveExpense(getRepository(), a),
    onSuccess: (row) => {
      qc.setQueryData<Expense[]>([scope, 'expenses'], (old) => {
        const list = old ?? [];
        return list.some((x) => x.id === row.id) ? list.map((x) => (x.id === row.id ? row : x)) : [...list, row];
      });
      void qc.invalidateQueries({ queryKey: [scope, 'expenses'] });
    },
  });
}

export function useDeleteExpense() {
  const qc = useQueryClient();
  const scope = useScope();
  return useMutation({
    mutationFn: (e: Expense) => deleteExpense(getRepository(), e),
    onSuccess: (_v, e) => {
      qc.setQueryData<Expense[]>([scope, 'expenses'], (old) => old?.filter((x) => x.id !== e.id));
      void qc.invalidateQueries({ queryKey: [scope, 'expenses'] });
    },
  });
}
