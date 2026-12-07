import { useRouter } from 'expo-router';
import { Plus, Route as RouteIcon, SearchX } from 'lucide-react-native';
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
import { TRIP_TYPES } from '@/domain/types';
import { filterTrips, isFilteringTrips, NO_TRIP_FILTERS, type TripFilters } from '@/domain/trips';
import { TripRow, TRIP_ICON } from '@/features/trips/rows';
import { useTripData } from '@/features/trips/useTripData';
import { maskDateInput, parseDateInput } from '@/lib/input';
import { spacing } from '@/theme/tokens';

export default function TripHistory() {
  const { t } = useTranslation();
  const router = useRouter();
  const { moto, view, today, isLoading, isError, refetch } = useTripData();
  const [filters, setFilters] = useState<TripFilters>(NO_TRIP_FILTERS);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/trips" /></View>;

  const applied = useMemo<TripFilters>(() => ({ ...filters, from: parseDateInput(from) ?? null, to: parseDateInput(to) ?? null }), [filters, from, to]);
  const results = useMemo(() => (view ? filterTrips(view.trips, applied, today, (k) => t(`trips.types.${k}`)) : []), [view, applied, today, t]);

  const title = t('trips.history.title');
  if (isLoading || (moto && !view && !isError)) return <Screen title={title} headerLeft={back}><Skeleton height={50} rounded={14} /><View style={{ height: 16 }} /><Skeleton height={220} rounded={14} /></Screen>;
  if (isError) return <Screen title={title} headerLeft={back}><Card><ErrorState title={t('trips.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  if (!moto || !view) return <Screen title={title} headerLeft={back}><Card><EmptyState title={t('trips.noBikeTitle')} body={t('trips.noBikeBody')} /></Card></Screen>;

  const filtering = isFilteringTrips(applied) || from !== '' || to !== '';
  const set = (p: Partial<TripFilters>) => setFilters((cur) => ({ ...cur, ...p }));
  const reset = () => { setFilters(NO_TRIP_FILTERS); setFrom(''); setTo(''); };
  const add = () => router.push('/trip/new');
  const all = view.trips;

  return (
    <Screen title={title} subtitle={`${moto.brand} ${moto.model}`} headerLeft={back} headerRight={<IconButton icon={Plus} label={t('trips.add')} tone="accent" onPress={add} />}>
      {all.length === 0 ? (
        <Card><EmptyState icon={RouteIcon} title={t('trips.emptyTitle')} body={t('trips.emptyBody')} action={{ label: t('trips.add'), icon: Plus, onPress: add }} /></Card>
      ) : (
        <View style={{ gap: spacing.lg }}>
          <Input label={t('trips.history.search')} value={filters.query} onChangeText={(query) => set({ query })} returnKeyType="search" autoCapitalize="none" autoCorrect={false} />
          <View style={{ gap: spacing.sm }}>
            <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('trips.history.type')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }} accessibilityLabel={t('trips.history.filter')}>
              <Chip label={t('trips.history.all')} selected={filters.type === 'all'} onPress={() => set({ type: 'all' })} count={all.length} />
              {TRIP_TYPES.map((k) => <Chip key={k} label={t(`trips.types.${k}`)} icon={TRIP_ICON[k]} selected={filters.type === k} onPress={() => set({ type: k })} count={all.filter((x) => x.tripType === k).length} />)}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              <Chip label={t('trips.history.favorites')} selected={filters.favoritesOnly} onPress={() => set({ favoritesOnly: !filters.favoritesOnly })} count={all.filter((x) => x.isFavorite).length} />
              <Chip label={t('trips.history.gps')} selected={filters.gpsOnly} onPress={() => set({ gpsOnly: !filters.gpsOnly })} count={all.filter((x) => x.trackedWithGps).length} />
            </View>
          </View>
          <View style={{ gap: spacing.sm }}>
            <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('trips.history.period')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {(['all', 'month', '3months', 'year'] as const).map((p) => <Chip key={p} label={t(`trips.history.periods.${p}`)} selected={filters.period === p} onPress={() => set({ period: p })} />)}
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}><Input label={t('trips.history.from')} value={from} onChangeText={(v) => setFrom(maskDateInput(v))} keyboardType="number-pad" maxLength={10} placeholder={t('trips.form.hints.date')} /></View>
            <View style={{ flex: 1 }}><Input label={t('trips.history.to')} value={to} onChangeText={(v) => setTo(maskDateInput(v))} keyboardType="number-pad" maxLength={10} placeholder={t('trips.form.hints.date')} /></View>
          </View>
          <Text variant="caption" tone="tertiary" accessibilityRole="text" accessibilityLiveRegion="polite" testID="trip-results">{t('trips.history.results', { count: results.length })}</Text>
          {results.length > 0 ? (
            <Card padded={false}>{results.map((r, i) => <TripRow key={r.id} trip={r} last={i === results.length - 1} onPress={() => router.push({ pathname: '/trip/[id]', params: { id: r.id } })} />)}</Card>
          ) : (
            <Card>
              <EmptyState icon={SearchX} title={t('trips.history.noResultsTitle')} body={t('trips.history.noResultsBody')} />
              {filtering ? <View style={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.lg }}><Button label={t('trips.history.clear')} variant="secondary" fullWidth onPress={reset} /></View> : null}
            </Card>
          )}
        </View>
      )}
    </Screen>
  );
}
