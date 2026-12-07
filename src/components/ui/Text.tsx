import React from 'react';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { typography, type Palette, type TextVariant } from '@/theme/tokens';

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  tone?: 'primary' | 'secondary' | 'tertiary' | 'accent' | 'success' | 'warning' | 'danger' | 'onAccent';
  align?: 'left' | 'center' | 'right';
}

const toneKey: Record<NonNullable<TextProps['tone']>, keyof Palette> = {
  primary: 'text',
  secondary: 'textSecondary',
  tertiary: 'textTertiary',
  accent: 'accentText',
  success: 'success',
  warning: 'warning',
  danger: 'danger',
  onAccent: 'onAccent',
};

export function Text({ variant = 'body', tone = 'primary', align, style, ...rest }: TextProps) {
  const { colors } = useTheme();
  return (
    <RNText
      {...rest}
      maxFontSizeMultiplier={1.3}
      style={[typography[variant], { color: colors[toneKey[tone]] as string }, align && { textAlign: align }, style]}
    />
  );
}
