import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSettings } from '@/store/settings';
import { motion, palettes, type Palette, type ThemeMode } from './tokens';

interface ThemeContextValue {
  mode: ThemeMode;
  isDark: boolean;
  colors: Palette;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function resolveMode(preference: 'system' | ThemeMode, system: ThemeMode | null | undefined): ThemeMode {
  if (preference === 'system') return system === 'light' ? 'light' : 'dark';
  return preference;
}

/**
 * Provides palette + a crossfade on theme change: the previous background is laid over
 * the app and faded out, so every surface (including native-rendered ones) transitions smoothly.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const preference = useSettings((s) => s.themePreference);
  const system = useColorScheme();
  const mode = resolveMode(preference, system);

  const previous = useRef<ThemeMode>(mode);
  const [fadeFrom, setFadeFrom] = useState<string | null>(null);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (previous.current === mode) return;
    setFadeFrom(palettes[previous.current].bg);
    previous.current = mode;
    opacity.value = 1;
    opacity.value = withTiming(0, { duration: motion.theme, easing: Easing.out(Easing.quad) });
    const t = setTimeout(() => setFadeFrom(null), motion.theme + 40);
    return () => clearTimeout(t);
  }, [mode, opacity]);

  const overlayStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const value = useMemo<ThemeContextValue>(
    () => ({ mode, isDark: mode === 'dark', colors: palettes[mode] }),
    [mode],
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
      {fadeFrom && (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: fadeFrom, zIndex: 999 }, overlayStyle]}
        />
      )}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}

export function shadowFor(colors: Palette, isDark: boolean, level: 1 | 2 = 1) {
  return {
    shadowColor: colors.shadow,
    shadowOpacity: isDark ? 0.5 : level === 1 ? 0.06 : 0.1,
    shadowRadius: level === 1 ? 10 : 18,
    shadowOffset: { width: 0, height: level === 1 ? 3 : 8 },
    elevation: isDark ? 0 : level === 1 ? 2 : 5,
  } as const;
}
