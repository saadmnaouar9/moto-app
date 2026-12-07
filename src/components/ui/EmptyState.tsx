import type { LucideIcon } from 'lucide-react-native';
import { AlertTriangle } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { Button, type ButtonProps } from './Button';
import { Icon } from './Icon';
import { Text } from './Text';

/** Line-art motorcycle mark: the one piece of custom illustration, reused across empty states. */
function BikeMark({ size = 96 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
      <Circle cx="48" cy="48" r="44" fill={colors.accentSoft} />
      <Circle cx="27" cy="58" r="11" stroke={colors.textSecondary} strokeWidth={2.4} />
      <Circle cx="69" cy="58" r="11" stroke={colors.textSecondary} strokeWidth={2.4} />
      <Path d="M27 58 L39 38 H55 L69 58 M39 38 L46 58 H58 M55 38 L52 31 H61" stroke={colors.accent} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export interface EmptyStateProps {
  title: string;
  body: string;
  icon?: LucideIcon;
  /** Custom illustration shown instead of the default mark. */
  art?: React.ReactNode;
  action?: Pick<ButtonProps, 'label' | 'onPress' | 'icon'>;
}

export function EmptyState({ title, body, icon, art, action }: EmptyStateProps) {
  const { colors } = useTheme();
  return (
    <Animated.View entering={FadeInDown.duration(380).springify().damping(18)} style={{ alignItems: 'center', paddingHorizontal: spacing.xxl, paddingVertical: spacing.xxxl, gap: spacing.md }}>
      {art ? (
        <View style={{ paddingVertical: spacing.sm }}>{art}</View>
      ) : icon ? (
        <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon icon={icon} size={34} tone="accent" strokeWidth={1.6} />
        </View>
      ) : (
        <BikeMark />
      )}
      <Text variant="heading" align="center">
        {title}
      </Text>
      <Text variant="body" tone="secondary" align="center" style={{ maxWidth: 320 }}>
        {body}
      </Text>
      {action ? (
        <View style={{ marginTop: spacing.sm }}>
          <Button {...action} />
        </View>
      ) : null}
    </Animated.View>
  );
}

export function ErrorState({ title, body, onRetry, retryLabel }: { title: string; body: string; onRetry: () => void; retryLabel: string }) {
  const { colors } = useTheme();
  return (
    <Animated.View entering={FadeInDown.duration(300)} accessibilityRole="alert" style={{ alignItems: 'center', paddingHorizontal: spacing.xxl, paddingVertical: spacing.xxxl, gap: spacing.md }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon icon={AlertTriangle} size={30} tone="danger" strokeWidth={1.6} />
      </View>
      <Text variant="heading" align="center">
        {title}
      </Text>
      <Text variant="body" tone="secondary" align="center" style={{ maxWidth: 320 }}>
        {body}
      </Text>
      <View style={{ marginTop: spacing.sm }}>
        <Button label={retryLabel} variant="secondary" onPress={onRetry} />
      </View>
    </Animated.View>
  );
}
