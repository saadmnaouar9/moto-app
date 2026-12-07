import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const SWEEP = 0.75; // 270° dashboard arc

export interface FuelGaugeProps {
  /** 0..1 */
  fraction: number;
  size?: number;
  stroke?: number;
  tone?: 'accent' | 'warning' | 'danger';
  children?: React.ReactNode;
  accessibilityLabel?: string;
}

/** 270° gauge: the arc fills with a spring-free ease-out on mount/update. Centre is a slot for the figure. */
export function FuelGauge({ fraction, size = 140, stroke = 12, tone = 'accent', children, accessibilityLabel }: FuelGaugeProps) {
  const { colors } = useTheme();
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const f = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(f, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [f, p]);
  const props = useAnimatedProps(() => ({ strokeDasharray: `${p.value * SWEEP * C} ${C}` }));
  const color = tone === 'danger' ? colors.danger : tone === 'warning' ? colors.warning : colors.accent;
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} accessibilityValue={{ min: 0, max: 100, now: Math.round(f * 100) }} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.borderStrong} strokeOpacity={0.55} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${SWEEP * C} ${C}`} transform={`rotate(135 ${size / 2} ${size / 2})`} fill="none" />
        <AnimatedCircle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} strokeLinecap="round" transform={`rotate(135 ${size / 2} ${size / 2})`} fill="none" animatedProps={props} />
      </Svg>
      {children}
    </View>
  );
}
