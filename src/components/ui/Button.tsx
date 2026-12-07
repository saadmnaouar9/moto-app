import type { LucideIcon } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'lg' | 'sm';
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}

const heights = { sm: 36, md: 46, lg: 54 } as const;

export function Button({ label, onPress, variant = 'primary', size = 'md', icon, loading, disabled, fullWidth, style }: ButtonProps) {
  const { colors } = useTheme();
  const bg = { primary: colors.accent, secondary: colors.surfaceRaised, ghost: 'transparent', danger: colors.dangerSoft }[variant];
  const fg = { primary: colors.onAccent, secondary: colors.text, ghost: colors.accentText, danger: colors.danger }[variant];
  const border = variant === 'secondary' ? colors.borderStrong : 'transparent';
  return (
    <PressableScale
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled || !!loading, busy: !!loading }}
      disabled={disabled || loading}
      haptic={variant === 'primary' ? 'press' : 'tap'}
      onPress={onPress}
      style={[
        {
          height: heights[size],
          backgroundColor: bg,
          borderRadius: radius.md,
          borderWidth: StyleSheet.hairlineWidth * 1.5,
          borderColor: border,
          paddingHorizontal: size === 'sm' ? spacing.md : spacing.xl,
          alignItems: 'center',
          justifyContent: 'center',
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        {loading ? <ActivityIndicator size="small" color={fg} /> : icon ? <Icon icon={icon} size={18} color={fg} /> : null}
        <Text variant={size === 'sm' ? 'caption' : 'bodyStrong'} style={{ color: fg, fontFamily: 'Inter_600SemiBold' }}>
          {label}
        </Text>
      </View>
    </PressableScale>
  );
}
