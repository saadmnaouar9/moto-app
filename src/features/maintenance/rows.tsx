import { Check, ChevronLeft, ChevronRight, Paperclip } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, View } from 'react-native';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { PressableScale } from '@/components/ui/PressableScale';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import type { DueInfo, MaintenanceStatus } from '@/domain/maintenance';
import type { MaintenanceRecord, ServiceType } from '@/domain/types';
import { dueText } from '@/features/dashboard/cards';
import { useFormat } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { SERVICE_ICON } from './meta';

export const STATUS_TONE: Record<MaintenanceStatus, BadgeTone> = { overdue: 'danger', dueSoon: 'warning', upcoming: 'neutral' };

export function ServiceBubble({ type, tone = 'accent', size = 40 }: { type: ServiceType; tone?: 'accent' | 'danger' | 'warning' | 'success'; size?: number }) {
  const { colors } = useTheme();
  const bg = { accent: colors.accentSoft, danger: colors.dangerSoft, warning: colors.warningSoft, success: colors.successSoft }[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: radius.md, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon icon={SERVICE_ICON[type]} size={Math.round(size * 0.5)} tone={tone === 'accent' ? 'accent' : tone} />
    </View>
  );
}

/** A reminder with its live status, due text and progress through the current cycle. */
export function ReminderRow({ info, onPress, onDone }: { info: DueInfo; onPress: () => void; onDone?: () => void }) {
  const { t } = useTranslation();
  const f = useFormat();
  const { colors } = useTheme();
  const barTone = info.status === 'overdue' ? 'danger' : info.status === 'dueSoon' ? 'warning' : 'accent';
  const bubble = info.status === 'overdue' ? 'danger' : info.status === 'dueSoon' ? 'warning' : 'accent';
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: info.status === 'overdue' ? colors.danger : colors.border, overflow: 'hidden' }}>
      <PressableScale accessibilityLabel={`${info.schedule.title}, ${t(`dashboard.status.${info.status}`)}`} haptic="tap" scaleTo={0.99} onPress={onPress} style={{ padding: spacing.lg, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <ServiceBubble type={info.schedule.serviceType} tone={bubble} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="bodyStrong" numberOfLines={1}>{info.schedule.title}</Text>
            <Text variant="caption" tone={info.status === 'overdue' ? 'danger' : 'secondary'} numberOfLines={2}>{dueText(info, t, f)}</Text>
          </View>
          <Badge label={t(`dashboard.status.${info.status}`)} tone={STATUS_TONE[info.status]} />
        </View>
        <ProgressBar value={info.progress} tone={barTone} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text variant="caption" tone="tertiary">{info.dueMileage != null ? f.km(info.dueMileage) : ''}</Text>
          <Text variant="caption" tone="tertiary">{info.dueOn ? f.date(info.dueOn) : ''}</Text>
        </View>
      </PressableScale>
      {onDone ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, padding: spacing.sm }}>
          <Button label={t('maintenance.reminders.markDone')} icon={Check} variant="ghost" size="sm" fullWidth onPress={onDone} />
        </View>
      ) : null}
    </View>
  );
}

/** One line of service history. */
export function RecordRow({ record, onPress, last }: { record: MaintenanceRecord; onPress: () => void; last?: boolean }) {
  const { t } = useTranslation();
  const f = useFormat();
  const { colors } = useTheme();
  const sub = [t(`maintenance.types.${record.serviceType}`), record.provider].filter(Boolean).join(' · ');
  return (
    <PressableScale
      accessibilityLabel={`${record.title}, ${f.date(record.performedOn)}, ${record.cost > 0 ? f.money(record.cost) : ''}`} haptic="tap" scaleTo={0.99} onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}
    >
      <ServiceBubble type={record.serviceType} tone={record.serviceType === 'repair' ? 'warning' : 'accent'} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong" numberOfLines={1}>{record.title}</Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>{sub}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text variant="caption" tone="tertiary">{f.date(record.performedOn)} · {f.km(record.mileage)}</Text>
          {record.receiptPath ? <Icon icon={Paperclip} size={12} tone="textTertiary" /> : null}
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        {record.cost > 0 ? <Text variant="bodyStrong">{f.money(record.cost)}</Text> : null}
        <Icon icon={I18nManager.isRTL ? ChevronLeft : ChevronRight} size={16} tone="textTertiary" />
      </View>
    </PressableScale>
  );
}
