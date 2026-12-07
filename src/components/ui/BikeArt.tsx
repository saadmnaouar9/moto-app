import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';

/** Naked-bike silhouette (side view) for places without a photo: wheels, tank, seat, engine, headlight, exhaust. */
export function BikeArt({ width = 120 }: { width?: number }) {
  const { colors } = useTheme();
  const h = (width * 76) / 130;
  const ink = colors.textTertiary;
  const hot = colors.accentText;
  return (
    <Svg width={width} height={h} viewBox="0 0 130 76" fill="none" aria-hidden>
      {/* wheels */}
      <Circle cx="24" cy="54" r="17" stroke={ink} strokeWidth={4} />
      <Circle cx="24" cy="54" r="5" stroke={ink} strokeWidth={2} />
      <Circle cx="106" cy="54" r="17" stroke={ink} strokeWidth={4} />
      <Circle cx="106" cy="54" r="5" stroke={ink} strokeWidth={2} />
      {/* swingarm + rear shock */}
      <Path d="M24 54 L50 46" stroke={ink} strokeWidth={3.5} strokeLinecap="round" />
      <Path d="M44 36 L46 47" stroke={ink} strokeWidth={3} strokeLinecap="round" />
      {/* engine block + exhaust */}
      <Rect x="50" y="44" width="26" height="15" rx="3" fill={colors.accentSoft} stroke={hot} strokeWidth={2.4} />
      <Path d="M52 61 H30 L22 66" stroke={ink} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      {/* tail + seat + tank */}
      <Path d="M30 34 L40 32 H55 L60 36" stroke={hot} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M58 36 L62 24 H84 L90 34 L76 44" fill={colors.accentSoft} stroke={hot} strokeWidth={2.8} strokeLinejoin="round" strokeLinecap="round" />
      {/* forks, bars, headlight */}
      <Path d="M90 34 L106 54" stroke={ink} strokeWidth={3.6} strokeLinecap="round" />
      <Path d="M84 22 L92 14 H102" stroke={ink} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M97 31 a5 5 0 0 1 8 -2" stroke={hot} strokeWidth={2.4} strokeLinecap="round" />
    </Svg>
  );
}
