import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { shadowFor, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { PressableScale } from './PressableScale';

export interface CardProps extends ViewProps {
  padded?: boolean;
  raised?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  contentStyle?: StyleProp<ViewStyle>;
}

export function Card({ padded = true, raised = false, onPress, style, children, accessibilityLabel, ...rest }: CardProps) {
  const { colors, isDark } = useTheme();
  const base: ViewStyle = {
    backgroundColor: raised ? colors.surfaceRaised : colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 1.5,
    borderColor: colors.border,
    padding: padded ? spacing.lg : 0,
    ...shadowFor(colors, isDark, raised ? 2 : 1),
  };
  if (onPress) {
    return (
      <PressableScale accessibilityLabel={accessibilityLabel} onPress={onPress} haptic="tap" scaleTo={0.985} style={[base, style as StyleProp<ViewStyle>]}>
        {children}
      </PressableScale>
    );
  }
  return (
    <View {...rest} style={[base, style]}>
      {children}
    </View>
  );
}
