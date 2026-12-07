import { useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { BikeArt } from '@/components/ui/BikeArt';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Skeleton } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { MotorcycleCard } from '@/features/garage/MotorcycleCard';
import { useSelectedMotorcycle } from '@/features/garage/queries';
import { spacing } from '@/theme/tokens';

function GarageSkeleton() {
  return (
    <View style={{ gap: spacing.md }} accessibilityLabel="loading">
      {[0, 1].map((i) => (
        <Card key={i} padded={false}>
          <View style={{ flexDirection: 'row' }}>
            <Skeleton width={104} height={96} rounded={0} />
            <View style={{ flex: 1, padding: spacing.lg, gap: spacing.sm }}>
              <Skeleton width="70%" height={16} />
              <Skeleton width="40%" height={12} />
              <Skeleton width="50%" height={14} />
            </View>
          </View>
        </Card>
      ))}
    </View>
  );
}

export default function GarageScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { motorcycles, selected, isPending, isError, isRefetching, refetch } = useSelectedMotorcycle();
  const add = () => router.push('/garage/new');
  return (
    <Screen
      title={t('garage.title')}
      subtitle="MotoCare"
      headerLeft={<View style={{ marginStart: -8, marginBottom: 4 }}><BackButton /></View>}
      headerRight={motorcycles.length > 0 ? <IconButton icon={Plus} label={t('garage.add')} tone="accent" onPress={add} /> : undefined}
      refreshing={isRefetching}
      onRefresh={() => void refetch()}
    >
      {isPending ? (
        <GarageSkeleton />
      ) : isError ? (
        <Card><ErrorState title={t('garage.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={() => void refetch()} /></Card>
      ) : motorcycles.length === 0 ? (
        <Card>
          <EmptyState title={t('garage.emptyTitle')} body={t('garage.emptyBody')} art={<BikeArt width={150} />} action={{ label: t('garage.add'), icon: Plus, onPress: add }} />
        </Card>
      ) : (
        <View style={{ gap: spacing.md }}>
          {motorcycles.map((m) => (
            <MotorcycleCard key={m.id} moto={m} selected={m.id === selected?.id} onPress={() => router.push({ pathname: '/garage/[id]', params: { id: m.id } })} />
          ))}
          <View style={{ marginTop: spacing.sm }}>
            <Button label={t('garage.add')} icon={Plus} variant="secondary" fullWidth onPress={add} />
          </View>
        </View>
      )}
    </Screen>
  );
}
