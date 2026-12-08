import { useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/layout/Screen';
import { BikeArt } from '@/components/ui/BikeArt';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { buildDashboard } from '@/domain/dashboard';
import { toISODate } from '@/domain/dates';
import { summarizeDocuments } from '@/domain/documents';
import { useDocuments } from '@/features/documents/queries';
import { useMotorcycleBundle, useSelectedMotorcycle } from '@/features/garage/queries';
import { useAuth } from '@/store/auth';
import { spacing } from '@/theme/tokens';
import { ActivityCard, DocumentsCard, FuelMonthCard, FuelStatsCard, HeroCard, MonthExpensesCard, NextMaintenanceCard, QUICK_ICONS, QuickActions, RangeCard, RecentExpensesCard, TripsCard } from './cards';
import { MotorcycleSwitcher } from './MotorcycleSwitcher';

function DashboardSkeleton() {
  return (
    <View style={{ gap: spacing.lg }} accessibilityLabel="loading" testID="dashboard-skeleton">
      <Skeleton width="55%" height={28} />
      <Card padded={false}><Skeleton height={170} rounded={0} /><View style={{ padding: spacing.lg, gap: spacing.sm }}><Skeleton width="40%" height={12} /><Skeleton width="60%" height={30} /></View></Card>
      {[0, 1, 2].map((i) => <Card key={i} style={{ gap: spacing.md }}><Skeleton width="35%" height={14} /><Skeleton height={48} /><Skeleton width="70%" height={12} /></Card>)}
    </View>
  );
}

/** Each figure below comes from `buildDashboard` (pure, unit-tested) over the selected motorcycle's real records. */
export function Dashboard() {
  const { t } = useTranslation();
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const mode = useAuth((s) => s.mode);
  const { motorcycles, selected, select, isPending, isError, refetch, isRefetching } = useSelectedMotorcycle();
  const bundle = useMotorcycleBundle(selected?.id ?? null);
  const docs = useDocuments();
  const today = toISODate(new Date());
  const docSummary = useMemo(() => summarizeDocuments((docs.data ?? []).filter((d) => d.motorcycleId === null || d.motorcycleId === selected?.id), today), [docs.data, selected?.id, today]);

  const data = useMemo(
    () =>
      selected && bundle.ready
        ? buildDashboard({ motorcycle: selected, schedules: bundle.schedules!, maintenance: bundle.maintenance!, fuel: bundle.fuel!, trips: bundle.trips!, expenses: bundle.expenses! })
        : null,
    [selected, bundle.ready, bundle.schedules, bundle.maintenance, bundle.fuel, bundle.trips, bundle.expenses],
  );

  const firstName = user?.displayName?.trim().split(/\s+/)[0];
  const greeting = firstName ? t('dashboard.greetingNamed', { name: firstName }) : t('dashboard.greeting');
  const refresh = () => void Promise.all([refetch(), bundle.refetch()]);
  const refreshing = isRefetching || bundle.isRefetching;

  if (isPending || (selected && bundle.isLoading && !data)) {
    return <Screen><DashboardSkeleton /></Screen>;
  }
  if (isError || (selected && bundle.isError && !data)) {
    return <Screen><Card><ErrorState title={t('dashboard.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refresh} /></Card></Screen>;
  }
  if (!selected || motorcycles.length === 0) {
    return (
      <Screen title="MotoCare" subtitle={t('tagline')}>
        <Card><EmptyState title={t('dashboard.noBikeTitle')} body={t('dashboard.noBikeBody')} art={<BikeArt width={160} />} action={{ label: t('garage.add'), icon: Plus, onPress: () => router.push('/garage/new') }} /></Card>
      </Screen>
    );
  }
  if (!data) return <Screen><DashboardSkeleton /></Screen>;

  const section = (i: number, node: React.ReactNode) => <Animated.View key={i} entering={FadeInDown.delay(Math.min(i, 6) * 60).duration(340)}>{node}</Animated.View>;
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <View style={{ gap: spacing.lg }}>
        <View style={{ gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="overline" tone="accent">{greeting}</Text>
            {mode === 'demo' ? <Badge label={t('dashboard.demoBanner')} tone="warning" /> : null}
          </View>
          <MotorcycleSwitcher motorcycles={motorcycles} selected={selected} onSelect={select} />
        </View>
        {section(0, <HeroCard moto={selected} onPress={() => router.push({ pathname: '/garage/[id]', params: { id: selected.id } })} />)}
        {section(1, <RangeCard data={data} moto={selected} />)}
        {section(2, <NextMaintenanceCard data={data} />)}
        {section(3, <MonthExpensesCard data={data} />)}
        {section(4, <RecentExpensesCard data={data} />)}
        {docs.data ? section(5, <DocumentsCard summary={docSummary} today={today} onAdd={() => router.push('/documents/new')} onOpen={(id) => (id ? router.push({ pathname: '/documents/[id]', params: { id } }) : router.push('/documents'))} />) : null}
        {section(6, <FuelMonthCard data={data} />)}
        {section(7, <FuelStatsCard data={data} />)}
        {section(8, <TripsCard data={data} />)}
        {section(9, <ActivityCard items={data.activity} />)}
        {section(10, <QuickActions actions={[
          { key: 'fuel', icon: QUICK_ICONS.fuel, label: t('dashboard.quickFuel'), onPress: () => router.push('/fuel/new') },
          { key: 'maintenance', icon: QUICK_ICONS.maintenance, label: t('dashboard.quickMaintenance'), onPress: () => router.push('/service/new') },
          { key: 'expense', icon: QUICK_ICONS.expense, label: t('dashboard.quickExpense'), onPress: () => router.push('/expense/new') },
          { key: 'trip', icon: QUICK_ICONS.trip, label: t('dashboard.quickTrip'), onPress: () => router.push('/trip/track') },
        ]} />)}
      </View>
    </Screen>
  );
}
