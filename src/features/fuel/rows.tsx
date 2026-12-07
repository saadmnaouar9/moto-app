import { ChevronLeft, ChevronRight, Droplet, Fuel, Paperclip } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { PressableScale } from '@/components/ui/PressableScale';
import { Text } from '@/components/ui/Text';
import type { FuelRecord } from '@/domain/types';
import { useFormat } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

/** Full fills are solid accent; partial fills are dashed + amber, so the two can never be confused at a glance. */
export function FillBubble({ full, size = 40 }: { full: boolean; size?: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: size, height: size, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
        backgroundColor: full ? colors.accentSoft : colors.warningSoft,
        borderWidth: full ? 0 : 1.5, borderStyle: 'dashed', borderColor: colors.warning,
      }}
    >
      <Icon icon={full ? Fuel : Droplet} size={Math.round(size * 0.5)} tone={full ? 'accent' : 'warning'} />
    </View>
  );
}

export function FillBadge({ full }: { full: boolean }) {
  const { t } = useTranslation();
  return <Badge label={t(full ? 'fuel.fullShort' : 'fuel.partialShort')} tone={full ? 'success' : 'warning'} />;
}

/** One line of fuel history. `lPer100` is shown only for a full fill that closes a valid measured interval. */
export function FuelRow({ record, lPer100, onPress, last }: { record: FuelRecord; lPer100?: number; onPress: () => void; last?: boolean }) {
  const { t } = useTranslation();
  const f = useFormat();
  const { colors } = useTheme();
  const when = record.filledTime ? t('fuel.at', { date: f.date(record.filledOn), time: record.filledTime }) : f.date(record.filledOn);
  const kind = t(record.isFullTank ? 'fuel.full' : 'fuel.partial');
  return (
    <PressableScale
      accessibilityLabel={`${kind}, ${when}, ${f.liters(record.liters, 2)}, ${f.money(record.totalPrice)}`} haptic="tap" scaleTo={0.99} onPress={onPress}
      testID={`fuel-row-${record.id}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}
    >
      <FillBubble full={record.isFullTank} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{f.liters(record.liters, 2)}</Text>
          <FillBadge full={record.isFullTank} />
        </View>
        <Text variant="caption" tone="secondary" numberOfLines={1}>{[record.station, t('fuel.perL', { value: f.money(record.pricePerLiter) })].filter(Boolean).join(' · ')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text variant="caption" tone="tertiary" numberOfLines={1} style={{ flexShrink: 1 }}>{when} · {f.km(record.odometer)}</Text>
          {record.receiptPath ? <Icon icon={Paperclip} size={12} tone="textTertiary" /> : null}
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <Text variant="bodyStrong">{f.money(record.totalPrice)}</Text>
        {lPer100 != null ? <Text variant="caption" tone="accent" style={{ fontFamily: 'Inter_600SemiBold' }}>{f.consumption(lPer100)}</Text> : null}
        <Icon icon={I18nManager.isRTL ? ChevronLeft : ChevronRight} size={16} tone="textTertiary" />
      </View>
    </PressableScale>
  );
}
