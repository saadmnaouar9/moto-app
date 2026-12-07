import React from 'react';
import { RefreshControl, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/Text';
import { TrackingBanner } from '@/features/trips/TrackingBanner';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

export interface ScreenProps {
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  headerLeft?: React.ReactNode;
  children: React.ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Disable scrolling for screens that manage their own list. */
  scroll?: boolean;
  /** Apply the top safe-area inset (tab screens do; stack screens with a native header don't). */
  topInset?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}

export function Screen({ title, subtitle, headerRight, headerLeft, children, refreshing, onRefresh, scroll = true, topInset = true, contentStyle }: ScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const banner = <TrackingBanner />;
  const header = title ? (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: spacing.xl }}>
      <View style={{ flex: 1, gap: 2 }}>
        {headerLeft}
        {subtitle ? (
          <Text variant="overline" tone="accent">
            {subtitle}
          </Text>
        ) : null}
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
      </View>
      {headerRight}
    </View>
  ) : null;

  const pad: ViewStyle = { paddingTop: (topInset ? insets.top : 0) + spacing.lg, paddingHorizontal: spacing.xl, paddingBottom: spacing.xxxl };

  if (!scroll) {
    return (
      <View style={[{ flex: 1, backgroundColor: colors.bg }, pad, contentStyle]}>
        {banner}
        {header}
        {children}
      </View>
    );
  }
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={[pad, contentStyle]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.surface} /> : undefined}
    >
      <Animated.View entering={FadeIn.duration(260)}>
        {banner}
        {header}
        {children}
      </Animated.View>
    </ScrollView>
  );
}
