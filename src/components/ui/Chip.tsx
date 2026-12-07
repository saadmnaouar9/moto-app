import type { LucideIcon } from 'lucide-react-native';
import React from 'react';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

/** Selectable pill (category picker, history filters). Selected = soft accent fill + accent border; never colour-only (check via a11y state). */
export function Chip({ label, selected, onPress, icon, count }: { label: string; selected?: boolean; onPress: () => void; icon?: LucideIcon; count?: number }) {
  const { colors } = useTheme();
  return (
    <PressableScale
      haptic="tap" scaleTo={0.95} onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: !!selected }} accessibilityLabel={label}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 38, borderRadius: radius.pill, borderWidth: 1,
        backgroundColor: selected ? colors.accentSoft : colors.surface, borderColor: selected ? colors.accent : colors.border,
      }}
    >
      {icon ? <Icon icon={icon} size={16} tone={selected ? 'accent' : 'textSecondary'} /> : null}
      <Text variant="caption" tone={selected ? 'accent' : 'secondary'} style={{ fontFamily: 'Inter_600SemiBold' }}>{label}</Text>
      {count != null ? <Text variant="caption" tone="tertiary">{count}</Text> : null}
    </PressableScale>
  );
}
