import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme/ThemeProvider';

export function ProgressBar({ value, tone = 'accent', height = 6 }: { value: number; tone?: 'accent' | 'success' | 'warning' | 'danger'; height?: number }) {
  const { colors } = useTheme();
  const clamped = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withTiming(clamped, { duration: 600, easing: Easing.out(Easing.cubic) });
  }, [clamped, w]);
  const anim = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }} style={{ height, borderRadius: height, backgroundColor: colors.surfaceSunken, overflow: 'hidden' }}>
      <Animated.View style={[{ height, borderRadius: height, backgroundColor: colors[tone] }, anim]} />
    </View>
  );
}
