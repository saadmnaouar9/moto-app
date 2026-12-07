import { useRouter } from 'expo-router';
import { Fuel, Plus, SearchX } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import type { FuelRecord } from '@/domain/types';
import { filterFuel, isFiltering, NO_FUEL_FILTERS, type FuelFilters } from '@/domain/fuelAnalysis';
import { FuelRow } from '@/features/fuel/rows';
import { useFuelData } from '@/features/fuel/useFuelData';
import { maskDateInput, parseDateInput } from '@/lib/input';
import { spacing } from '@/theme/tokens';

export default function FuelHistory() {
  const { t } = useTranslation();
  const router = useRouter();
  const { moto, view, today, isLoading, isError, refetch } = useFuelData();
  const [filters, setFilters] = useState<FuelFilters>(NO_FUEL_FILTERS);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/fuel" /></View>;

  const applied = useMemo<FuelFilters>(() => {
    const f = parseDateInput(from);
    const e = parseDateInput(to);
    return { ...filters, from: f ?? null, to: e ?? null };
  }, [filters, from, to]);
  const results = useMemo(() => (view ? filterFuel(view.records, applied, today) : []), [view, applied, today]);

  const title = t('fuel.history.title');
  if (isLoading || (moto && !view && !isError)) return <Screen title={title} headerLeft={back}><Skeleton height={50} rounded={14} /><View style={{ height: 16 }} /><Skeleton height={220} rounded={14} /></Screen>;
  if (isError) return <Screen title={title} headerLeft={back}><Card><ErrorState title={t('fuel.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  if (!moto || !view) return <Screen title={title} headerLeft={back}><Card><EmptyState title={t('fuel.noBikeTitle')} body={t('fuel.noBikeBody')} /></Card></Screen>;

  const filtering = isFiltering(applied) || from !== '' || to !== '';
  const set = (p: Partial<FuelFilters>) => setFilters((cur) => ({ ...cur, ...p }));
  const reset = () => { setFilters(NO_FUEL_FILTERS); setFrom(''); setTo(''); };
  const add = () => router.push('/fuel/new');
  const records = view.records;
  const count = (pred: (r: FuelRecord) => boolean) => records.filter(pred).length;

  return (
    <Screen title={title} subtitle={`${moto.brand} ${moto.model}`} headerLeft={back} headerRight={<IconButton icon={Plus} label={t('fuel.add')} tone="accent" onPress={add} />}>
      {view.records.length === 0 ? (
        <Card><EmptyState icon={Fuel} title={t('fuel.emptyTitle')} body={t('fuel.emptyBody')} action={{ label: t('fuel.add'), icon: Plus, onPress: add }} /></Card>
      ) : (
        <View style={{ gap: spacing.lg }}>
          <Input label={t('fuel.history.search')} value={filters.query} onChangeText={(query) => set({ query })} returnKeyType="search" autoCapitalize="none" autoCorrect={false} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }} accessibilityLabel={t('fuel.history.filter')}>
            <Chip label={t('fuel.history.all')} selected={filters.fill === 'all'} onPress={() => set({ fill: 'all' })} count={view.records.length} />
            <Chip label={t('fuel.history.full')} selected={filters.fill === 'full'} onPress={() => set({ fill: 'full' })} count={count((r) => r.isFullTank)} />
            <Chip label={t('fuel.history.partial')} selected={filters.fill === 'partial'} onPress={() => set({ fill: 'partial' })} count={count((r) => !r.isFullTank)} />
          </View>
          <View style={{ gap: spacing.sm }}>
            <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('fuel.history.period')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {(['all', 'month', '3months', 'year'] as const).map((p) => (
                <Chip key={p} label={t(p === 'all' ? 'fuel.spending.periods.all' : `fuel.spending.periods.${p}`)} selected={filters.period === p} onPress={() => set({ period: p })} />
              ))}
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}><Input label={t('fuel.history.from')} value={from} onChangeText={(v) => setFrom(maskDateInput(v))} keyboardType="number-pad" maxLength={10} placeholder={t('fuel.form.hints.date')} /></View>
            <View style={{ flex: 1 }}><Input label={t('fuel.history.to')} value={to} onChangeText={(v) => setTo(maskDateInput(v))} keyboardType="number-pad" maxLength={10} placeholder={t('fuel.form.hints.date')} /></View>
          </View>
          <Text variant="caption" tone="tertiary" accessibilityRole="text" accessibilityLiveRegion="polite">{t('fuel.history.results', { count: results.length })}</Text>
          {results.length > 0 ? (
            <Card padded={false}>{results.map((r, i) => <FuelRow key={r.id} record={r} lPer100={view.consumptionAt.get(r.odometer)} last={i === results.length - 1} onPress={() => router.push({ pathname: '/fuel/[id]', params: { id: r.id } })} />)}</Card>
          ) : (
            <Card>
              <EmptyState icon={SearchX} title={t('fuel.history.noResultsTitle')} body={t('fuel.history.noResultsBody')} />
              {filtering ? <View style={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.lg }}><Button label={t('fuel.history.clear')} variant="secondary" fullWidth onPress={reset} /></View> : null}
            </Card>
          )}
        </View>
      )}
    </Screen>
  );
}
