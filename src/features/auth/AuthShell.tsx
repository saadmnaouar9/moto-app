import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/ui/BrandMark';
import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

/** Shared frame for all auth screens: brand, title, form slot and a footer link row. */
export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: React.ReactNode; footer?: React.ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + spacing.xxl, paddingBottom: insets.bottom + spacing.xxl, paddingHorizontal: spacing.xl }}
      >
        <BrandMark />
        <Animated.View entering={FadeInDown.duration(360)} style={{ marginTop: spacing.huge, gap: spacing.xs }}>
          <Text variant="display" accessibilityRole="header">
            {title}
          </Text>
          <Text variant="body" tone="secondary">
            {subtitle}
          </Text>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(80).duration(360)} style={{ marginTop: spacing.xxl, gap: spacing.lg }}>
          {children}
        </Animated.View>
        {footer ? <View style={{ marginTop: 'auto', paddingTop: spacing.xxl, alignItems: 'center', gap: spacing.sm }}>{footer}</View> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function FormBanner({ tone, message }: { tone: 'danger' | 'info'; message: string }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: tone === 'danger' ? colors.dangerSoft : colors.infoSoft, borderRadius: 10, padding: spacing.md }}>
      <Text variant="caption" tone={tone === 'danger' ? 'danger' : 'primary'}>
        {message}
      </Text>
    </View>
  );
}
