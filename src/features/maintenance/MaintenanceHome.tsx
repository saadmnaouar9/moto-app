import { useRouter } from 'expo-router';
import { BellRing, CheckCircle2, Plus, Wrench } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ListRow } from '@/components/ui/ListRow';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { StackedBar } from '@/components/ui/StackedBar';
import { Text } from '@/components/ui/Text';
import type { MaintenanceStats } from '@/domain/maintenance';
import { useFormat } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { RecordRow, ReminderRow } from './rows';
import { useMaintenanceData } from './useMaintenanceData';

function Skeletons() {
  return (
    <View style={{ gap: spacing.lg }} accessibilityLabel="loading" testID="maintenance-skeleton">
      <Skeleton width="45%" height={22} />
      {[0, 1].map((i) => <Card key={i} style={{ gap: spacing.md }}><Skeleton width="55%" height={16} /><Skeleton height={8} /><Skeleton width="30%" height={12} /></Card>)}
      <Card style={{ gap: spacing.md }}><Skeleton width="40%" height={16} /><Skeleton height={60} /></Card>
    </View>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: '48%', flexGrow: 1, backgroundColor: colors.surfaceSunken, borderRadius: radius.md, padding: spacing.md, gap: 2 }}>
      <Text variant="overline" tone="tertiary" numberOfLines={1}>{label}</Text>
      <Text variant="bodyStrong" numberOfLines={1}>{value}</Text>
    </View>
  );
}

const TYPE_COLOR_COUNT = 7;

function StatsCard({ stats }: { stats: MaintenanceStats }) {
  const { t } = useTranslation();
  const f = useFormat();
  const { colors } = useTheme();
  if (stats.count === 0) {
    return <Card><Text variant="body" tone="secondary">{t('maintenance.stats.empty')}</Text></Card>;
  }
  const top = stats.byType.slice(0, TYPE_COLOR_COUNT);
  const sum = stats.byType.reduce((s, x) => s + x.total, 0);
  return (
    <Card style={{ gap: spacing.lg }}>
      <View style={{ gap: 2 }}>
        <Text variant="overline" tone="tertiary">{t('maintenance.stats.total')}</Text>
        <Text variant="numeric" style={{ fontSize: 30, lineHeight: 36 }}>{f.money(stats.totalSpent)}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Metric label={t('maintenance.stats.thisYear')} value={f.money(stats.yearSpent)} />
        <Metric label={t('maintenance.stats.count')} value={String(stats.count)} />
        <Metric label={t('maintenance.stats.average')} value={stats.averageCost != null ? f.money(stats.averageCost) : '—'} />
        <Metric label={t('maintenance.stats.costPerKm')} value={stats.costPerKm != null ? f.money(stats.costPerKm) : '—'} />
      </View>
      {top.length > 0 ? (
        <View style={{ gap: spacing.md }}>
          <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('maintenance.stats.byCategory')}</Text>
          <StackedBar segments={top.map((x, i) => ({ share: x.total / sum, color: colors.chart[i % colors.chart.length] }))} />
          <View style={{ gap: spacing.sm }}>
            {top.map((x, i) => (
              <View key={x.type} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.chart[i % colors.chart.length] }} />
                <Text variant="body" tone="secondary" style={{ flex: 1 }} numberOfLines={1}>{t(`maintenance.types.${x.type}`)}</Text>
                <Text variant="bodyStrong">{f.money(x.total)}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {stats.lastServiceOn ? (
        <Text variant="caption" tone="tertiary">{t('maintenance.stats.lastService')} : {f.date(stats.lastServiceOn)}{stats.lastServiceMileage != null ? ` · ${f.km(stats.lastServiceMileage)}` : ''}</Text>
      ) : null}
    </Card>
  );
}

/** The Maintenance tab: what needs attention, what is coming, what it has cost, and the latest history. */
export function MaintenanceHome() {
  const { t } = useTranslation();
  const router = useRouter();
  const { moto, view, isLoading, isError, isRefetching, refetch, isPending } = useMaintenanceData();

  const add = () => router.push('/service/new');
  const title = t('maintenance.title');

  if (isLoading || isPending) return <Screen title={title} subtitle="MotoCare"><Skeletons /></Screen>;
  if (isError) return <Screen title={title} subtitle="MotoCare"><Card><ErrorState title={t('maintenance.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  if (!moto) {
    return (
      <Screen title={title} subtitle="MotoCare">
        <Card><EmptyState icon={Wrench} title={t('maintenance.noBikeTitle')} body={t('maintenance.noBikeBody')} action={{ label: t('garage.add'), icon: Plus, onPress: () => router.push('/garage/new') }} /></Card>
      </Screen>
    );
  }
  if (!view) return <Screen title={title} subtitle="MotoCare"><Skeletons /></Screen>;

  const section = (i: number, node: React.ReactNode) => <Animated.View key={i} entering={FadeInDown.delay(Math.min(i, 5) * 60).duration(320)}>{node}</Animated.View>;
  const openReminder = (id: string) => router.push({ pathname: '/service/reminders/[id]', params: { id } });
  const markDone = (id: string) => router.push({ pathname: '/service/new', params: { scheduleId: id } });
  const hasReminders = view.ranked.length > 0;
  const recent = view.records.slice(0, 4);

  return (
    <Screen
      title={title}
      subtitle={`${moto.brand} ${moto.model}`}
      refreshing={isRefetching}
      onRefresh={refetch}
      headerRight={<IconButton icon={Plus} label={t('maintenance.add')} tone="accent" onPress={add} />}
    >
      <View style={{ gap: spacing.xl }}>
        {section(0, (
          <View>
            <SectionHeader title={t('maintenance.sections.overdue')} />
            {view.overdue.length > 0 ? (
              <View style={{ gap: spacing.md }}>{view.overdue.map((d) => <ReminderRow key={d.schedule.id} info={d} onPress={() => openReminder(d.schedule.id)} onDone={() => markDone(d.schedule.id)} />)}</View>
            ) : (
              <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Icon icon={hasReminders ? CheckCircle2 : BellRing} size={22} tone={hasReminders ? 'success' : 'textTertiary'} />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">{hasReminders ? t('maintenance.allGoodTitle') : t('maintenance.noRemindersTitle')}</Text>
                  <Text variant="caption" tone="secondary">{hasReminders ? t('maintenance.allGoodBody') : t('maintenance.noRemindersBody')}</Text>
                </View>
              </Card>
            )}
          </View>
        ))}

        {view.upcoming.length > 0 ? section(1, (
          <View>
            <SectionHeader title={t('maintenance.sections.upcoming')} actionLabel={t('maintenance.manageReminders')} onAction={() => router.push('/service/reminders')} />
            <View style={{ gap: spacing.md }}>{view.upcoming.map((d) => <ReminderRow key={d.schedule.id} info={d} onPress={() => openReminder(d.schedule.id)} onDone={d.status === 'dueSoon' ? () => markDone(d.schedule.id) : undefined} />)}</View>
          </View>
        )) : null}

        {section(2, (
          <View>
            <SectionHeader title={t('maintenance.sections.stats')} />
            <StatsCard stats={view.stats} />
          </View>
        ))}

        {section(3, (
          <View>
            <SectionHeader title={t('maintenance.sections.recent')} actionLabel={view.records.length > recent.length ? t('maintenance.viewAll') : undefined} onAction={() => router.push('/service/history')} />
            {recent.length > 0 ? (
              <Card padded={false}>
                {recent.map((r, i) => <RecordRow key={r.id} record={r} last={i === recent.length - 1} onPress={() => router.push({ pathname: '/service/[id]', params: { id: r.id } })} />)}
              </Card>
            ) : (
              <Card><EmptyState icon={Wrench} title={t('maintenance.noRecordsTitle')} body={t('maintenance.noRecordsBody')} action={{ label: t('maintenance.add'), icon: Plus, onPress: add }} /></Card>
            )}
          </View>
        ))}

        {section(4, (
          <View style={{ gap: spacing.md }}>
            <Button label={t('maintenance.add')} icon={Plus} size="lg" fullWidth onPress={add} />
            <Card padded={false}>
              <ListRow icon={BellRing} title={t('maintenance.manageReminders')} onPress={() => router.push('/service/reminders')} last />
            </Card>
          </View>
        ))}
      </View>
    </Screen>
  );
}
