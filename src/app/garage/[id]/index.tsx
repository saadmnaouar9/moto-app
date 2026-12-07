import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Pencil, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { MotoPhoto } from '@/features/garage/MotoPhoto';
import { useDeleteMotorcycle, useMotorcycleBundle, useSelectedMotorcycle } from '@/features/garage/queries';
import { RepoError } from '@/data/repository';
import { useFormat } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

function Spec({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: '48%', flexGrow: 1, backgroundColor: colors.surfaceSunken, borderRadius: radius.md, padding: spacing.md, gap: 2 }}>
      <Text variant="overline" tone="tertiary">{label}</Text>
      <Text variant="bodyStrong" numberOfLines={1}>{value}</Text>
    </View>
  );
}

export default function MotorcycleDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const f = useFormat();
  const router = useRouter();
  const { motorcycles, selected, select, isPending, isError, refetch } = useSelectedMotorcycle();
  const bundle = useMotorcycleBundle(id ?? null);
  const del = useDeleteMotorcycle();
  const [confirm, setConfirm] = useState(false);
  const moto = motorcycles.find((m) => m.id === id);
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/garage" /></View>;

  if (isPending) return <Screen headerLeft={back} title=" "><Skeleton height={200} rounded={14} /><View style={{ height: spacing.lg }} /><Skeleton height={120} rounded={14} /></Screen>;
  if (isError) return <Screen title={t('garage.title')} headerLeft={back}><Card><ErrorState title={t('garage.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={() => void refetch()} /></Card></Screen>;
  if (!moto) return <Screen title={t('garage.notFoundTitle')} headerLeft={back}><Card><EmptyState title={t('garage.notFoundTitle')} body={t('garage.notFoundBody')} action={{ label: t('garage.title'), onPress: () => router.replace('/garage') }} /></Card></Screen>;

  const name = `${moto.brand} ${moto.model}`;
  const isSelected = selected?.id === moto.id;
  const dash = '—';
  const doDelete = async () => {
    try {
      await del.mutateAsync({ motorcycle: moto, all: motorcycles });
      setConfirm(false);
      toast.success(t('garage.deleted'));
      router.replace('/garage');
    } catch (e) {
      setConfirm(false);
      toast.error(t(`garage.errors.${e instanceof RepoError ? e.code : 'unknown'}`));
    }
  };

  return (
    <Screen
      title={name}
      subtitle={isSelected ? t('garage.selected') : 'MotoCare'}
      headerLeft={back}
      headerRight={<IconButton icon={Pencil} label={t('garage.edit')} onPress={() => router.push({ pathname: '/garage/[id]/edit', params: { id: moto.id } })} />}
    >
      <Card padded={false} style={{ overflow: 'hidden' }}>
        <MotoPhoto path={moto.photoPath} artWidth={160} label={name} style={{ height: 190 }} />
        <View style={{ padding: spacing.lg, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <View>
            <Text variant="overline" tone="tertiary">{t('dashboard.mileage')}</Text>
            <Text variant="numeric" style={{ fontSize: 28, lineHeight: 34 }}>{f.km(moto.currentMileage)}</Text>
          </View>
          {isSelected ? <Badge label={t('garage.selected')} tone="accent" /> : null}
        </View>
      </Card>

      <Text variant="heading" style={{ marginTop: spacing.xxl, marginBottom: spacing.md }}>{t('garage.specs')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Spec label={t('garage.fields.year')} value={moto.year ? String(moto.year) : dash} />
        <Spec label={t('garage.fields.engineCc')} value={moto.engineCc ? `${moto.engineCc} ${t('garage.units.cc')}` : dash} />
        <Spec label={t('garage.fields.registration')} value={moto.registrationNumber ?? dash} />
        <Spec label={t('garage.fields.purchaseDate')} value={moto.purchaseDate ? f.date(moto.purchaseDate) : dash} />
        <Spec label={t('garage.fields.tank')} value={moto.tankCapacityL ? f.liters(moto.tankCapacityL) : dash} />
        <Spec label={t('garage.fields.consumption')} value={moto.avgConsumptionL100 ? f.consumption(moto.avgConsumptionL100) : dash} />
      </View>

      {moto.notes ? (
        <>
          <Text variant="heading" style={{ marginTop: spacing.xxl, marginBottom: spacing.md }}>{t('garage.fields.notes')}</Text>
          <Card><Text variant="body" tone="secondary">{moto.notes}</Text></Card>
        </>
      ) : null}

      <Text variant="heading" style={{ marginTop: spacing.xxl, marginBottom: spacing.md }}>{t('garage.history')}</Text>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {([['maintenance', bundle.maintenance], ['fuel', bundle.fuel], ['trips', bundle.trips]] as const).map(([k, list]) => (
          <Card key={k} style={{ flex: 1, padding: spacing.md, gap: 2 }}>
            {list ? <Text variant="numeric">{list.length}</Text> : <Skeleton width={28} height={22} />}
            <Text variant="caption" tone="secondary" numberOfLines={1}>{t(`garage.counts.${k}`)}</Text>
          </Card>
        ))}
      </View>

      <View style={{ gap: spacing.md, marginTop: spacing.xxl }}>
        {!isSelected ? <Button label={t('garage.select')} icon={Check} size="lg" fullWidth onPress={() => { select(moto.id); toast.success(t('garage.selectedToast', { name })); }} /> : null}
        <Button label={t('garage.edit')} icon={Pencil} variant="secondary" fullWidth onPress={() => router.push({ pathname: '/garage/[id]/edit', params: { id: moto.id } })} />
        <Button label={t('garage.delete')} icon={Trash2} variant="danger" fullWidth onPress={() => setConfirm(true)} />
      </View>
      <ConfirmDialog visible={confirm} destructive loading={del.isPending} title={t('garage.deleteTitle', { name })} message={t('garage.deleteBody')} confirmLabel={t('common.delete')} cancelLabel={t('common.cancel')}
        onCancel={() => setConfirm(false)} onConfirm={() => void doDelete()} />
    </Screen>
  );
}
