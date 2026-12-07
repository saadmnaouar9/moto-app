import React from 'react';
import { View } from 'react-native';
import { spacing } from '@/theme/tokens';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export function SectionHeader({ title, actionLabel, onAction }: { title: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md }}>
      <Text variant="heading">{title}</Text>
      {actionLabel && onAction ? (
        <PressableScale haptic="tap" onPress={onAction} hitSlop={10}>
          <Text variant="caption" tone="accent" style={{ fontFamily: 'Inter_600SemiBold' }}>
            {actionLabel}
          </Text>
        </PressableScale>
      ) : null}
    </View>
  );
}
