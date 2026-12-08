import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Input, type InputRef } from '@/components/ui/Input';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { RepoError } from '@/data/repository';
import { toISODate } from '@/domain/dates';
import { MANUAL_EXPENSE_CATEGORIES, type Expense, type Motorcycle } from '@/domain/types';
import { maskDateInput } from '@/lib/input';
import { spacing } from '@/theme/tokens';
import { CATEGORY_ICON } from './meta';
import { useSaveExpense } from './queries';
import { emptyExpenseForm, formFromExpense, makeExpenseSchema, toExpenseInput, type ExpenseFormValues } from './schema';

interface Props {
  motorcycles: Motorcycle[];
  /** Pre-selected motorcycle for a new expense. */
  defaultMotorcycleId: string | null;
  existing?: Expense;
}

/** Shared by "add" and "edit" for MANUAL expenses. Fuel and maintenance costs are entered through their own records. */
export function ExpenseForm({ motorcycles, defaultMotorcycleId, existing }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const save = useSaveExpense();
  const today = toISODate(new Date());
  const schema = useMemo(() => makeExpenseSchema({ today }), [today]);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const dateRef = useRef<InputRef>(null);
  const descRef = useRef<InputRef>(null);
  const defaults = useMemo(() => (existing ? formFromExpense(existing) : emptyExpenseForm(today, defaultMotorcycleId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []);
  const { control, handleSubmit, formState: { isDirty } } = useForm<ExpenseFormValues>({ resolver: zodResolver(schema), defaultValues: defaults });
  const err = (m?: string) => (m ? t(m) : undefined);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/expenses'));

  const onSubmit = handleSubmit(async (values) => {
    try {
      const row = await save.mutateAsync({ existing, input: toExpenseInput(values) });
      toast.success(t(existing ? 'expenses.updated' : 'expenses.created'));
      if (existing) leave();
      else router.replace({ pathname: '/expense/[id]', params: { id: row.id } });
    } catch (e) {
      toast.error(t(`expenses.errors.${e instanceof RepoError ? e.code : 'unknown'}`));
    }
  });

  return (
    <Screen
      title={t(existing ? 'expenses.form.editTitle' : 'expenses.form.newTitle')}
      headerLeft={<View style={{ marginStart: -8, marginBottom: 4 }}><BackButton onPress={() => (isDirty ? setConfirmDiscard(true) : leave())} fallback="/expenses" /></View>}
    >
      <View style={{ gap: spacing.lg }}>
        <View style={{ gap: spacing.sm }}>
          <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('expenses.form.category')}</Text>
          <Controller control={control} name="category" render={({ field }) => (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {MANUAL_EXPENSE_CATEGORIES.map((c) => <Chip key={c} icon={CATEGORY_ICON[c]} label={t(`categories.${c}`)} selected={field.value === c} onPress={() => field.onChange(c)} />)}
            </View>
          )} />
          <Text variant="caption" tone="tertiary">{t('expenses.form.hints.category')}</Text>
        </View>

        <Controller control={control} name="amount" render={({ field, fieldState }) => (
          <Input label={t('expenses.form.amount')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} keyboardType="decimal-pad" suffix="DH"
            error={err(fieldState.error?.message)} returnKeyType="next" onSubmitEditing={() => dateRef.current?.focus()} />
        )} />
        <Controller control={control} name="spentOn" render={({ field, fieldState }) => (
          <Input ref={dateRef} label={t('expenses.form.date')} value={field.value} onChangeText={(v) => field.onChange(maskDateInput(v))} onBlur={field.onBlur} keyboardType="number-pad" maxLength={10}
            placeholder={t('expenses.form.hints.date')} error={err(fieldState.error?.message)} returnKeyType="next" onSubmitEditing={() => descRef.current?.focus()} />
        )} />

        {motorcycles.length > 0 ? (
          <View style={{ gap: spacing.sm }}>
            <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('expenses.form.motorcycle')}</Text>
            <Controller control={control} name="motorcycleId" render={({ field }) => (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                <Chip label={t('expenses.noMotorcycle')} selected={field.value === null} onPress={() => field.onChange(null)} />
                {motorcycles.map((m) => <Chip key={m.id} label={`${m.brand} ${m.model}`} selected={field.value === m.id} onPress={() => field.onChange(m.id)} />)}
              </View>
            )} />
          </View>
        ) : null}

        <Controller control={control} name="description" render={({ field, fieldState }) => (
          <Input ref={descRef} label={t('expenses.form.description')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} maxLength={200} autoCapitalize="sentences"
            error={err(fieldState.error?.message)} />
        )} />
        <Button label={t(existing ? 'expenses.form.saveChanges' : 'common.save')} size="lg" fullWidth loading={save.isPending} onPress={() => void onSubmit()} />
      </View>
      <ConfirmDialog visible={confirmDiscard} destructive title={t('garage.discardTitle')} message={t('garage.discardBody')} confirmLabel={t('garage.discard')} cancelLabel={t('garage.keepEditing')}
        onCancel={() => setConfirmDiscard(false)} onConfirm={() => { setConfirmDiscard(false); leave(); }} />
    </Screen>
  );
}
