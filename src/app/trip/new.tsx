import { useLocalSearchParams } from 'expo-router';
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

export default function NewTripScreen() {
  const { t } = useTranslation();
  const { tracked } = useLocalSearchParams<{ tracked?: string }>();
  const { moto, view, isLoading, isError, refetch } = useTripData();
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/trips" /></View>;
  if (isLoading || (moto && !view && !isError)) return <Screen title=" " headerLeft={back}><Skeleton height={60} rounded={14} /><View style={{ height: 16 }} /><Skeleton height={260} rounded={14} /></Screen>;
  if (isError) return <Screen title={t('trips.title')} headerLeft={back}><Card><ErrorState title={t('trips.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  if (!moto || !view) return <Screen title={t('trips.title')} headerLeft={back}><Card><EmptyState title={t('trips.noBikeTitle')} body={t('trips.noBikeBody')} /></Card></Screen>;
  return <TripForm motorcycle={moto} trips={view.trips} fromTracker={tracked === '1'} />;
}
