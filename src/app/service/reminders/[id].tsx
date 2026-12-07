import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { ReminderForm } from '@/features/maintenance/ReminderForm';
import { useMaintenanceData } from '@/features/maintenance/useMaintenanceData';

export default function EditReminderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const { moto, view, isLoading, isError, refetch } = useMaintenanceData();
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/service/reminders" /></View>;
  if (isLoading || (moto && !view && !isError)) return <Screen title=" " headerLeft={back}><Skeleton height={260} rounded={14} /></Screen>;
  if (isError) return <Screen title={t('maintenance.reminders.title')} headerLeft={back}><Card><ErrorState title={t('maintenance.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  // Show the stored configuration (intervals, last done) — the live due point comes from linked records.
  const schedule = view?.schedules.find((s) => s.id === id);
  if (!moto || !view || !schedule) {
    return <Screen title={t('maintenance.reminders.notFoundTitle')} headerLeft={back}><Card><EmptyState title={t('maintenance.reminders.notFoundTitle')} body={t('maintenance.detail.notFoundBody')} action={{ label: t('maintenance.reminders.title'), onPress: () => router.replace('/service/reminders') }} /></Card></Screen>;
  }
  return <ReminderForm key={schedule.id} motorcycle={moto} existing={schedule} />;
}
