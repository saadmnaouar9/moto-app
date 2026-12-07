import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/layout/Screen';
import { BackButton } from '@/components/layout/BackButton';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { MotorcycleForm } from '@/features/garage/MotorcycleForm';
import { useMotorcycleBundle, useMotorcycles } from '@/features/garage/queries';
import { spacing } from '@/theme/tokens';
import { View } from 'react-native';

export default function EditMotorcycleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const list = useMotorcycles();
  const bundle = useMotorcycleBundle(id ?? null);
  const moto = list.data?.find((m) => m.id === id);

  if (list.isError) {
    return <Screen title={t('garage.editTitle')} headerLeft={<BackButton fallback="/garage" />}><Card><ErrorState title={t('garage.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={() => void list.refetch()} /></Card></Screen>;
  }
  if (list.isPending || (!bundle.ready && !bundle.isError)) {
    return <Screen title={t('garage.editTitle')} headerLeft={<BackButton fallback="/garage" />}><View style={{ gap: spacing.lg }}><Skeleton height={170} rounded={14} /><Skeleton height={50} /><Skeleton height={50} /><Skeleton height={50} /></View></Screen>;
  }
  if (!moto) {
    return <Screen title={t('garage.notFoundTitle')} headerLeft={<BackButton fallback="/garage" />}><Card><EmptyState title={t('garage.notFoundTitle')} body={t('garage.notFoundBody')} action={{ label: t('garage.title'), onPress: () => router.replace('/garage') }} /></Card></Screen>;
  }
  // Highest odometer reading already on record: the mileage field may never go below it.
  const readings = [...(bundle.fuel ?? []).map((r) => r.odometer), ...(bundle.maintenance ?? []).map((r) => r.mileage), ...(bundle.trips ?? []).map((r) => r.endOdometer)];
  const minMileage = readings.length ? Math.max(...readings) : undefined;
  return <MotorcycleForm key={moto.id} existing={moto} minMileage={minMileage} />;
}
