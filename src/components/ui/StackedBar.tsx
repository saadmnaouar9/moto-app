import React from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

/** Horizontal share bar. `segments` are 0..1 shares with their own colours; tiny gaps keep segments distinguishable. */
export function StackedBar({ segments, height = 8 }: { segments: { share: number; color: string }[]; height?: number }) {
  const { colors } = useTheme();
  const total = segments.reduce((s, x) => s + x.share, 0);
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', height, borderRadius: height, overflow: 'hidden', backgroundColor: colors.surfaceSunken, gap: 2 }}>
      {total > 0 ? segments.filter((s) => s.share > 0).map((s, i) => <View key={i} style={{ flex: s.share, backgroundColor: s.color }} />) : null}
    </View>
  );
}
