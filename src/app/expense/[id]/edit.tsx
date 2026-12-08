import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { isAutomatic } from '@/domain/expenses';
import { ExpenseForm } from '@/features/expenses/ExpenseForm';
import { useExpensesData } from '@/features/expenses/useExpensesData';

export default function EditExpenseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const { view, motorcycles, moto, isLoading, isError, refetch } = useExpensesData();
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/expenses" /></View>;
  if (isLoading) return <Screen title=" " headerLeft={back}><Skeleton height={260} rounded={14} /></Screen>;
  if (isError) return <Screen title={t('expenses.title')} headerLeft={back}><Card><ErrorState title={t('expenses.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  const expense = view?.all.find((e) => e.id === id);
  if (!expense) return <Screen title={t('expenses.detail.notFoundTitle')} headerLeft={back}><Card><EmptyState title={t('expenses.detail.notFoundTitle')} body={t('expenses.detail.notFoundBody')} action={{ label: t('expenses.title'), onPress: () => router.replace('/expenses') }} /></Card></Screen>;
  if (isAutomatic(expense)) return <Screen title={t('expenses.detail.automaticTitle')} headerLeft={back}><Card><EmptyState title={t('expenses.detail.automaticTitle')} body={t('expenses.detail.automaticBody')} action={{ label: t('expenses.detail.back'), onPress: () => router.replace({ pathname: '/expense/[id]', params: { id: expense.id } }) }} /></Card></Screen>;
  return <ExpenseForm key={expense.id} motorcycles={motorcycles} defaultMotorcycleId={moto?.id ?? null} existing={expense} />;
}
