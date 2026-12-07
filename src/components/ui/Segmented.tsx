import React from 'react';
import { LayoutChangeEvent, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { haptics } from '@/lib/haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export interface SegmentedProps<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}

/** Sliding-thumb segmented control (theme, language, filters). */
export function Segmented<T extends string>({ options, value, onChange }: SegmentedProps<T>) {
  const { colors } = useTheme();
  const width = useSharedValue(0);
  const index = options.findIndex((o) => o.value === value);
  const x = useSharedValue(index);
  React.useEffect(() => {
    x.value = withSpring(Math.max(index, 0), { damping: 20, stiffness: 260 });
  }, [index, x]);
  const thumb = useAnimatedStyle(() => {
    const seg = width.value / options.length;
    return { width: Math.max(seg - 4, 0), transform: [{ translateX: x.value * seg + 2 }] };
  });
  const onLayout = (e: LayoutChangeEvent) => {
    width.value = e.nativeEvent.layout.width;
  };
  return (
    <View onLayout={onLayout} style={{ flexDirection: 'row', backgroundColor: colors.surfaceSunken, borderRadius: radius.md, padding: 0, height: 40 }}>
      <Animated.View
        style={[{ position: 'absolute', top: 2, bottom: 2, borderRadius: radius.sm, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border }, thumb]}
      />
      {options.map((o) => (
        <PressableScale
          key={o.value}
          scaleTo={0.98}
          accessibilityRole="radio"
          accessibilityState={{ selected: o.value === value }}
          onPress={() => {
            if (o.value !== value) {
              haptics.tap();
              onChange(o.value);
            }
          }}
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text variant="caption" tone={o.value === value ? 'primary' : 'secondary'} style={{ fontFamily: 'Inter_600SemiBold' }}>
            {o.label}
          </Text>
        </PressableScale>
      ))}
    </View>
  );
}
