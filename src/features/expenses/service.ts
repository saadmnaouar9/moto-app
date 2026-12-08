import { RepoError, type Repository } from '@/data/repository';
import { isAutomatic } from '@/domain/expenses';
import type { Expense, ExpenseInput } from '@/domain/types';

/** Saves a MANUAL expense. An automatic one is never written from here: it follows its fuel / maintenance record. */
export async function saveExpense(repo: Repository, args: { existing?: Expense; input: ExpenseInput }): Promise<Expense> {
  if (args.existing && isAutomatic(args.existing)) throw new RepoError('expense_automatic');
  return args.existing ? repo.updateExpense(args.existing.id, args.input) : repo.createExpense(args.input);
}

export async function deleteExpense(repo: Repository, e: Expense): Promise<void> {
  if (isAutomatic(e)) throw new RepoError('expense_automatic');
  await repo.deleteExpense(e.id);
}
