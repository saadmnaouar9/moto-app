import { useLocalSearchParams, useRouter } from 'expo-router';
import { ExternalLink, Info, Pencil, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { RepoError } from '@/data/repository';
import { isAutomatic } from '@/domain/expenses';
import { useDeleteExpense } from '@/features/expenses/queries';
import { CategoryBubble, SourceBadge } from '@/features/expenses/rows';
import { useExpensesData } from '@/features/expenses/useExpensesData';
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

export default function ExpenseDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const f = useFormat();
  const router = useRouter();
  const { colors } = useTheme();
  const { view, moto, select, nameOf, isLoading, isError, refetch } = useExpensesData();
  const del = useDeleteExpense();
  const [confirm, setConfirm] = useState(false);
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/expenses" /></View>;

  if (isLoading) return <Screen title=" " headerLeft={back}><Skeleton height={140} rounded={14} /><View style={{ height: 16 }} /><Skeleton height={120} rounded={14} /></Screen>;
  if (isError) return <Screen title={t('expenses.title')} headerLeft={back}><Card><ErrorState title={t('expenses.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  const expense = view?.all.find((e) => e.id === id);
  if (!expense) return <Screen title={t('expenses.detail.notFoundTitle')} headerLeft={back}><Card><EmptyState title={t('expenses.detail.notFoundTitle')} body={t('expenses.detail.notFoundBody')} action={{ label: t('expenses.title'), onPress: () => router.replace('/expenses') }} /></Card></Screen>;

  const auto = isAutomatic(expense);
  const edit = () => router.push({ pathname: '/expense/[id]/edit', params: { id: expense.id } });
  const openSource = () => {
    if (!expense.sourceId) return;
    // The fuel / service screens show the SELECTED motorcycle: switch to this expense's bike first so the record is found.
    if (expense.motorcycleId && expense.motorcycleId !== moto?.id) select(expense.motorcycleId);
    if (expense.sourceTable === 'fuel_records') router.push({ pathname: '/fuel/[id]', params: { id: expense.sourceId } });
    else router.push({ pathname: '/service/[id]', params: { id: expense.sourceId } });
  };
  const doDelete = async () => {
    try {
      await del.mutateAsync(expense);
      setConfirm(false);
      toast.success(t('expenses.deleted'));
      router.replace('/expenses');
    } catch (e) {
      setConfirm(false);
      toast.error(t(`expenses.errors.${e instanceof RepoError ? e.code : 'unknown'}`));
    }
  };

  return (
    <Screen title={t(`categories.${expense.category}`)} subtitle={f.date(expense.spentOn)} headerLeft={back} headerRight={auto ? undefined : <IconButton icon={Pencil} label={t('expenses.detail.edit')} onPress={edit} />}>
      <Card style={{ gap: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <CategoryBubble category={expense.category} size={48} />
          <View style={{ flex: 1, gap: 4 }}><SourceBadge expense={expense} /></View>
        </View>
        <View style={{ gap: 2 }}>
          <Text variant="overline" tone="tertiary">{t('expenses.detail.amount')}</Text>
          <Text variant="numeric" testID="expense-detail-amount" style={{ fontSize: 30, lineHeight: 36 }}>{f.money(expense.amount)}</Text>
        </View>
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg }}>
        <Spec label={t('expenses.detail.date')} value={f.date(expense.spentOn)} />
        <Spec label={t('expenses.detail.category')} value={t(`categories.${expense.category}`)} />
        <Spec label={t('expenses.detail.motorcycle')} value={nameOf(expense.motorcycleId) ?? t('expenses.noMotorcycle')} />
        <Spec label={t('expenses.detail.type')} value={t(auto ? 'expenses.automatic' : 'expenses.manual')} />
      </View>

      {expense.description ? (
        <>
          <Text variant="heading" style={{ marginTop: spacing.xxl, marginBottom: spacing.md }}>{t('expenses.detail.description')}</Text>
          <Card><Text variant="body" tone="secondary">{expense.description}</Text></Card>
        </>
      ) : null}

      {auto ? (
        <Card style={{ marginTop: spacing.xxl, gap: spacing.md, borderColor: colors.info }} testID="expense-automatic-note">
          <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
            <Icon icon={Info} size={20} tone="info" />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong">{t('expenses.detail.automaticTitle')}</Text>
              <Text variant="body" tone="secondary">{t(expense.sourceTable === 'fuel_records' ? 'expenses.detail.fromFuel' : 'expenses.detail.fromMaintenance')}</Text>
            </View>
          </View>
          <Button label={t(expense.sourceTable === 'fuel_records' ? 'expenses.detail.openFuel' : 'expenses.detail.openMaintenance')} icon={ExternalLink} variant="secondary" fullWidth onPress={openSource} />
        </Card>
      ) : (
        <View style={{ gap: spacing.md, marginTop: spacing.xxl }}>
          <Button label={t('expenses.detail.edit')} icon={Pencil} variant="secondary" fullWidth onPress={edit} />
          <Button label={t('expenses.detail.delete')} icon={Trash2} variant="danger" fullWidth onPress={() => setConfirm(true)} />
        </View>
      )}
      <ConfirmDialog visible={confirm} destructive loading={del.isPending} title={t('expenses.detail.deleteTitle')} message={t('expenses.detail.deleteBody')} confirmLabel={t('common.delete')} cancelLabel={t('common.cancel')}
        onCancel={() => setConfirm(false)} onConfirm={() => void doDelete()} />
    </Screen>
  );
}
