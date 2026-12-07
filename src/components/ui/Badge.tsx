import React from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Text } from './Text';

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const { colors } = useTheme();
  const map = {
    neutral: [colors.surfaceSunken, colors.textSecondary],
    accent: [colors.accentSoft, colors.accentText],
    success: [colors.successSoft, colors.success],
    warning: [colors.warningSoft, colors.warning],
    danger: [colors.dangerSoft, colors.danger],
    info: [colors.infoSoft, colors.info],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.xs + 2, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' }}>
      <Text variant="caption" style={{ color: fg, fontFamily: 'Inter_600SemiBold', fontSize: 12, lineHeight: 16 }}>
        {label}
      </Text>
    </View>
  );
}
