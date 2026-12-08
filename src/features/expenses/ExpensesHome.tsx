import { useRouter } from 'expo-router';
import { FileDown, FolderOpen, History, Plus, Wallet } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { ListRow } from '@/components/ui/ListRow';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Segmented } from '@/components/ui/Segmented';
import { Skeleton } from '@/components/ui/Skeleton';
import { StackedBar } from '@/components/ui/StackedBar';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import type { ExpensePeriod, PeriodSummary } from '@/domain/expenses';
import { MonthBars } from '@/features/fuel/charts';
import { useFormat } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { useCsvExport } from './useCsvExport';
import { categoryColor } from './meta';
import { ExpenseRow } from './rows';
import { useExpensesData, type ExpenseScope } from './useExpensesData';

function Skeletons() {
  return (
    <View style={{ gap: spacing.lg }} accessibilityLabel="loading" testID="expenses-skeleton">
      <Card style={{ gap: spacing.md }}><Skeleton width="40%" height={16} /><Skeleton height={64} /></Card>
      <Card style={{ gap: spacing.md }}><Skeleton width="50%" height={16} /><Skeleton height={90} /></Card>
      <Card style={{ gap: spacing.md }}><Skeleton width="45%" height={16} /><Skeleton height={110} /></Card>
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

function SummaryCard({ summaries, period, setPeriod }: { summaries: Record<ExpensePeriod, PeriodSummary>; period: ExpensePeriod; setPeriod: (p: ExpensePeriod) => void }) {
  const { t } = useTranslation();
  const f = useFormat();
  const s = summaries[period];
  return (
    <Card style={{ gap: spacing.lg }}>
      <Segmented<ExpensePeriod> value={period} onChange={setPeriod} options={(['month', 'year', 'all'] as const).map((k) => ({ value: k, label: t(`expenses.periods.${k}`) }))} />
      <View style={{ gap: 2 }}>
        <Text variant="overline" tone="tertiary">{t(`expenses.totals.${period}`)}</Text>
        <Text variant="numeric" testID="expenses-total" style={{ fontSize: 30, lineHeight: 36 }}>{f.money(s.total)}</Text>
        {period === 'month' && s.deltaPct != null ? <Text variant="caption" tone={s.deltaPct > 0 ? 'warning' : 'success'}>{t('expenses.vsLast', { pct: f.percent(s.deltaPct) })}</Text> : null}
        {s.count === 0 ? <Text variant="caption" tone="secondary">{t(`expenses.noneIn.${period}`)}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Metric label={t('expenses.stats.count')} value={String(s.count)} />
        <Metric label={t('expenses.stats.average')} value={s.average != null ? f.money(s.average) : '—'} />
        <Metric label={t('expenses.stats.automatic')} value={f.money(s.automaticTotal)} />
        <Metric label={t('expenses.stats.manual')} value={f.money(s.manualTotal)} />
      </View>
      {s.biggest ? <Text variant="caption" tone="tertiary">{t('expenses.stats.biggest', { value: f.money(s.biggest.amount), what: s.biggest.description || t(`categories.${s.biggest.category}`) })}</Text> : null}
    </Card>
  );
}

function BreakdownCard({ summary }: { summary: PeriodSummary }) {
  const { t } = useTranslation();
  const f = useFormat();
  const { colors } = useTheme();
  if (summary.total <= 0) return <Card><Text variant="body" tone="secondary">{t('expenses.breakdownEmpty')}</Text></Card>;
  return (
    <Card style={{ gap: spacing.md }} testID="expenses-breakdown">
      <StackedBar segments={summary.byCategory.map((c) => ({ share: c.share, color: categoryColor(c.category, colors.chart) }))} height={10} />
      <View style={{ gap: spacing.sm }}>
        {summary.byCategory.map((c) => (
          <View key={c.category} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: categoryColor(c.category, colors.chart) }} />
            <Text variant="body" tone="secondary" style={{ flex: 1 }}>{t(`categories.${c.category}`)}</Text>
            <Text variant="caption" tone="tertiary">{Math.round(c.share * 100)} %</Text>
            <Text variant="bodyStrong" style={{ minWidth: 84, textAlign: 'right' }}>{f.money(c.amount)}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

/** The Expenses tab: period totals, category breakdown, 6-month trend, recent expenses and quick access to history / documents / export. */
export function ExpensesHome() {
  const { t } = useTranslation();
  const f = useFormat();
  const router = useRouter();
  const { view, moto, nameOf, scope, setScope, isLoading, isError, isRefetching, refetch } = useExpensesData();
  const [period, setPeriod] = useState<ExpensePeriod>('month');
  const exporter = useCsvExport(nameOf);
  const title = t('expenses.title');
  const add = () => router.push('/expense/new');

  if (isLoading) return <Screen title={title} subtitle="MotoCare"><Skeletons /></Screen>;
  if (isError) return <Screen title={title} subtitle="MotoCare"><Card><ErrorState title={t('expenses.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  if (!view) return <Screen title={title} subtitle="MotoCare"><Skeletons /></Screen>;

  const section = (i: number, node: React.ReactNode) => <Animated.View key={i} entering={FadeInDown.delay(Math.min(i, 5) * 60).duration(320)}>{node}</Animated.View>;
  const recent = view.list.slice(0, 5);
  const s = view.summaries[period];
  const hasAny = view.all.length > 0;

  return (
    <Screen title={title} subtitle={scope === 'moto' && moto ? `${moto.brand} ${moto.model}` : t('expenses.allMotorcycles')} refreshing={isRefetching} onRefresh={refetch}
      headerRight={<IconButton icon={Plus} label={t('expenses.add')} tone="accent" onPress={add} />}>
      <View style={{ gap: spacing.xl }}>
        {moto ? section(0, (
          <Segmented<ExpenseScope> value={scope} onChange={setScope} options={[{ value: 'all', label: t('expenses.scope.all') }, { value: 'moto', label: t('expenses.scope.moto', { name: moto.model }) }]} />
        )) : null}
        {!hasAny ? section(1, (
          <Card><EmptyState icon={Wallet} title={t('expenses.emptyTitle')} body={t('expenses.emptyBody')} action={{ label: t('expenses.add'), icon: Plus, onPress: add }} /></Card>
        )) : (
          <>
            {section(1, <SummaryCard summaries={view.summaries} period={period} setPeriod={setPeriod} />)}
            {section(2, (
              <View>
                <SectionHeader title={t('expenses.sections.breakdown')} />
                <BreakdownCard summary={s} />
              </View>
            ))}
            {section(3, (
              <View>
                <SectionHeader title={t('expenses.sections.trend')} />
                <Card style={{ gap: spacing.md }}>
                  <MonthBars months={view.months.map((m) => ({ key: m.key, spent: m.total }))} />
                  <Text variant="caption" tone="tertiary">{view.monthlyAverage != null ? t('expenses.trendAverage', { value: f.money(view.monthlyAverage) }) : t('expenses.trendNeedMore')}</Text>
                </Card>
              </View>
            ))}
            {section(4, (
              <View>
                <SectionHeader title={t('expenses.sections.recent')} actionLabel={view.list.length > recent.length ? t('expenses.viewAll') : undefined} onAction={() => router.push('/expense/history')} />
                {recent.length > 0 ? (
                  <Card padded={false}>{recent.map((e, i) => <ExpenseRow key={e.id} expense={e} motorcycle={nameOf(e.motorcycleId)} last={i === recent.length - 1} onPress={() => router.push({ pathname: '/expense/[id]', params: { id: e.id } })} />)}</Card>
                ) : <Card><Text variant="body" tone="secondary">{t('expenses.noneForScope')}</Text></Card>}
              </View>
            ))}
          </>
        )}
        {section(5, (
          <View style={{ gap: spacing.md }}>
            <Button label={t('expenses.add')} icon={Plus} size="lg" fullWidth onPress={add} />
            <Card padded={false}>
              <ListRow icon={History} title={t('expenses.manage')} subtitle={t('expenses.manageHint')} onPress={() => router.push('/expense/history')} />
              <ListRow icon={FolderOpen} title={t('documents.title')} subtitle={t('documents.entryHint')} onPress={() => router.push('/documents')} last={!hasAny} />
              {hasAny ? <ListRow icon={FileDown} title={t('expenses.export')} subtitle={t('expenses.exportHint')} onPress={() => void exporter(view.list).then((ok) => ok && toast.success(t('expenses.exported')))} last /> : null}
            </Card>
          </View>
        ))}
      </View>
    </Screen>
  );
}
