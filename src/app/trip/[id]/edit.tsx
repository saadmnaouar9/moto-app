import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { TripForm } from '@/features/trips/TripForm';
import { useTripData } from '@/features/trips/useTripData';

export default function EditTripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const { moto, view, isLoading, isError, refetch } = useTripData();
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/trips" /></View>;
  if (isLoading || (moto && !view && !isError)) return <Screen title=" " headerLeft={back}><Skeleton height={260} rounded={14} /></Screen>;
  if (isError) return <Screen title={t('trips.title')} headerLeft={back}><Card><ErrorState title={t('trips.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  const trip = view?.trips.find((x) => x.id === id);
  if (!moto || !view || !trip) {
    return <Screen title={t('trips.detail.notFoundTitle')} headerLeft={back}><Card><EmptyState title={t('trips.detail.notFoundTitle')} body={t('trips.detail.notFoundBody')} action={{ label: t('trips.title'), onPress: () => router.replace('/trips') }} /></Card></Screen>;
  }
  return <TripForm key={trip.id} motorcycle={moto} existing={trip} trips={view.trips} />;
}
