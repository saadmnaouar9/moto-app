import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { MaintenanceForm } from '@/features/maintenance/MaintenanceForm';
import { useMaintenanceData } from '@/features/maintenance/useMaintenanceData';
import { View } from 'react-native';

export default function NewMaintenanceScreen() {
  const { scheduleId } = useLocalSearchParams<{ scheduleId?: string }>();
  const { t } = useTranslation();
  const { moto, view, isLoading, isError, refetch } = useMaintenanceData();
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/maintenance" /></View>;
  if (isLoading || (moto && !view && !isError)) return <Screen title=" " headerLeft={back}><Skeleton height={60} rounded={14} /><View style={{ height: 16 }} /><Skeleton height={260} rounded={14} /></Screen>;
  if (isError) return <Screen title={t('maintenance.title')} headerLeft={back}><Card><ErrorState title={t('maintenance.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  if (!moto || !view) return <Screen title={t('maintenance.title')} headerLeft={back}><Card><EmptyState title={t('maintenance.noBikeTitle')} body={t('maintenance.noBikeBody')} /></Card></Screen>;
  return <MaintenanceForm motorcycle={moto} schedules={view.schedules} presetScheduleId={scheduleId} />;
}
