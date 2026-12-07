import React from 'react';
import { View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { Text } from '@/components/ui/Text';
import type { FuelMonth } from '@/domain/fuelAnalysis';
import { useFormat } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

/** Monthly fuel spending, oldest → newest; the current month is the accent bar, empty months stay visible as a stub. */
export function MonthBars({ months, height = 96 }: { months: readonly FuelMonth[]; height?: number }) {
  const f = useFormat();
  const { colors } = useTheme();
  const max = Math.max(...months.map((m) => m.spent), 1);
  const last = months.length - 1;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, height: height + 36 }} accessibilityRole="image" accessibilityLabel={months.map((m) => `${f.monthShort(m.key)} ${f.money(m.spent)}`).join(', ')}>
      {months.map((m, i) => {
        const h = m.spent > 0 ? Math.max(6, Math.round((m.spent / max) * height)) : 3;
        return (
          <View key={m.key} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
            <Text variant="caption" tone={i === last ? 'primary' : 'tertiary'} style={{ fontSize: 10, lineHeight: 12 }} numberOfLines={1}>{m.spent > 0 ? f.number(m.spent) : ''}</Text>
            <Animated.View entering={FadeInUp.delay(i * 50).duration(300)} style={{ width: '100%', maxWidth: 34, height: h, borderRadius: 6, backgroundColor: i === last ? colors.accent : m.spent > 0 ? colors.accentSoft : colors.surfaceSunken, borderWidth: m.spent > 0 && i !== last ? 1 : 0, borderColor: colors.accent }} />
            <Text variant="caption" tone="tertiary" style={{ fontSize: 10, lineHeight: 12 }} numberOfLines={1}>{f.monthShort(m.key)}</Text>
          </View>
        );
      })}
    </View>
  );
}
