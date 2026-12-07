import { Bike } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Icon } from './Icon';
import { Text } from './Text';

export function BrandMark({ size = 44, showWord = true }: { size?: number; showWord?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Icon icon={Bike} size={size * 0.55} color={colors.onAccent} strokeWidth={2} />
      </View>
      {showWord ? (
        <Text variant="heading" style={{ letterSpacing: -0.4 }}>
          MotoCare
        </Text>
      ) : null}
    </View>
  );
}
