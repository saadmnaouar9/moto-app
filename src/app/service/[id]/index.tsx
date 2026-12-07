import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pencil, Trash2 } from 'lucide-react-native';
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
import { RepoError } from '@/data/repository';
import { useFormat } from '@/lib/format';
import { useDeleteMaintenance } from '@/features/maintenance/queries';
import { ReceiptImage } from '@/features/maintenance/ReceiptField';
import { ReminderRow, ServiceBubble } from '@/features/maintenance/rows';
import { useMaintenanceData } from '@/features/maintenance/useMaintenanceData';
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

export default function MaintenanceDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const f = useFormat();
  const router = useRouter();
  const { moto, view, isLoading, isError, refetch } = useMaintenanceData();
  const del = useDeleteMaintenance();
  const [confirm, setConfirm] = useState(false);
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/maintenance" /></View>;

  if (isLoading || (moto && !view && !isError)) return <Screen title=" " headerLeft={back}><Skeleton height={140} rounded={14} /><View style={{ height: 16 }} /><Skeleton height={120} rounded={14} /></Screen>;
  if (isError) return <Screen title={t('maintenance.title')} headerLeft={back}><Card><ErrorState title={t('maintenance.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  const record = view?.records.find((r) => r.id === id);
  if (!moto || !view || !record) {
    return <Screen title={t('maintenance.detail.notFoundTitle')} headerLeft={back}><Card><EmptyState title={t('maintenance.detail.notFoundTitle')} body={t('maintenance.detail.notFoundBody')} action={{ label: t('maintenance.title'), onPress: () => router.replace('/maintenance') }} /></Card></Screen>;
  }

  const dash = '—';
  const linked = record.scheduleId ? view.ranked.find((d) => d.schedule.id === record.scheduleId) : undefined;
  const edit = () => router.push({ pathname: '/service/[id]/edit', params: { id: record.id } });
  const doDelete = async () => {
    try {
      await del.mutateAsync(record);
      setConfirm(false);
      toast.success(t('maintenance.deleted'));
      router.replace('/maintenance');
    } catch (e) {
      setConfirm(false);
      toast.error(t(`maintenance.errors.${e instanceof RepoError ? e.code : 'unknown'}`));
    }
  };

  return (
    <Screen
      title={record.title}
      subtitle={`${moto.brand} ${moto.model}`}
      headerLeft={back}
      headerRight={<IconButton icon={Pencil} label={t('maintenance.detail.edit')} onPress={edit} />}
    >
      <Card style={{ gap: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <ServiceBubble type={record.serviceType} size={48} tone={record.serviceType === 'repair' ? 'warning' : 'accent'} />
          <View style={{ flex: 1, gap: 4 }}>
            <Badge label={t(`maintenance.types.${record.serviceType}`)} tone={record.serviceType === 'repair' ? 'warning' : 'accent'} />
            <Text variant="caption" tone="secondary">{f.date(record.performedOn)} · {f.km(record.mileage)}</Text>
          </View>
        </View>
        <View style={{ gap: 2 }}>
          <Text variant="overline" tone="tertiary">{t('maintenance.detail.cost')}</Text>
          <Text variant="numeric" style={{ fontSize: 30, lineHeight: 36 }}>{record.cost > 0 ? f.money(record.cost) : dash}</Text>
          {record.cost > 0 ? <Text variant="caption" tone="tertiary">{t('maintenance.detail.expenseNote')}</Text> : null}
        </View>
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg }}>
        <Spec label={t('maintenance.detail.date')} value={f.date(record.performedOn)} />
        <Spec label={t('maintenance.detail.mileage')} value={f.km(record.mileage)} />
        <Spec label={t('maintenance.detail.provider')} value={record.provider ?? dash} />
        {record.nextDueMileage != null || record.nextDueOn ? (
          <Spec label={t('maintenance.detail.next')} value={[record.nextDueMileage != null ? f.km(record.nextDueMileage) : null, record.nextDueOn ? f.date(record.nextDueOn) : null].filter(Boolean).join(' · ')} />
        ) : null}
      </View>

      {record.notes ? (
        <>
          <Text variant="heading" style={{ marginTop: spacing.xxl, marginBottom: spacing.md }}>{t('maintenance.detail.notes')}</Text>
          <Card><Text variant="body" tone="secondary">{record.notes}</Text></Card>
        </>
      ) : null}

      <Text variant="heading" style={{ marginTop: spacing.xxl, marginBottom: spacing.md }}>{t('maintenance.detail.receipt')}</Text>
      {record.receiptPath ? <ReceiptImage path={record.receiptPath} height={220} label={t('maintenance.detail.receipt')} /> : <Card><Text variant="body" tone="secondary">{t('maintenance.detail.noReceipt')}</Text></Card>}

      {linked ? (
        <>
          <Text variant="heading" style={{ marginTop: spacing.xxl, marginBottom: spacing.md }}>{t('maintenance.detail.linked')}</Text>
          <ReminderRow info={linked} onPress={() => router.push({ pathname: '/service/reminders/[id]', params: { id: linked.schedule.id } })} />
        </>
      ) : null}

      <View style={{ gap: spacing.md, marginTop: spacing.xxl }}>
        <Button label={t('maintenance.detail.edit')} icon={Pencil} variant="secondary" fullWidth onPress={edit} />
        <Button label={t('maintenance.detail.delete')} icon={Trash2} variant="danger" fullWidth onPress={() => setConfirm(true)} />
      </View>
      <ConfirmDialog visible={confirm} destructive loading={del.isPending} title={t('maintenance.detail.deleteTitle')} message={t('maintenance.detail.deleteBody')} confirmLabel={t('common.delete')} cancelLabel={t('common.cancel')}
        onCancel={() => setConfirm(false)} onConfirm={() => void doDelete()} />
    </Screen>
  );
}
