import { useRouter } from 'expo-router';
import { BellRing, Plus } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { ReminderRow, ServiceBubble } from '@/features/maintenance/rows';
import { useMaintenanceData } from '@/features/maintenance/useMaintenanceData';
import { useFormat } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export default function RemindersScreen() {
  const { t } = useTranslation();
  const f = useFormat();
  const { colors } = useTheme();
  const router = useRouter();
  const { moto, view, isLoading, isError, refetch } = useMaintenanceData();
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/maintenance" /></View>;
  const title = t('maintenance.reminders.title');
  if (isLoading || (moto && !view && !isError)) return <Screen title={title} headerLeft={back}><Skeleton height={110} rounded={14} /><View style={{ height: 12 }} /><Skeleton height={110} rounded={14} /></Screen>;
  if (isError) return <Screen title={title} headerLeft={back}><Card><ErrorState title={t('maintenance.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  if (!moto || !view) return <Screen title={title} headerLeft={back}><Card><EmptyState title={t('maintenance.noBikeTitle')} body={t('maintenance.noBikeBody')} /></Card></Screen>;

  const add = () => router.push('/service/reminders/new');
  const open = (id: string) => router.push({ pathname: '/service/reminders/[id]', params: { id } });
  const empty = view.ranked.length === 0 && view.inactive.length === 0;
  return (
    <Screen title={title} subtitle={`${moto.brand} ${moto.model}`} headerLeft={back} headerRight={<IconButton icon={Plus} label={t('maintenance.addReminder')} tone="accent" onPress={add} />}>
      {empty ? (
        <Card><EmptyState icon={BellRing} title={t('maintenance.reminders.emptyTitle')} body={t('maintenance.reminders.emptyBody')} action={{ label: t('maintenance.addReminder'), icon: Plus, onPress: add }} /></Card>
      ) : (
        <View style={{ gap: spacing.xl }}>
          <View style={{ gap: spacing.md }}>
            {view.ranked.map((d) => <ReminderRow key={d.schedule.id} info={d} onPress={() => open(d.schedule.id)} onDone={() => router.push({ pathname: '/service/new', params: { scheduleId: d.schedule.id } })} />)}
          </View>
          {view.inactive.length > 0 ? (
            <View>
              <SectionHeader title={t('maintenance.reminders.paused')} />
              <View style={{ gap: spacing.sm }}>
                {view.inactive.map((s) => (
                  <PressableScale key={s.id} accessibilityLabel={`${s.title}, ${t('maintenance.reminders.inactive')}`} haptic="tap" onPress={() => open(s.id)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border }}>
                    <ServiceBubble type={s.serviceType} />
                    <View style={{ flex: 1 }}>
                      <Text variant="bodyStrong" numberOfLines={1}>{s.title}</Text>
                      <Text variant="caption" tone="secondary" numberOfLines={1}>
                        {[s.intervalKm != null ? t('maintenance.reminders.every', { value: f.km(s.intervalKm) }) : null, s.intervalDays != null ? t('maintenance.reminders.every', { value: t('dashboard.days', { count: s.intervalDays }) }) : null].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <Badge label={t('maintenance.reminders.inactive')} />
                  </PressableScale>
                ))}
              </View>
            </View>
          ) : null}
          <Button label={t('maintenance.addReminder')} icon={Plus} variant="secondary" fullWidth onPress={add} />
        </View>
      )}
    </Screen>
  );
}
