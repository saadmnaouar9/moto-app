import { usePathname, useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { PressableScale } from '@/components/ui/PressableScale';
import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { useKm1 } from './rows';
import { useTracker } from './tracker';
import { clock, useNow } from './useNow';

/** Pulsing dot used by every "GPS is recording" indicator. */
export function LiveDot({ color }: { color: string }) {
  const o = useSharedValue(1);
  useEffect(() => { o.value = withRepeat(withTiming(0.25, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true); }, [o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View aria-hidden style={[{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }, style]} />;
}

function Banner() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const km1 = useKm1();
  const session = useTracker((s) => s.session);
  const now = useNow(true);
  if (pathname.startsWith('/trip/track') || !session) return null;
  return (
    <PressableScale
      testID="tracking-banner" accessibilityRole="button" accessibilityLabel={`${t('trips.track.banner')}. ${t('trips.track.bannerOpen')}`} haptic="tap" scaleTo={0.99}
      onPress={() => router.push('/trip/track')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.accentSoft, borderColor: colors.accent, borderWidth: 1, borderRadius: radius.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, marginBottom: spacing.lg }}
    >
      <LiveDot color={colors.danger} />
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{t('trips.track.banner')}</Text>
        <Text variant="caption" tone="secondary">{km1(session.distanceKm)} · {clock(now - session.startedAt)}</Text>
      </View>
      <Text variant="caption" tone="accent" style={{ fontFamily: 'Inter_600SemiBold' }}>{t('trips.track.bannerOpen')}</Text>
    </PressableScale>
  );
}

/** A session recovered after the app was closed: clearly NOT tracking, waiting for the user's decision. */
function RecoveredBanner() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  if (pathname.startsWith('/trip/track')) return null;
  return (
    <PressableScale
      testID="recovered-banner" accessibilityRole="button" accessibilityLabel={`${t('trips.track.recovered.banner')}. ${t('trips.track.recovered.bannerOpen')}`} haptic="tap" scaleTo={0.99}
      onPress={() => router.push('/trip/track')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.warningSoft, borderColor: colors.warning, borderWidth: 1, borderRadius: radius.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, marginBottom: spacing.lg }}
    >
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.warning }} />
      <Text variant="bodyStrong" style={{ flex: 1 }}>{t('trips.track.recovered.banner')}</Text>
      <Text variant="caption" tone="accent" style={{ fontFamily: 'Inter_600SemiBold' }}>{t('trips.track.recovered.bannerOpen')}</Text>
    </PressableScale>
  );
}

/** Visible on every screen while GPS is recording (the global "tracking is on" indicator), or while a recovered session awaits a decision. */
export function TrackingBanner() {
  const phase = useTracker((s) => s.phase);
  if (phase === 'tracking') return <Banner />;
  if (phase === 'recovered') return <RecoveredBanner />;
  return null;
}
