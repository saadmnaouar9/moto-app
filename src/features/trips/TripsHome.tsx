import { useRouter } from 'expo-router';
import { History, Navigation, Plus, Route as RouteIcon } from 'lucide-react-native';
import React from 'react';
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
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { Badge } from '@/components/ui/Badge';
import { tripDistance } from '@/domain/trips';
import { useFormat } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { TripRow } from './rows';
import { useTracker } from './tracker';
import { useTripData } from './useTripData';

function Skeletons() {
  return (
    <View style={{ gap: spacing.lg }} accessibilityLabel="loading" testID="trips-skeleton">
      <Card style={{ gap: spacing.md }}><Skeleton width="45%" height={18} /><Skeleton height={90} /></Card>
      <Card style={{ gap: spacing.md }}><Skeleton width="40%" height={18} /><Skeleton height={120} /></Card>
    </View>
  );
}

function Metric({ label, value, testID }: { label: string; value: string; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: '48%', flexGrow: 1, backgroundColor: colors.surfaceSunken, borderRadius: radius.md, padding: spacing.md, gap: 2 }}>
      <Text variant="overline" tone="tertiary" numberOfLines={1}>{label}</Text>
      <Text variant="bodyStrong" testID={testID} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

/** The Trips tab: this month's distance, stats, favorites and recent trips for the selected motorcycle. */
export function TripsHome({ headerLeft }: { headerLeft?: React.ReactNode } = {}) {
  const { t } = useTranslation();
  const f = useFormat();
  const router = useRouter();
  const { moto, view, isLoading, isError, isRefetching, refetch, isPending } = useTripData();
  const phase = useTracker((s) => s.phase);
  const title = t('trips.title');

  if (isLoading || isPending) return <Screen title={title} subtitle="MotoCare"><Skeletons /></Screen>;
  if (isError) return <Screen title={title} subtitle="MotoCare"><Card><ErrorState title={t('trips.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  if (!moto) {
    return <Screen title={title} subtitle="MotoCare"><Card><EmptyState icon={RouteIcon} title={t('trips.noBikeTitle')} body={t('trips.noBikeBody')} action={{ label: t('garage.add'), icon: Plus, onPress: () => router.push('/garage/new') }} /></Card></Screen>;
  }
  if (!view) return <Screen title={title} subtitle="MotoCare"><Skeletons /></Screen>;

  const section = (i: number, node: React.ReactNode) => <Animated.View key={i} entering={FadeInDown.delay(Math.min(i, 5) * 60).duration(320)}>{node}</Animated.View>;
  const { stats } = view;
  const recent = view.trips.slice(0, 5);
  const open = (id: string) => router.push({ pathname: '/trip/[id]', params: { id } });
  const add = () => router.push('/trip/new');
  const track = () => router.push('/trip/track');

  return (
    <Screen
      title={title} subtitle={`${moto.brand} ${moto.model}`} headerLeft={headerLeft} refreshing={isRefetching} onRefresh={refetch}
      headerRight={<IconButton icon={Plus} label={t('trips.add')} tone="accent" onPress={add} />}
    >
      <View style={{ gap: spacing.xl }}>
        {phase === 'review' ? section(0, (
          <Card style={{ gap: spacing.md }} testID="trips-unsaved-banner">
            <Text variant="bodyStrong">{t('trips.track.bannerReview')}</Text>
            <Button label={t('trips.track.bannerResume')} icon={Navigation} variant="secondary" fullWidth onPress={track} />
          </Card>
        )) : null}

        {section(1, (
          <Card style={{ gap: spacing.lg }}>
            <View style={{ gap: 2 }}>
              <Text variant="overline" tone="tertiary">{t('trips.stats.month')}</Text>
              <Text variant="numeric" testID="trips-month-km" style={{ fontSize: 30, lineHeight: 36 }}>{f.km(stats.monthKm)}</Text>
              <Text variant="caption" tone="secondary">{t('trips.dash.count', { count: stats.monthCount })}</Text>
            </View>
            {stats.count > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                <Metric label={t('trips.stats.total')} value={f.km(stats.totalKm)} testID="trips-total-km" />
                <Metric label={t('trips.stats.count')} value={String(stats.count)} testID="trips-count" />
                <Metric label={t('trips.stats.average')} value={stats.averageKm != null ? f.km(Math.round(stats.averageKm)) : '—'} />
                <Metric label={t('trips.stats.longest')} value={stats.longest ? f.km(tripDistance(stats.longest)) : '—'} />
              </View>
            ) : <Text variant="caption" tone="tertiary">{t('trips.stats.empty')}</Text>}
            {stats.byType.length > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {stats.byType.map((b) => <Badge key={b.type} label={`${t(`trips.types.${b.type}`)} · ${b.count}`} tone="neutral" />)}
                {stats.gpsTracked > 0 ? <Badge label={`${t('trips.stats.gps')} · ${stats.gpsTracked}`} tone="info" /> : null}
              </View>
            ) : null}
          </Card>
        ))}

        {section(2, (
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}><Button label={t('trips.dash.start')} icon={Navigation} size="lg" fullWidth onPress={track} /></View>
            <View style={{ flex: 1 }}><Button label={t('trips.dash.add')} icon={Plus} variant="secondary" size="lg" fullWidth onPress={add} /></View>
          </View>
        ))}

        {view.favorites.length > 0 ? section(3, (
          <View>
            <SectionHeader title={t('trips.sections.favorites')} />
            <Card padded={false}>
              {view.favorites.slice(0, 3).map((tr, i, a) => <TripRow key={tr.id} trip={tr} last={i === a.length - 1} onPress={() => open(tr.id)} />)}
            </Card>
          </View>
        )) : null}

        {section(4, (
          <View>
            <SectionHeader title={t('trips.sections.recent')} actionLabel={view.trips.length > recent.length ? t('trips.viewAll') : undefined} onAction={() => router.push('/trip/history')} />
            {recent.length > 0 ? (
              <Card padded={false}>{recent.map((tr, i) => <TripRow key={tr.id} trip={tr} last={i === recent.length - 1} onPress={() => open(tr.id)} />)}</Card>
            ) : (
              <Card><EmptyState icon={RouteIcon} title={t('trips.emptyTitle')} body={t('trips.emptyBody')} action={{ label: t('trips.add'), icon: Plus, onPress: add }} /></Card>
            )}
          </View>
        ))}

        {view.trips.length > 0 ? section(5, <Card padded={false}><ListRow icon={History} title={t('trips.manage')} onPress={() => router.push('/trip/history')} last /></Card>) : null}
      </View>
    </Screen>
  );
}
