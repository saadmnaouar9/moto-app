import { AlertCircle, CheckCircle2, Info } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { haptics } from '@/lib/haptics';
import { shadowFor, useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { Icon } from './Icon';
import { Text } from './Text';

type ToastKind = 'success' | 'error' | 'info';
interface ToastItem { id: number; kind: ToastKind; message: string }
interface ToastStore { current: ToastItem | null; show: (kind: ToastKind, message: string) => void; hide: (id: number) => void }

let counter = 0;
const useToastStore = create<ToastStore>((set) => ({
  current: null,
  show: (kind, message) => set({ current: { id: ++counter, kind, message } }),
  hide: (id) => set((s) => (s.current?.id === id ? { current: null } : s)),
}));

export const toast = {
  success: (m: string) => { haptics.success(); useToastStore.getState().show('success', m); },
  error: (m: string) => { haptics.error(); useToastStore.getState().show('error', m); },
  info: (m: string) => useToastStore.getState().show('info', m),
};

/** Mount once at the app root. */
export function ToastHost() {
  const item = useToastStore((s) => s.current);
  const hide = useToastStore((s) => s.hide);
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  useEffect(() => {
    if (!item) return;
    const t = setTimeout(() => hide(item.id), 3200);
    return () => clearTimeout(t);
  }, [item, hide]);
  if (!item) return null;
  const glyph = item.kind === 'success' ? CheckCircle2 : item.kind === 'error' ? AlertCircle : Info;
  const tone = item.kind === 'success' ? 'success' : item.kind === 'error' ? 'danger' : 'info';
  return (
    <Animated.View
      key={item.id}
      entering={FadeInUp.duration(240)}
      exiting={FadeOutUp.duration(180)}
      accessibilityLiveRegion="polite"
      pointerEvents="none"
      style={{ position: 'absolute', top: insets.top + spacing.sm, left: spacing.lg, right: spacing.lg, zIndex: 1000 }}
    >
      <View style={[{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surfaceRaised, borderRadius: radius.md, padding: spacing.md, paddingHorizontal: spacing.lg, borderWidth: 1, borderColor: colors.border }, shadowFor(colors, isDark, 2)]}>
        <Icon icon={glyph} size={20} tone={tone} />
        <Text variant="bodyStrong" style={{ flex: 1 }}>
          {item.message}
        </Text>
      </View>
    </Animated.View>
  );
}
