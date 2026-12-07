import { useRouter } from 'expo-router';
import { AlertTriangle, Fuel, Plus, TrendingDown, TrendingUp, History } from 'lucide-react-native';
import React, { useState } from 'react';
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
import { Segmented } from '@/components/ui/Segmented';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { Sparkline } from '@/components/ui/Sparkline';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import type { FuelStats } from '@/domain/fuel';
import type { ConsumptionTrend, FuelPeriod } from '@/domain/fuelAnalysis';
import { RangeCard } from '@/features/dashboard/cards';
import { useFormat } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { MonthBars } from './charts';
import { insufficiencyMessage } from './meta';
import { useResyncFuelExpenses } from './queries';
import { FuelRow } from './rows';
import { useFuelData } from './useFuelData';

function Skeletons() {
  return (
    <View style={{ gap: spacing.lg }} accessibilityLabel="loading" testID="fuel-skeleton">
      <Card style={{ gap: spacing.md }}><Skeleton width="45%" height={18} /><Skeleton height={120} /></Card>
      <Card style={{ gap: spacing.md }}><Skeleton width="40%" height={18} /><Skeleton height={70} /></Card>
      <Card style={{ gap: spacing.md }}><Skeleton width="50%" height={18} /><Skeleton height={90} /></Card>
    </View>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: '48%', flexGrow: 1, backgroundColor: colors.surfaceSunken, borderRadius: radius.md, padding: spacing.md, gap: 2 }}>
      <Text variant="overline" tone="tertiary" numberOfLines={1}>{label}</Text>
      <Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

/** Explains exactly what is missing before consumption can be measured. Never shows a number it cannot back. */
export function InsufficientData({ stats, onAdd }: { stats: Pick<FuelStats, 'reason' | 'fillCount' | 'fullFills' | 'ignoredFills'>; onAdd?: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const msg = insufficiencyMessage(stats);
  return (
    <View style={{ gap: spacing.md }} testID="fuel-insufficient">
      <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
        <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon icon={Fuel} size={20} tone="accent" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong">{t('fuel.insufficient.title')}</Text>
          <Text variant="body" tone="secondary">{t(msg.key, { count: msg.count })}</Text>
          {stats.ignoredFills > 0 ? <Text variant="caption" tone="warning">{t('fuel.stats.ignored', { count: stats.ignoredFills })}</Text> : null}
        </View>
      </View>
      {onAdd ? <Button label={t('fuel.insufficient.cta')} icon={Plus} variant="secondary" fullWidth onPress={onAdd} /> : null}
    </View>
  );
}

function ConsumptionCard({ stats, trend, onAdd }: { stats: FuelStats; trend: ConsumptionTrend | null; onAdd: () => void }) {
  const { t } = useTranslation();
  const f = useFormat();
  if (stats.status !== 'ok') return <Card><InsufficientData stats={stats} onAdd={onAdd} /></Card>;
  const skipped = stats.ignoredFills + stats.excludedIntervals;
  return (
    <Card style={{ gap: spacing.lg }}>
      <View style={{ gap: 2 }}>
        <Text variant="overline" tone="tertiary">{t('fuel.stats.average')}</Text>
        <Text variant="numeric" testID="fuel-avg" style={{ fontSize: 30, lineHeight: 36 }}>{f.consumption(stats.avgLPer100 ?? 0)}</Text>
        <Text variant="caption" tone="tertiary">{t('fuel.stats.intervals', { count: stats.intervals.length })}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Metric label={t('fuel.stats.last')} value={f.consumption(stats.lastLPer100 ?? 0)} />
        <Metric label={t('fuel.stats.costPerKm')} value={`${f.number(stats.costPerKm ?? 0, 2)} DH`} />
        <Metric label={t('fuel.stats.avgPrice')} value={t('fuel.perL', { value: `${f.number(stats.avgPricePerLiter ?? 0, 2)} DH` })} />
        <Metric label={t('fuel.stats.totalLiters')} value={f.liters(stats.totalLiters, 1)} />
      </View>
      <Sparkline values={stats.intervals.slice(-12).map((i) => i.lPer100)} />
      {trend ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Icon icon={trend.direction === 'down' ? TrendingDown : TrendingUp} size={16} tone={trend.direction === 'up' ? 'warning' : trend.direction === 'down' ? 'success' : 'textTertiary'} />
          <Text variant="caption" tone="secondary" style={{ flex: 1 }}>
            {t(trend.direction === 'up' ? 'fuel.stats.trendUp' : trend.direction === 'down' ? 'fuel.stats.trendDown' : 'fuel.stats.trendStable', { pct: Math.abs(trend.deltaPct) })}
          </Text>
        </View>
      ) : <Text variant="caption" tone="tertiary">{t('fuel.stats.trendNeed')}</Text>}
      <Text variant="caption" tone="tertiary">
        {t('fuel.stats.method')}
        {skipped > 0 ? ` ${stats.ignoredFills > 0 ? t('fuel.stats.ignored', { count: stats.ignoredFills }) : ''}${stats.excludedIntervals > 0 ? ` ${t('fuel.stats.excluded', { count: stats.excludedIntervals })}` : ''}` : ''}
      </Text>
    </Card>
  );
}

type View_ = NonNullable<ReturnType<typeof useFuelData>['view']>;

function SpendingCard({ view }: { view: View_ }) {
  const { t } = useTranslation();
  const f = useFormat();
  const [period, setPeriod] = useState<FuelPeriod>('month');
  const s = view.summaries[period];
  const p = view.price;
  return (
    <Card style={{ gap: spacing.lg }}>
      <Segmented<FuelPeriod>
        value={period} onChange={setPeriod}
        options={(['month', '3months', 'year', 'all'] as const).map((k) => ({ value: k, label: t(`fuel.spending.periods.${k}`) }))}
      />
      <View style={{ gap: 2 }}>
        <Text variant="overline" tone="tertiary">{t('fuel.spending.total')}</Text>
        <Text variant="numeric" testID="fuel-spent" style={{ fontSize: 30, lineHeight: 36 }}>{f.money(s.spent)}</Text>
        {s.fills === 0 ? <Text variant="caption" tone="secondary">{t('fuel.spending.empty')}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Metric label={t('fuel.spending.liters')} value={f.liters(s.liters, 1)} />
        <Metric label={t('fuel.spending.fills')} value={String(s.fills)} />
        <Metric label={t('fuel.spending.avgPrice')} value={s.avgPricePerLiter != null ? t('fuel.perL', { value: `${f.number(s.avgPricePerLiter, 2)} DH` }) : '—'} />
        <Metric label={t('fuel.stats.costPerKm')} value={view.stats.costPerKm != null ? `${f.number(view.stats.costPerKm, 2)} DH` : '—'} />
      </View>
      <View style={{ gap: spacing.sm }}>
        <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('fuel.spending.chart')}</Text>
        <MonthBars months={view.months} />
      </View>
      {p ? <Text variant="caption" tone="tertiary">{t(p.direction === 'up' ? 'fuel.spending.priceUp' : p.direction === 'down' ? 'fuel.spending.priceDown' : 'fuel.spending.priceStable', { pct: Math.abs(p.deltaPct) })}</Text> : null}
    </Card>
  );
}

function SyncBanner({ count, motorcycleId }: { count: number; motorcycleId: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const resync = useResyncFuelExpenses();
  const run = async () => {
    try {
      await resync.mutateAsync(motorcycleId);
      toast.success(t('fuel.sync.done'));
    } catch {
      toast.error(t('fuel.sync.failed'));
    }
  };
  return (
    <Card style={{ gap: spacing.md, borderColor: colors.warning }} testID="fuel-sync-banner">
      <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
        <Icon icon={AlertTriangle} size={22} tone="warning" />
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">{t('fuel.sync.title')}</Text>
          <Text variant="caption" tone="secondary">{t('fuel.sync.body', { count })}</Text>
        </View>
      </View>
      <Button label={t('fuel.sync.action')} variant="secondary" fullWidth loading={resync.isPending} onPress={() => void run()} />
    </Card>
  );
}

/** The dedicated fuel screen: range, consumption (full-to-full), spending and the latest fill-ups. */
export function FuelHome({ headerLeft }: { headerLeft?: React.ReactNode } = {}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { moto, view, isLoading, isError, isRefetching, refetch, isPending } = useFuelData();
  const add = () => router.push('/fuel/new');
  const title = t('fuel.title');

  if (isLoading || isPending) return <Screen title={title} subtitle="MotoCare"><Skeletons /></Screen>;
  if (isError) return <Screen title={title} subtitle="MotoCare"><Card><ErrorState title={t('fuel.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  if (!moto) {
    return (
      <Screen title={title} subtitle="MotoCare">
        <Card><EmptyState icon={Fuel} title={t('fuel.noBikeTitle')} body={t('fuel.noBikeBody')} action={{ label: t('garage.add'), icon: Plus, onPress: () => router.push('/garage/new') }} /></Card>
      </Screen>
    );
  }
  if (!view) return <Screen title={title} subtitle="MotoCare"><Skeletons /></Screen>;

  const section = (i: number, node: React.ReactNode) => <Animated.View key={i} entering={FadeInDown.delay(Math.min(i, 5) * 60).duration(320)}>{node}</Animated.View>;
  const recent = view.records.slice(0, 5);
  const open = (id: string) => router.push({ pathname: '/fuel/[id]', params: { id } });
  const driftCount = view.drift && !view.drift.ok ? view.drift.missing.length + view.drift.mismatched.length : 0;

  return (
    <Screen
      title={title}
      subtitle={`${moto.brand} ${moto.model}`}
      headerLeft={headerLeft}
      refreshing={isRefetching}
      onRefresh={refetch}
      headerRight={<IconButton icon={Plus} label={t('fuel.add')} tone="accent" onPress={add} />}
    >
      <View style={{ gap: spacing.xl }}>
        {driftCount > 0 ? section(0, <SyncBanner count={driftCount} motorcycleId={moto.id} />) : null}
        {section(1, <RangeCard data={{ range: view.range }} moto={moto} />)}
        {section(2, (
          <View>
            <SectionHeader title={t('fuel.sections.consumption')} />
            <ConsumptionCard stats={view.stats} trend={view.trend} onAdd={add} />
          </View>
        ))}
        {view.records.length > 0 ? section(3, (
          <View>
            <SectionHeader title={t('fuel.sections.spending')} />
            <SpendingCard view={view} />
          </View>
        )) : null}
        {section(4, (
          <View>
            <SectionHeader title={t('fuel.sections.recent')} actionLabel={view.records.length > recent.length ? t('fuel.viewAll') : undefined} onAction={() => router.push('/fuel/history')} />
            {recent.length > 0 ? (
              <Card padded={false}>
                {recent.map((r, i) => <FuelRow key={r.id} record={r} lPer100={view.consumptionAt.get(r.odometer)} last={i === recent.length - 1} onPress={() => open(r.id)} />)}
              </Card>
            ) : (
              <Card><EmptyState icon={Fuel} title={t('fuel.emptyTitle')} body={t('fuel.emptyBody')} action={{ label: t('fuel.add'), icon: Plus, onPress: add }} /></Card>
            )}
          </View>
        ))}
        {section(5, (
          <View style={{ gap: spacing.md }}>
            <Button label={t('fuel.add')} icon={Plus} size="lg" fullWidth onPress={add} />
            {view.records.length > 0 ? <Card padded={false}><ListRow icon={History} title={t('fuel.manage')} onPress={() => router.push('/fuel/history')} last /></Card> : null}
          </View>
        ))}
      </View>
    </Screen>
  );
}
