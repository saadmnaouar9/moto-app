import { useLocalSearchParams, useRouter } from 'expo-router';
import { AlertTriangle, Pencil, Star, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { RepoError } from '@/data/repository';
import { averageSpeedKmh, fuelDuringTrip, gpsOdometerMismatch, tripDistance, tripDurationMinutes } from '@/domain/trips';
import { useDeleteTrip, useToggleFavorite } from '@/features/trips/queries';
import { RouteMap } from '@/features/trips/RouteMap';
import { TripBadges, TripBubble, useDurationText, useKm1 } from '@/features/trips/rows';
import { useTripData } from '@/features/trips/useTripData';
import { useFormat } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

function Spec({ label, value, testID }: { label: string; value: string; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: '48%', flexGrow: 1, backgroundColor: colors.surfaceSunken, borderRadius: radius.md, padding: spacing.md, gap: 2 }}>
      <Text variant="overline" tone="tertiary">{label}</Text>
      <Text variant="bodyStrong" testID={testID} numberOfLines={2}>{value}</Text>
    </View>
  );
}

export default function TripDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const f = useFormat();
  const km1 = useKm1();
  const dur = useDurationText();
  const { colors } = useTheme();
  const router = useRouter();
  const { moto, view, isLoading, isError, refetch } = useTripData();
  const del = useDeleteTrip();
  const fav = useToggleFavorite();
  const [confirm, setConfirm] = useState(false);
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/trips" /></View>;

  if (isLoading || (moto && !view && !isError)) return <Screen title=" " headerLeft={back}><Skeleton height={140} rounded={14} /><View style={{ height: 16 }} /><Skeleton height={120} rounded={14} /></Screen>;
  if (isError) return <Screen title={t('trips.title')} headerLeft={back}><Card><ErrorState title={t('trips.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  const trip = view?.trips.find((x) => x.id === id);
  if (!moto || !view || !trip) {
    return <Screen title={t('trips.detail.notFoundTitle')} headerLeft={back}><Card><EmptyState title={t('trips.detail.notFoundTitle')} body={t('trips.detail.notFoundBody')} action={{ label: t('trips.title'), onPress: () => router.replace('/trips') }} /></Card></Screen>;
  }

  const dash = '—';
  const minutes = tripDurationMinutes(trip);
  const speed = averageSpeedKmh(trip);
  const mismatch = gpsOdometerMismatch(trip);
  const fuel = fuelDuringTrip(trip, view.fuel);
  const at = (d: string | null, tm: string | null) => (d ? (tm ? t('fuel.at', { date: f.date(d), time: tm }) : f.date(d)) : dash);
  const edit = () => router.push({ pathname: '/trip/[id]/edit', params: { id: trip.id } });
  const toggle = async () => {
    try {
      await fav.mutateAsync(trip);
      toast.success(t(trip.isFavorite ? 'trips.favoriteRemoved' : 'trips.favoriteAdded'));
    } catch (e) {
      toast.error(t(`trips.errors.${e instanceof RepoError ? e.code : 'unknown'}`));
    }
  };
  const doDelete = async () => {
    try {
      await del.mutateAsync(trip);
      setConfirm(false);
      toast.success(t('trips.deleted'));
      router.replace('/trips');
    } catch (e) {
      setConfirm(false);
      toast.error(t(`trips.errors.${e instanceof RepoError ? e.code : 'unknown'}`));
    }
  };

  return (
    <Screen
      title={trip.title} subtitle={`${moto.brand} ${moto.model}`} headerLeft={back}
      headerRight={(
        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          <IconButton icon={Star} label={t(trip.isFavorite ? 'trips.detail.favoriteRemove' : 'trips.detail.favoriteAdd')} tone={trip.isFavorite ? 'accent' : 'plain'} onPress={() => void toggle()} />
          <IconButton icon={Pencil} label={t('trips.detail.edit')} onPress={edit} />
        </View>
      )}
    >
      <Card style={{ gap: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <TripBubble type={trip.tripType} size={48} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="bodyStrong">{t(`trips.types.${trip.tripType}`)}</Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}><TripBadges trip={trip} /></View>
          </View>
        </View>
        <View style={{ gap: 2 }}>
          <Text variant="overline" tone="tertiary">{t('trips.detail.distance')}</Text>
          <Text variant="numeric" testID="trip-detail-distance" style={{ fontSize: 30, lineHeight: 36 }}>{f.km(tripDistance(trip))}</Text>
        </View>
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg }}>
        <Spec label={t('trips.detail.duration')} value={dur(minutes) ?? t('trips.detail.unknown')} testID="trip-detail-duration" />
        <Spec label={t('trips.detail.avgSpeed')} value={speed != null ? t('trips.detail.speedPerHour', { value: f.number(speed, 0) }) : t('trips.detail.unknown')} />
        <Spec label={`${t('trips.detail.start')}`} value={[trip.startLocation, at(trip.startedOn, trip.startedTime)].filter(Boolean).join('\n')} />
        <Spec label={`${t('trips.detail.end')}`} value={[trip.endLocation, at(trip.endedOn, trip.endedTime)].filter(Boolean).join('\n')} />
        <Spec label={`${t('trips.detail.odometer')} · ${t('trips.detail.start')}`} value={f.km(trip.startOdometer)} />
        <Spec label={`${t('trips.detail.odometer')} · ${t('trips.detail.end')}`} value={f.km(trip.endOdometer)} />
        {trip.destination ? <Spec label={t('trips.detail.destination')} value={trip.destination} /> : null}
        {trip.gpsDistanceKm != null ? <Spec label={t('trips.detail.gpsDistance')} value={km1(trip.gpsDistanceKm)} testID="trip-detail-gps" /> : null}
      </View>

      {mismatch ? (
        <Card style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center', marginTop: spacing.lg, borderColor: colors.warning }} testID="trip-mismatch">
          <Icon icon={AlertTriangle} size={20} tone="warning" />
          <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{t('trips.detail.gpsMismatch', { gps: km1(trip.gpsDistanceKm ?? 0), odo: f.km(tripDistance(trip)), pct: mismatch.pct })}</Text>
        </Card>
      ) : null}

      <Text variant="heading" style={{ marginTop: spacing.xxl, marginBottom: spacing.md }}>{t('trips.detail.route')}</Text>
      {trip.route && trip.route.length > 0
        ? <RouteMap route={trip.route} testID="trip-route-map" />
        : <Card><Text variant="body" tone="secondary" testID="trip-no-route">{t('trips.detail.noRoute')}</Text></Card>}

      {trip.notes ? (
        <>
          <Text variant="heading" style={{ marginTop: spacing.xxl, marginBottom: spacing.md }}>{t('trips.detail.notes')}</Text>
          <Card><Text variant="body" tone="secondary">{trip.notes}</Text></Card>
        </>
      ) : null}

      <Text variant="heading" style={{ marginTop: spacing.xxl, marginBottom: spacing.md }}>{t('trips.detail.fuelTitle')}</Text>
      <Card style={{ gap: spacing.sm }} testID="trip-fuel">
        {fuel.length === 0 ? <Text variant="body" tone="secondary">{t('trips.detail.noFuel')}</Text> : (
          <>
            {fuel.map((r) => (
              <View key={r.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text variant="body">{f.dateShort(r.filledOn)} · {f.km(r.odometer)}</Text>
                <Text variant="bodyStrong">{f.liters(r.liters, 1)}</Text>
              </View>
            ))}
            <Text variant="caption" tone="tertiary">{t('trips.detail.fuelNote')}</Text>
          </>
        )}
        <Text variant="caption" tone="tertiary">{t('trips.detail.costNote')}</Text>
      </Card>

      <View style={{ gap: spacing.md, marginTop: spacing.xxl }}>
        <Button label={t('trips.detail.edit')} icon={Pencil} variant="secondary" fullWidth onPress={edit} />
        <Button label={t('trips.detail.delete')} icon={Trash2} variant="danger" fullWidth onPress={() => setConfirm(true)} />
      </View>
      <ConfirmDialog visible={confirm} destructive loading={del.isPending} title={t('trips.detail.deleteTitle')} message={t('trips.detail.deleteBody')} confirmLabel={t('common.delete')} cancelLabel={t('common.cancel')}
        onCancel={() => setConfirm(false)} onConfirm={() => void doDelete()} />
    </Screen>
  );
}
