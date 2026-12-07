import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { ReminderForm } from '@/features/maintenance/ReminderForm';
import { useMaintenanceData } from '@/features/maintenance/useMaintenanceData';

export default function NewReminderScreen() {
  const { t } = useTranslation();
  const { moto, isLoading } = useMaintenanceData();
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/service/reminders" /></View>;
  if (isLoading) return <Screen title=" " headerLeft={back}><Skeleton height={260} rounded={14} /></Screen>;
  if (!moto) return <Screen title={t('maintenance.reminders.title')} headerLeft={back}><Card><EmptyState title={t('maintenance.noBikeTitle')} body={t('maintenance.noBikeBody')} /></Card></Screen>;
  return <ReminderForm motorcycle={moto} />;
}
