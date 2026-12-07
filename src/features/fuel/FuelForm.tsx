import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Input, type InputRef } from '@/components/ui/Input';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { RepoError } from '@/data/repository';
import { toISODate } from '@/domain/dates';
import type { FuelRecord, Motorcycle } from '@/domain/types';
import { ReceiptField, type ReceiptState } from '@/features/maintenance/ReceiptField';
import { useFormat } from '@/lib/format';
import { maskDateInput, maskTimeInput } from '@/lib/input';
import { spacing } from '@/theme/tokens';
import { FillBubble } from './rows';
import { useSaveFuel } from './queries';
import { emptyFuelForm, formFromFuel, livePricePerLiter, makeFuelSchema, toFuelInput, type FuelFormValues } from './schema';

interface Props {
  motorcycle: Motorcycle;
  existing?: FuelRecord;
  /** All of this motorcycle's fills (the form validates against the OTHERS: duplicates and odometer order). */
  records: FuelRecord[];
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Shared by "add" and "edit". Price per litre is derived, never typed. */
export function FuelForm({ motorcycle, existing, records }: Props) {
  const { t } = useTranslation();
  const f = useFormat();
  const router = useRouter();
  const save = useSaveFuel();
  const today = toISODate(new Date());
  const others = useMemo(() => records.filter((r) => r.id !== existing?.id), [records, existing?.id]);
  const schema = useMemo(() => makeFuelSchema({ today, others }), [today, others]);
  const [receipt, setReceipt] = useState<ReceiptState>({ existingPath: existing?.receiptPath ?? null, newUri: null, removed: false });
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const timeRef = useRef<InputRef>(null);
  const odoRef = useRef<InputRef>(null);
  const litersRef = useRef<InputRef>(null);
  const totalRef = useRef<InputRef>(null);
  const stationRef = useRef<InputRef>(null);

  const defaults = useMemo<FuelFormValues>(() => {
    if (existing) return formFromFuel(existing);
    const now = new Date();
    return emptyFuelForm(today, `${pad(now.getHours())}:${pad(now.getMinutes())}`, motorcycle.currentMileage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { control, handleSubmit, formState: { isDirty } } = useForm<FuelFormValues>({ resolver: zodResolver(schema), defaultValues: defaults });
  const liters = useWatch({ control, name: 'liters' });
  const totalPrice = useWatch({ control, name: 'totalPrice' });
  const isFull = useWatch({ control, name: 'isFullTank' });
  const ppl = livePricePerLiter({ liters, totalPrice });
  const dirty = isDirty || !!receipt.newUri || receipt.removed;
  const err = (m?: string) => (m ? t(m) : undefined);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/fuel'));

  const onSubmit = handleSubmit(async (values) => {
    try {
      const res = await save.mutateAsync({ existing, input: toFuelInput(values, motorcycle.id, existing?.receiptPath ?? null), newReceiptUri: receipt.newUri, removeReceipt: receipt.removed });
      toast.success(t(existing ? 'fuel.updated' : 'fuel.created'));
      if (res.receiptFailed) setTimeout(() => toast.error(t('fuel.receiptFailed')), 600);
      if (existing) leave();
      else router.replace({ pathname: '/fuel/[id]', params: { id: res.record.id } });
    } catch (e) {
      toast.error(t(`fuel.errors.${e instanceof RepoError ? e.code : 'unknown'}`));
    }
  });

  const txt = (name: keyof FuelFormValues, label: string, extra: Partial<React.ComponentProps<typeof Input>> & { ref?: React.Ref<InputRef>; next?: React.RefObject<InputRef | null>; mask?: 'date' | 'time' } = {}) => {
    const { ref, next, mask, ...rest } = extra;
    return (
      <Controller control={control} name={name} render={({ field, fieldState }) => (
        <Input ref={ref} label={label} value={field.value as string} onBlur={field.onBlur}
          onChangeText={(v) => field.onChange(mask === 'date' ? maskDateInput(v) : mask === 'time' ? maskTimeInput(v) : v)}
          error={err(fieldState.error?.message)} returnKeyType={next ? 'next' : 'done'} onSubmitEditing={() => next?.current?.focus()} {...rest} />
      )} />
    );
  };

  return (
    <Screen
      title={t(existing ? 'fuel.form.editTitle' : 'fuel.form.newTitle')}
      subtitle={`${motorcycle.brand} ${motorcycle.model}`}
      headerLeft={<View style={{ marginStart: -8, marginBottom: 4 }}><BackButton onPress={() => (dirty ? setConfirmDiscard(true) : leave())} fallback="/fuel" /></View>}
    >
      <View style={{ gap: spacing.lg }}>
        <View style={{ gap: spacing.sm }}>
          <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('fuel.form.fillType')}</Text>
          <Controller control={control} name="isFullTank" render={({ field }) => (
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Chip label={t('fuel.full')} selected={field.value} onPress={() => field.onChange(true)} />
              <Chip label={t('fuel.partial')} selected={!field.value} onPress={() => field.onChange(false)} />
            </View>
          )} />
          <Text variant="caption" tone="tertiary">{t(isFull ? 'fuel.form.hints.full' : 'fuel.form.hints.partial')}</Text>
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 3 }}>{txt('filledOn', t('fuel.form.date'), { mask: 'date', keyboardType: 'number-pad', maxLength: 10, placeholder: t('fuel.form.hints.date'), next: timeRef })}</View>
          <View style={{ flex: 2 }}>{txt('filledTime', t('fuel.form.time'), { ref: timeRef, mask: 'time', keyboardType: 'number-pad', maxLength: 5, placeholder: t('fuel.form.hints.time'), next: odoRef })}</View>
        </View>
        {txt('odometer', t('fuel.form.odometer'), { ref: odoRef, keyboardType: 'number-pad', suffix: t('garage.units.km'), next: litersRef, hint: t('fuel.form.hints.odometer', { value: f.km(motorcycle.currentMileage) }) })}
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>{txt('liters', t('fuel.form.liters'), { ref: litersRef, keyboardType: 'decimal-pad', suffix: t('common.liters'), next: totalRef })}</View>
          <View style={{ flex: 1 }}>{txt('totalPrice', t('fuel.form.total'), { ref: totalRef, keyboardType: 'decimal-pad', suffix: 'DH', next: stationRef })}</View>
        </View>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }} accessibilityLabel={t('fuel.form.pricePerLiter')}>
          <FillBubble full={isFull} />
          <View style={{ flex: 1 }}>
            <Text variant="overline" tone="tertiary">{t('fuel.form.pricePerLiter')}</Text>
            <Text variant="caption" tone="tertiary">{t('fuel.form.auto')}</Text>
          </View>
          <Text variant="numeric" testID="fuel-ppl" style={{ fontSize: 22, lineHeight: 28 }}>{ppl != null ? t('fuel.perL', { value: `${f.number(ppl, 3)} DH` }) : '—'}</Text>
        </Card>

        {txt('station', t('fuel.form.station'), { ref: stationRef, autoCapitalize: 'words', maxLength: 80 })}
        <Controller control={control} name="notes" render={({ field, fieldState }) => (
          <Input label={t('fuel.form.notes')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} multiline numberOfLines={3} textAlignVertical="top"
            error={err(fieldState.error?.message)} style={{ minHeight: 76, paddingTop: 12 }} />
        )} />
        <ReceiptField value={receipt} onChange={setReceipt} />
        <Button label={t(existing ? 'fuel.form.saveChanges' : 'common.save')} size="lg" fullWidth loading={save.isPending} onPress={() => void onSubmit()} />
      </View>
      <ConfirmDialog visible={confirmDiscard} destructive title={t('garage.discardTitle')} message={t('garage.discardBody')} confirmLabel={t('garage.discard')} cancelLabel={t('garage.keepEditing')}
        onCancel={() => setConfirmDiscard(false)} onConfirm={() => { setConfirmDiscard(false); leave(); }} />
    </Screen>
  );
}
