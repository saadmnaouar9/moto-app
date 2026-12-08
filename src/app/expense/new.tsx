import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { ExpenseForm } from '@/features/expenses/ExpenseForm';
import { useExpensesData } from '@/features/expenses/useExpensesData';

export default function NewExpenseScreen() {
  const { t } = useTranslation();
  const { moto, motorcycles, isLoading, isError, refetch } = useExpensesData();
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/expenses" /></View>;
  if (isLoading) return <Screen title=" " headerLeft={back}><Skeleton height={60} rounded={14} /><View style={{ height: 16 }} /><Skeleton height={260} rounded={14} /></Screen>;
  if (isError) return <Screen title={t('expenses.title')} headerLeft={back}><Card><ErrorState title={t('expenses.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  return <ExpenseForm motorcycles={motorcycles} defaultMotorcycleId={moto?.id ?? null} />;
}
