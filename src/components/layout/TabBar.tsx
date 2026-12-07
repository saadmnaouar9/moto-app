import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { BarChart3, Bike, Home, Route, User, Wrench, type LucideIcon } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/Icon';
import { PressableScale } from '@/components/ui/PressableScale';
import { Text } from '@/components/ui/Text';
import { haptics } from '@/lib/haptics';
import { useTheme } from '@/theme/ThemeProvider';

const icons: Record<string, LucideIcon> = { index: Home, maintenance: Wrench, trips: Route, expenses: BarChart3, profile: User };
void Bike;

function TabItem({ name, focused, label, onPress, onLongPress }: { name: string; focused: boolean; label: string; onPress: () => void; onLongPress: () => void }) {
  const { colors } = useTheme();
  const p = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    p.value = withSpring(focused ? 1 : 0, { damping: 16, stiffness: 240 });
  }, [focused, p]);
  const indicator = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ scaleX: 0.4 + 0.6 * p.value }] }));
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: -1.5 * p.value }] }));
  return (
    <PressableScale
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
      scaleTo={0.92}
      onPress={onPress}
      onLongPress={onLongPress}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 10, paddingBottom: 6, gap: 4 }}
    >
      <Animated.View style={[{ position: 'absolute', top: 0, width: 28, height: 3, borderRadius: 2, backgroundColor: colors.accent }, indicator]} />
      <Animated.View style={lift}>
        <Icon icon={icons[name] ?? Home} size={23} tone={focused ? 'accent' : 'textTertiary'} strokeWidth={focused ? 2.1 : 1.7} />
      </Animated.View>
      <Text variant="caption" tone={focused ? 'primary' : 'tertiary'} numberOfLines={1} style={{ fontSize: 11, lineHeight: 14, fontFamily: focused ? 'Inter_600SemiBold' : 'Inter_500Medium' }}>
        {label}
      </Text>
    </PressableScale>
  );
}

export function TabBar({ state, emitter, navigateToTab, insets: navInsets }: BottomTabBarProps) {
  const { colors } = useTheme();
  const safe = useSafeAreaInsets();
  const insets = { bottom: Math.max(navInsets?.bottom ?? 0, safe.bottom) };
  const { t } = useTranslation();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: colors.surface, borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, 8), paddingHorizontal: 6 }}>
      {state.routes.map((route, i) => {
        const focused = state.index === i;
        const label = t(`tabs.${route.name === 'index' ? 'home' : route.name}`);
        return (
          <TabItem
            key={route.key}
            name={route.name}
            focused={focused}
            label={label}
            onPress={() => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) {
                haptics.tap();
                navigateToTab(route.key);
              }
            }}
            onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
          />
        );
      })}
    </View>
  );
}
