import type { LucideIcon } from 'lucide-react-native';
import React from 'react';
import { useTheme } from '@/theme/ThemeProvider';
import type { Palette } from '@/theme/tokens';

export interface IconProps {
  icon: LucideIcon;
  size?: number;
  tone?: keyof Palette;
  color?: string;
  strokeWidth?: number;
}

/** Single icon entry point: consistent stroke weight and theme-aware colour. */
export function Icon({ icon: Glyph, size = 20, tone = 'text', color, strokeWidth = 1.8 }: IconProps) {
  const { colors } = useTheme();
  return <Glyph size={size} color={color ?? (colors[tone === 'accent' ? 'accentText' : tone] as string)} strokeWidth={strokeWidth} />;
}
