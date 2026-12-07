import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pencil, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { RepoError } from '@/data/repository';
import { FillBadge, FillBubble } from '@/features/fuel/rows';
import { useDeleteFuel } from '@/features/fuel/queries';
import { useFuelData } from '@/features/fuel/useFuelData';
import { ReceiptImage } from '@/features/maintenance/ReceiptField';
import { useFormat } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

function Spec({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: '48%', flexGrow: 1, backgroundColor: colors.surfaceSunken, borderRadius: radius.md, padding: spacing.md, gap: 2 }}>
      <Text variant="overline" tone="tertiary">{label}</Text>
      <Text variant="bodyStrong" numberOfLines={2}>{value}</Text>
    </View>
  );
}

export default function FuelDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const f = useFormat();
  const router = useRouter();
  const { moto, view, isLoading, isError, refetch } = useFuelData();
  const del = useDeleteFuel();
  const [confirm, setConfirm] = useState(false);
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/fuel" /></View>;

  if (isLoading || (moto && !view && !isError)) return <Screen title=" " headerLeft={back}><Skeleton height={140} rounded={14} /><View style={{ height: 16 }} /><Skeleton height={120} rounded={14} /></Screen>;
  if (isError) return <Screen title={t('fuel.title')} headerLeft={back}><Card><ErrorState title={t('fuel.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  const record = view?.records.find((r) => r.id === id);
  if (!moto || !view || !record) {
    return <Screen title={t('fuel.detail.notFoundTitle')} headerLeft={back}><Card><EmptyState title={t('fuel.detail.notFoundTitle')} body={t('fuel.detail.notFoundBody')} action={{ label: t('fuel.title'), onPress: () => router.replace('/fuel') }} /></Card></Screen>;
  }

  const dash = '—';
  const prev = view.records.filter((r) => r.odometer < record.odometer)[0]; // records are newest-first; nearest lower odometer
  const lPer100 = view.consumptionAt.get(record.odometer);
  const when = record.filledTime ? t('fuel.at', { date: f.date(record.filledOn), time: record.filledTime }) : f.date(record.filledOn);
  const edit = () => router.push({ pathname: '/fuel/[id]/edit', params: { id: record.id } });
  const doDelete = async () => {
    try {
      await del.mutateAsync(record);
      setConfirm(false);
      toast.success(t('fuel.deleted'));
      router.replace('/fuel');
    } catch (e) {
      setConfirm(false);
      toast.error(t(`fuel.errors.${e instanceof RepoError ? e.code : 'unknown'}`));
    }
  };

  return (
    <Screen title={t(record.isFullTank ? 'fuel.full' : 'fuel.partial')} subtitle={`${moto.brand} ${moto.model}`} headerLeft={back} headerRight={<IconButton icon={Pencil} label={t('fuel.detail.edit')} onPress={edit} />}>
      <Card style={{ gap: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <FillBubble full={record.isFullTank} size={48} />
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ alignSelf: 'flex-start' }}><FillBadge full={record.isFullTank} /></View>
            <Text variant="caption" tone="secondary">{when}</Text>
          </View>
        </View>
        <View style={{ gap: 2 }}>
          <Text variant="overline" tone="tertiary">{t('fuel.detail.total')}</Text>
          <Text variant="numeric" testID="fuel-detail-total" style={{ fontSize: 30, lineHeight: 36 }}>{f.money(record.totalPrice)}</Text>
          <Text variant="caption" tone="tertiary">{t('fuel.detail.expenseNote')}</Text>
        </View>
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg }}>
        <Spec label={t('fuel.detail.liters')} value={f.liters(record.liters, 2)} />
        <Spec label={t('fuel.detail.pricePerLiter')} value={t('fuel.perL', { value: `${f.number(record.pricePerLiter, 3)} DH` })} />
        <Spec label={t('fuel.detail.odometer')} value={f.km(record.odometer)} />
        <Spec label={t('fuel.detail.station')} value={record.station ?? dash} />
        {prev ? <Spec label={t('fuel.detail.distance')} value={f.km(record.odometer - prev.odometer)} /> : null}
        {lPer100 != null ? <Spec label={t('fuel.detail.consumption')} value={f.consumption(lPer100)} /> : null}
      </View>
      {lPer100 != null ? <Text variant="caption" tone="tertiary" style={{ marginTop: spacing.sm }}>{t('fuel.detail.consumptionHint')}</Text> : null}

      {record.notes ? (
        <>
          <Text variant="heading" style={{ marginTop: spacing.xxl, marginBottom: spacing.md }}>{t('fuel.detail.notes')}</Text>
          <Card><Text variant="body" tone="secondary">{record.notes}</Text></Card>
        </>
      ) : null}

      <Text variant="heading" style={{ marginTop: spacing.xxl, marginBottom: spacing.md }}>{t('fuel.detail.receipt')}</Text>
      {record.receiptPath ? <ReceiptImage path={record.receiptPath} height={220} label={t('fuel.detail.receipt')} /> : <Card><Text variant="body" tone="secondary">{t('fuel.detail.noReceipt')}</Text></Card>}

      <View style={{ gap: spacing.md, marginTop: spacing.xxl }}>
        <Button label={t('fuel.detail.edit')} icon={Pencil} variant="secondary" fullWidth onPress={edit} />
        <Button label={t('fuel.detail.delete')} icon={Trash2} variant="danger" fullWidth onPress={() => setConfirm(true)} />
      </View>
      <ConfirmDialog visible={confirm} destructive loading={del.isPending} title={t('fuel.detail.deleteTitle')} message={t('fuel.detail.deleteBody')} confirmLabel={t('common.delete')} cancelLabel={t('common.cancel')}
        onCancel={() => setConfirm(false)} onConfirm={() => void doDelete()} />
    </Screen>
  );
}
