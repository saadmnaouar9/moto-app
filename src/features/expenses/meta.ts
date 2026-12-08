import { Ellipsis, Fuel, FileText, Hammer, HardHat, ShieldCheck, ShoppingBag, Wrench, type LucideIcon } from 'lucide-react-native';
import type { ExpenseCategory } from '@/domain/types';

export const CATEGORY_ICON: Record<ExpenseCategory, LucideIcon> = {
  fuel: Fuel, maintenance: Wrench, repair: Hammer, insurance: ShieldCheck, registration: FileText, equipment: HardHat, accessories: ShoppingBag, other: Ellipsis,
};

const CHART_INDEX: Record<ExpenseCategory, number> = { maintenance: 0, fuel: 1, insurance: 2, repair: 3, registration: 4, equipment: 5, other: 6, accessories: 7 };
/** One stable colour per category, taken from the theme's chart palette (so it follows dark / light). */
export const categoryColor = (cat: ExpenseCategory, chart: readonly string[]): string => chart[CHART_INDEX[cat]];
