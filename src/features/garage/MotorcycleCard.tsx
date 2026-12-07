import { Check } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useFormat } from '@/lib/format';
import type { Motorcycle } from '@/domain/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { MotoPhoto } from './MotoPhoto';

export function MotorcycleCard({ moto, selected, onPress }: { moto: Motorcycle; selected: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const f = useFormat();
  const { colors } = useTheme();
  const name = `${moto.brand} ${moto.model}`;
  const meta = [moto.year, moto.engineCc ? `${moto.engineCc} ${t('garage.units.cc')}` : null].filter(Boolean).join(' · ');
  return (
    <Card
      padded={false}
      onPress={onPress}
      accessibilityLabel={`${name}, ${f.km(moto.currentMileage)}${selected ? `, ${t('garage.selected')}` : ''}`}
      style={selected ? { borderColor: colors.accent, borderWidth: 1.5 } : undefined}
    >
      <View style={{ flexDirection: 'row', alignItems: 'stretch' }}>
        <MotoPhoto path={moto.photoPath} artWidth={64} style={{ width: 104, minHeight: 96, borderTopStartRadius: radius.lg - 1, borderBottomStartRadius: radius.lg - 1 }} />
        <View style={{ flex: 1, padding: spacing.md, paddingStart: spacing.lg, gap: 4, justifyContent: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
            <Text variant="subheading" numberOfLines={1} style={{ flex: 1 }}>{name}</Text>
            {selected ? (
              <View accessibilityLabel={t('garage.selected')} style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Icon icon={Check} size={14} color={colors.onAccent} strokeWidth={3} />
              </View>
            ) : null}
          </View>
          {meta ? <Text variant="caption" tone="secondary">{meta}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 2 }}>
            <Text variant="bodyStrong">{f.km(moto.currentMileage)}</Text>
            {moto.registrationNumber ? (
              <View style={{ borderWidth: StyleSheet.hairlineWidth * 2, borderColor: colors.borderStrong, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 1 }}>
                <Text variant="caption" tone="secondary" style={{ fontSize: 11, lineHeight: 15, letterSpacing: 0.4 }}>{moto.registrationNumber}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </Card>
  );
}

