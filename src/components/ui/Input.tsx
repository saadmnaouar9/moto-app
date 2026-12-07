import React, { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { fontFamily, radius, spacing } from '@/theme/tokens';
import { Text } from './Text';

export interface InputProps extends TextInputProps {
  label: string;
  error?: string;
  hint?: string;
  suffix?: string;
  trailing?: React.ReactNode;
}

export const Input = React.forwardRef<React.ComponentRef<typeof TextInput>, InputProps>(function Input({ label, error, hint, suffix, trailing, style, onFocus, onBlur, ...rest }, ref) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.accentText : colors.border;
  return (
    <View style={{ gap: 6 }}>
      <Text variant="caption" tone="secondary" style={{ fontFamily: fontFamily.medium }}>
        {label}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: focused ? 1.5 : StyleSheet.hairlineWidth * 2, borderColor, paddingHorizontal: spacing.lg, minHeight: 50, ...(rest.multiline ? { alignItems: 'flex-start' as const } : { height: 50 }) }}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.accentText}
          {...rest}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[{ flex: 1, color: colors.text, fontFamily: fontFamily.regular, fontSize: 16, paddingVertical: 0, textAlign: undefined }, style]}
        />
        {suffix ? (
          <Text variant="caption" tone="tertiary">
            {suffix}
          </Text>
        ) : null}
        {trailing}
      </View>
      {error ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="tertiary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
});
export type InputRef = React.ComponentRef<typeof TextInput>;
