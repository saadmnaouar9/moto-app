import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { PressableScale } from '@/components/ui/PressableScale';
import { Text } from '@/components/ui/Text';
import { isAutomatic } from '@/domain/expenses';
import type { Expense, ExpenseCategory } from '@/domain/types';
import { useFormat } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { categoryColor, CATEGORY_ICON } from './meta';

export function CategoryBubble({ category, size = 40 }: { category: ExpenseCategory; size?: number }) {
  const { colors } = useTheme();
  const c = categoryColor(category, colors.chart);
  return (
    <View style={{ width: size, height: size, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceSunken, borderWidth: 1.5, borderColor: c }}>
      <Icon icon={CATEGORY_ICON[category]} size={Math.round(size * 0.5)} color={c} />
    </View>
  );
}

/** Automatic = mirrored from a fuel / maintenance record (read-only here); manual = typed by the user. Never colour-only. */
export function SourceBadge({ expense }: { expense: Pick<Expense, 'sourceTable'> }) {
  const { t } = useTranslation();
  const auto = isAutomatic(expense);
  return <Badge label={t(auto ? 'expenses.automatic' : 'expenses.manual')} tone={auto ? 'info' : 'neutral'} />;
}

export function ExpenseRow({ expense, motorcycle, onPress, last }: { expense: Expense; motorcycle?: string | null; onPress: () => void; last?: boolean }) {
  const { t } = useTranslation();
  const f = useFormat();
  const { colors } = useTheme();
  const label = t(`categories.${expense.category}`);
  const title = expense.description || label;
  return (
    <PressableScale
      accessibilityLabel={`${title}, ${f.date(expense.spentOn)}, ${f.money(expense.amount)}`} haptic="tap" scaleTo={0.99} onPress={onPress} testID={`expense-row-${expense.id}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}
    >
      <CategoryBubble category={expense.category} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong" numberOfLines={1}>{title}</Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>{[expense.description ? label : null, motorcycle ?? t('expenses.noMotorcycleShort')].filter(Boolean).join(' · ')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="caption" tone="tertiary">{f.date(expense.spentOn)}</Text>
          <SourceBadge expense={expense} />
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <Text variant="bodyStrong">{f.money(expense.amount)}</Text>
        <Icon icon={I18nManager.isRTL ? ChevronLeft : ChevronRight} size={16} tone="textTertiary" />
      </View>
    </PressableScale>
  );
}
