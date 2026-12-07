import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Input, type InputRef } from '@/components/ui/Input';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { RepoError } from '@/data/repository';
import { toISODate } from '@/domain/dates';
import type { Motorcycle } from '@/domain/types';
import { maskDateInput } from '@/lib/input';
import { spacing } from '@/theme/tokens';
import { PhotoField, type PhotoState } from './PhotoField';
import { useSaveMotorcycle } from './queries';
import { emptyMotorcycleForm, formFromMotorcycle, makeMotorcycleSchema, toMotorcycleInput, type MotorcycleFormValues } from './schema';

/** Shared by "add" and "edit". `minMileage` guards against setting the odometer below recorded readings. */
export function MotorcycleForm({ existing, minMileage }: { existing?: Motorcycle; minMileage?: number }) {
  const { t } = useTranslation();
  const router = useRouter();
  const save = useSaveMotorcycle();
  const today = toISODate(new Date());
  const schema = useMemo(() => makeMotorcycleSchema({ today, minMileage }), [today, minMileage]);
  const [photo, setPhoto] = useState<PhotoState>({ existingPath: existing?.photoPath ?? null, newUri: null, removed: false });
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const modelRef = useRef<InputRef>(null);
  const yearRef = useRef<InputRef>(null);
  const ccRef = useRef<InputRef>(null);
  const regRef = useRef<InputRef>(null);
  const kmRef = useRef<InputRef>(null);
  const dateRef = useRef<InputRef>(null);
  const tankRef = useRef<InputRef>(null);
  const consRef = useRef<InputRef>(null);

  const { control, handleSubmit, setError, formState: { isDirty } } = useForm<MotorcycleFormValues>({
    resolver: zodResolver(schema),
    defaultValues: existing ? formFromMotorcycle(existing) : emptyMotorcycleForm,
  });
  const dirty = isDirty || !!photo.newUri || photo.removed;
  const err = (m?: string) => (m ? t(m) : undefined);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/garage'));

  const onSubmit = handleSubmit(async (values) => {
    try {
      const res = await save.mutateAsync({
        existing, input: toMotorcycleInput(values, existing?.photoPath ?? null), newPhotoUri: photo.newUri, removePhoto: photo.removed,
      });
      toast.success(t(existing ? 'garage.updated' : 'garage.created'));
      if (res.photoFailed) setTimeout(() => toast.error(t('garage.photo.uploadFailed')), 600);
      if (existing) leave();
      else router.replace({ pathname: '/garage/[id]', params: { id: res.motorcycle.id } });
    } catch (e) {
      const code = e instanceof RepoError ? e.code : 'unknown';
      if (code === 'duplicate_registration') setError('registrationNumber', { message: 'garage.errors.duplicate_registration' });
      else toast.error(t(`garage.errors.${code}`));
    }
  });
  const submit = () => void onSubmit();
  const f = (name: keyof MotorcycleFormValues, label: string, extra: Partial<React.ComponentProps<typeof Input>> & { ref?: React.Ref<InputRef>; next?: React.RefObject<InputRef | null> } = {}) => {
    const { ref, next, ...rest } = extra;
    return (
      <Controller control={control} name={name} render={({ field, fieldState }) => (
        <Input ref={ref} label={label} value={field.value} onBlur={field.onBlur} onChangeText={(v) => field.onChange(name === 'purchaseDate' ? maskDateInput(v) : v)}
          error={err(fieldState.error?.message)} returnKeyType={next ? 'next' : 'done'} onSubmitEditing={() => next?.current?.focus()} {...rest} />
      )} />
    );
  };

  return (
    <Screen
      title={t(existing ? 'garage.editTitle' : 'garage.newTitle')}
      subtitle="MotoCare"
      headerLeft={<View style={{ marginStart: -8, marginBottom: 4 }}><BackButton onPress={() => (dirty ? setConfirmDiscard(true) : leave())} fallback="/garage" /></View>}
    >
      <View style={{ gap: spacing.lg }}>
        <PhotoField value={photo} onChange={setPhoto} />
        {f('brand', t('garage.fields.brand'), { autoCapitalize: 'words', next: modelRef, autoComplete: 'off' })}
        {f('model', t('garage.fields.model'), { ref: modelRef, autoCapitalize: 'words', next: yearRef })}
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>{f('year', t('garage.fields.year'), { ref: yearRef, keyboardType: 'number-pad', maxLength: 4, next: ccRef })}</View>
          <View style={{ flex: 1 }}>{f('engineCc', t('garage.fields.engineCc'), { ref: ccRef, keyboardType: 'number-pad', maxLength: 4, suffix: t('garage.units.cc'), next: regRef })}</View>
        </View>
        {f('registrationNumber', t('garage.fields.registration'), { ref: regRef, autoCapitalize: 'characters', next: kmRef })}
        {f('currentMileage', t('garage.fields.mileage'), { ref: kmRef, keyboardType: 'number-pad', suffix: t('garage.units.km'), next: dateRef })}
        {f('purchaseDate', t('garage.fields.purchaseDate'), { ref: dateRef, keyboardType: 'number-pad', placeholder: t('garage.hints.purchaseDate'), maxLength: 10, next: tankRef })}
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>{f('tankCapacityL', t('garage.fields.tank'), { ref: tankRef, keyboardType: 'decimal-pad', suffix: t('garage.units.l'), next: consRef })}</View>
          <View style={{ flex: 1 }}>{f('avgConsumptionL100', t('garage.fields.consumption'), { ref: consRef, keyboardType: 'decimal-pad', suffix: t('garage.units.l100') })}</View>
        </View>
        <Text variant="caption" tone="tertiary" style={{ marginTop: -spacing.sm }}>{t('garage.hints.consumption')}</Text>
        <Controller control={control} name="notes" render={({ field, fieldState }) => (
          <Input label={t('garage.fields.notes')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} multiline numberOfLines={4} textAlignVertical="top"
            hint={t('garage.hints.notes')} error={err(fieldState.error?.message)} style={{ minHeight: 84, paddingTop: 12 }} />
        )} />
        <Button label={t(existing ? 'garage.saveChanges' : 'common.save')} size="lg" fullWidth loading={save.isPending} onPress={submit} />
      </View>
      <ConfirmDialog visible={confirmDiscard} destructive title={t('garage.discardTitle')} message={t('garage.discardBody')} confirmLabel={t('garage.discard')} cancelLabel={t('garage.keepEditing')}
        onCancel={() => setConfirmDiscard(false)} onConfirm={() => { setConfirmDiscard(false); leave(); }} />
    </Screen>
  );
}
