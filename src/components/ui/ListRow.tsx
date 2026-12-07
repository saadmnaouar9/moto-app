import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react-native';
import React from 'react';
import { I18nManager, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export interface ListRowProps {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  onPress?: () => void;
  trailing?: React.ReactNode;
  last?: boolean;
}

export function ListRow({ title, subtitle, icon, onPress, trailing, last }: ListRowProps) {
  const { colors } = useTheme();
  const content = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth * 1.5, borderBottomColor: colors.border }}>
      {icon ? (
        <View style={{ width: 34, height: 34, borderRadius: radius.sm, backgroundColor: colors.surfaceSunken, alignItems: 'center', justifyContent: 'center' }}>
          <Icon icon={icon} size={18} tone="textSecondary" />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{title}</Text>
        {subtitle ? (
          <Text variant="caption" tone="secondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing}
      {onPress && !trailing ? <Icon icon={I18nManager.isRTL ? ChevronLeft : ChevronRight} size={18} tone="textTertiary" /> : null}
    </View>
  );
  return onPress ? (
    <PressableScale scaleTo={0.99} haptic="tap" accessibilityLabel={title} onPress={onPress}>
      {content}
    </PressableScale>
  ) : (
    content
  );
}
