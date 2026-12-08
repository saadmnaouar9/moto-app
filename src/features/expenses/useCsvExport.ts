import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/Toast';
import type { Expense, ExpenseCategory } from '@/domain/types';
import { exportExpensesCsv } from './exportCsv';

/** Returns an exporter bound to the current language (localized headers / labels). Failures surface as a toast. */
export function useCsvExport(nameOf: (id: string | null) => string | null) {
  const { t } = useTranslation();
  return async (list: readonly Expense[]): Promise<boolean> => {
    try {
      return await exportExpensesCsv(list, {
        header: { date: t('expenses.csv.date'), category: t('expenses.csv.category'), amount: t('expenses.csv.amount'), description: t('expenses.csv.description'), motorcycle: t('expenses.csv.motorcycle'), type: t('expenses.csv.type') },
        categoryLabel: (c: ExpenseCategory) => t(`categories.${c}`),
        motorcycleLabel: (id) => nameOf(id) ?? '',
        typeLabel: (auto) => t(auto ? 'expenses.automatic' : 'expenses.manual'),
        title: t('expenses.title'),
        filename: `motocare-expenses-${new Date().toISOString().slice(0, 10)}.csv`,
      });
    } catch {
      toast.error(t('expenses.exportFailed'));
      return false;
    }
  };
}
