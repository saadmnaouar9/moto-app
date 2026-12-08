import { z } from 'zod';
import { EXPENSE_LIMITS } from '@/domain/expenses';
import { MANUAL_EXPENSE_CATEGORIES, type Expense, type ExpenseCategory, type ExpenseInput } from '@/domain/types';
import { isoToDateInput, parseDateInput, parseDecimal } from '@/lib/input';

/** Form state is all strings (what TextInput gives us); `toExpenseInput` converts after validation. */
export interface ExpenseFormValues {
  category: ExpenseCategory;
  amount: string;
  spentOn: string;
  description: string;
  motorcycleId: string | null;
}

export const emptyExpenseForm = (today: string, motorcycleId: string | null): ExpenseFormValues => ({
  category: 'other', amount: '', spentOn: isoToDateInput(today), description: '', motorcycleId,
});
export const formFromExpense = (e: Expense): ExpenseFormValues => ({
  category: e.category, amount: Number.isInteger(e.amount) ? String(e.amount) : String(e.amount).replace('.', ','), spentOn: isoToDateInput(e.spentOn),
  description: e.description ?? '', motorcycleId: e.motorcycleId,
});

type Check = (v: string) => string | undefined;
const field = (check: Check) =>
  z.string().superRefine((v, ctx) => {
    const m = check(v);
    if (m) ctx.addIssue({ code: 'custom', message: m });
  });
const K = 'expenses.form.validation.';

export function makeExpenseSchema(c: { today: string }) {
  return z.object({
    category: z.enum(MANUAL_EXPENSE_CATEGORIES as unknown as [ExpenseCategory, ...ExpenseCategory[]], { message: `${K}category` }),
    amount: field((v) => {
      const n = parseDecimal(v);
      if (n === null) return `${K}required`;
      if (Number.isNaN(n)) return `${K}amountInvalid`;
      return n <= 0 ? `${K}amountPositive` : n > EXPENSE_LIMITS.maxAmount ? `${K}amountMax` : undefined;
    }),
    spentOn: field((v) => {
      const d = parseDateInput(v);
      if (d === null) return `${K}required`;
      if (d === undefined) return `${K}date`;
      return d > c.today ? `${K}dateFuture` : undefined;
    }),
    description: field((v) => (v.length > EXPENSE_LIMITS.maxDescription ? `${K}descriptionLong` : undefined)),
    motorcycleId: z.string().nullable(),
  });
}

/** Call only with values that passed `makeExpenseSchema`. */
export function toExpenseInput(v: ExpenseFormValues): ExpenseInput {
  return {
    motorcycleId: v.motorcycleId, category: v.category, amount: Math.round((parseDecimal(v.amount) ?? 0) * 100) / 100,
    spentOn: parseDateInput(v.spentOn) as string, description: v.description.trim() === '' ? null : v.description.trim(),
  };
}
