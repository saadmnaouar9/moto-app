import type { LucideIcon } from 'lucide-react-native';
import React from 'react';
import { StyleSheet } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';

export function IconButton({ icon, onPress, label, tone = 'surface', size = 40 }: { icon: LucideIcon; onPress: () => void; label: string; tone?: 'surface' | 'accent' | 'plain'; size?: number }) {
  const { colors } = useTheme();
  const bg = tone === 'accent' ? colors.accent : tone === 'surface' ? colors.surface : 'transparent';
  return (
    <PressableScale
      accessibilityLabel={label}
      haptic="tap"
      hitSlop={6}
      onPress={onPress}
      style={{
        width: size,
        height: size,
        borderRadius: radius.md,
        backgroundColor: bg,
        borderWidth: tone === 'surface' ? StyleSheet.hairlineWidth * 1.5 : 0,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon icon={icon} size={20} color={tone === 'accent' ? colors.onAccent : colors.text} />
    </PressableScale>
  );
}
