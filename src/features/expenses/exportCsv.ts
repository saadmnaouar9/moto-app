import { Platform, Share } from 'react-native';
import { expensesToCsv } from '@/domain/expenses';
import type { Expense, ExpenseCategory } from '@/domain/types';

export interface CsvContext {
  header: { date: string; category: string; amount: string; description: string; motorcycle: string; type: string };
  categoryLabel: (c: ExpenseCategory) => string;
  motorcycleLabel: (id: string | null) => string;
  typeLabel: (auto: boolean) => string;
  title: string;
  filename: string;
}

/**
 * Exports the given expenses as CSV. Web: a real file download. Native: the system share sheet with the CSV text
 * (no file-system permissions involved). Returns false when the user dismissed the share sheet.
 */
export async function exportExpensesCsv(list: readonly Expense[], ctx: CsvContext): Promise<boolean> {
  const csv = expensesToCsv(list, ctx);
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = ctx.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  }
  const res = await Share.share({ message: csv, title: ctx.title });
  return res.action !== Share.dismissedAction;
}
