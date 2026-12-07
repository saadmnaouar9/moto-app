import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { FuelForm } from '@/features/fuel/FuelForm';
import { useFuelData } from '@/features/fuel/useFuelData';

export default function EditFuelScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const { moto, view, isLoading, isError, refetch } = useFuelData();
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/fuel" /></View>;
  if (isLoading || (moto && !view && !isError)) return <Screen title=" " headerLeft={back}><Skeleton height={260} rounded={14} /></Screen>;
  if (isError) return <Screen title={t('fuel.title')} headerLeft={back}><Card><ErrorState title={t('fuel.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  const record = view?.records.find((r) => r.id === id);
  if (!moto || !view || !record) {
    return <Screen title={t('fuel.detail.notFoundTitle')} headerLeft={back}><Card><EmptyState title={t('fuel.detail.notFoundTitle')} body={t('fuel.detail.notFoundBody')} action={{ label: t('fuel.title'), onPress: () => router.replace('/fuel') }} /></Card></Screen>;
  }
  return <FuelForm key={record.id} motorcycle={moto} existing={record} records={view.records} />;
}
