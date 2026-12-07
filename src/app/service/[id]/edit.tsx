import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { MaintenanceForm } from '@/features/maintenance/MaintenanceForm';
import { useMaintenanceData } from '@/features/maintenance/useMaintenanceData';

export default function EditMaintenanceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const { moto, view, isLoading, isError, refetch } = useMaintenanceData();
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/maintenance" /></View>;
  if (isLoading || (moto && !view && !isError)) return <Screen title=" " headerLeft={back}><Skeleton height={260} rounded={14} /></Screen>;
  if (isError) return <Screen title={t('maintenance.title')} headerLeft={back}><Card><ErrorState title={t('maintenance.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  const record = view?.records.find((r) => r.id === id);
  if (!moto || !view || !record) {
    return <Screen title={t('maintenance.detail.notFoundTitle')} headerLeft={back}><Card><EmptyState title={t('maintenance.detail.notFoundTitle')} body={t('maintenance.detail.notFoundBody')} action={{ label: t('maintenance.title'), onPress: () => router.replace('/maintenance') }} /></Card></Screen>;
  }
  return <MaintenanceForm key={record.id} motorcycle={moto} existing={record} schedules={view.schedules} />;
}
