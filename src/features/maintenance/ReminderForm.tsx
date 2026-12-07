import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Switch, View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Input, type InputRef } from '@/components/ui/Input';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { RepoError } from '@/data/repository';
import { SERVICE_TYPES, type MaintenanceSchedule, type Motorcycle, type ServiceType } from '@/domain/types';
import { maskDateInput } from '@/lib/input';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { SERVICE_ICON } from './meta';
import { useDeleteSchedule, useSaveSchedule } from './queries';
import { emptyReminderForm, formFromSchedule, makeReminderSchema, toScheduleInput, type ReminderFormValues } from './schema';

/** Create or edit a reminder. Every value is the user's own: nothing is pre-filled from a manufacturer table. */
export function ReminderForm({ motorcycle, existing }: { motorcycle: Motorcycle; existing?: MaintenanceSchedule }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const save = useSaveSchedule();
  const del = useDeleteSchedule();
  const schema = useMemo(() => makeReminderSchema(), []);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const daysRef = useRef<InputRef>(null);
  const lastKmRef = useRef<InputRef>(null);
  const lastOnRef = useRef<InputRef>(null);

  const { control, handleSubmit, setValue, getValues, formState: { isDirty } } = useForm<ReminderFormValues>({
    resolver: zodResolver(schema), defaultValues: existing ? formFromSchedule(existing) : emptyReminderForm,
  });
  const err = (m?: string) => (m ? t(m) : undefined);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/service/reminders'));

  const pickType = (type: ServiceType) => {
    const prev = t(`maintenance.types.${getValues('serviceType')}`);
    const title = getValues('title');
    setValue('serviceType', type, { shouldDirty: true });
    if (title.trim() === '' || title === prev) setValue('title', t(`maintenance.types.${type}`), { shouldDirty: true });
  };

  const onSubmit = handleSubmit(async (values) => {
    try {
      await save.mutateAsync({ existing, input: toScheduleInput(values, motorcycle.id, existing) });
      toast.success(t(existing ? 'maintenance.reminders.updated' : 'maintenance.reminders.created'));
      leave();
    } catch (e) {
      toast.error(t(`maintenance.errors.${e instanceof RepoError ? e.code : 'unknown'}`));
    }
  });
  const doDelete = async () => {
    if (!existing) return;
    try {
      await del.mutateAsync(existing);
      setConfirmDelete(false);
      toast.success(t('maintenance.reminders.deleted'));
      router.replace('/service/reminders');
    } catch (e) {
      setConfirmDelete(false);
      toast.error(t(`maintenance.errors.${e instanceof RepoError ? e.code : 'unknown'}`));
    }
  };

  const txt = (name: 'title' | 'intervalKm' | 'intervalDays' | 'lastDoneMileage' | 'lastDoneOn', label: string, extra: Partial<React.ComponentProps<typeof Input>> & { ref?: React.Ref<InputRef>; next?: React.RefObject<InputRef | null>; mask?: boolean } = {}) => {
    const { ref, next, mask, ...rest } = extra;
    return (
      <Controller control={control} name={name} render={({ field, fieldState }) => (
        <Input ref={ref} label={label} value={field.value} onBlur={field.onBlur} onChangeText={(v) => field.onChange(mask ? maskDateInput(v) : v)}
          error={err(fieldState.error?.message)} returnKeyType={next ? 'next' : 'done'} onSubmitEditing={() => next?.current?.focus()} {...rest} />
      )} />
    );
  };

  return (
    <Screen
      title={t(existing ? 'maintenance.reminders.editTitle' : 'maintenance.reminders.newTitle')}
      subtitle={`${motorcycle.brand} ${motorcycle.model}`}
      headerLeft={<View style={{ marginStart: -8, marginBottom: 4 }}><BackButton onPress={() => (isDirty ? setConfirmDiscard(true) : leave())} fallback="/service/reminders" /></View>}
    >
      <View style={{ gap: spacing.lg }}>
        <View style={{ gap: spacing.sm }}>
          <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('maintenance.reminders.fields.type')}</Text>
          <Controller control={control} name="serviceType" render={({ field }) => (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {SERVICE_TYPES.map((s) => <Chip key={s} label={t(`maintenance.types.${s}`)} icon={SERVICE_ICON[s]} selected={field.value === s} onPress={() => pickType(s)} />)}
            </View>
          )} />
        </View>
        {txt('title', t('maintenance.reminders.fields.name'), { maxLength: 100, next: daysRef })}
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>{txt('intervalKm', t('maintenance.reminders.fields.intervalKm'), { keyboardType: 'number-pad', suffix: t('maintenance.reminders.units.km'), next: daysRef })}</View>
          <View style={{ flex: 1 }}>{txt('intervalDays', t('maintenance.reminders.fields.intervalDays'), { ref: daysRef, keyboardType: 'number-pad', suffix: t('maintenance.reminders.units.days'), next: lastKmRef })}</View>
        </View>
        <Text variant="caption" tone="tertiary" style={{ marginTop: -spacing.sm }}>{t('maintenance.reminders.hints.interval')}</Text>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>{txt('lastDoneMileage', t('maintenance.reminders.fields.lastMileage'), { ref: lastKmRef, keyboardType: 'number-pad', suffix: t('maintenance.reminders.units.km'), next: lastOnRef })}</View>
          <View style={{ flex: 1 }}>{txt('lastDoneOn', t('maintenance.reminders.fields.lastDate'), { ref: lastOnRef, mask: true, keyboardType: 'number-pad', maxLength: 10, placeholder: t('maintenance.form.hints.date') })}</View>
        </View>
        <Text variant="caption" tone="tertiary" style={{ marginTop: -spacing.sm }}>{t('maintenance.reminders.hints.last')}</Text>
        <Controller control={control} name="isActive" render={({ field }) => (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
            <Text variant="bodyStrong">{t('maintenance.reminders.fields.active')}</Text>
            <Switch value={field.value} onValueChange={field.onChange} trackColor={{ true: colors.accent, false: colors.borderStrong }} thumbColor="#FFFFFF" {...({ activeThumbColor: '#FFFFFF' } as object)} accessibilityLabel={t('maintenance.reminders.fields.active')} />
          </View>
        )} />
        <Button label={t(existing ? 'maintenance.reminders.saveChanges' : 'common.save')} size="lg" fullWidth loading={save.isPending} onPress={() => void onSubmit()} />
        {existing ? <Button label={t('maintenance.reminders.delete')} icon={Trash2} variant="danger" fullWidth onPress={() => setConfirmDelete(true)} /> : null}
      </View>
      <ConfirmDialog visible={confirmDelete} destructive loading={del.isPending} title={t('maintenance.reminders.deleteTitle')} message={t('maintenance.reminders.deleteBody')} confirmLabel={t('common.delete')} cancelLabel={t('common.cancel')}
        onCancel={() => setConfirmDelete(false)} onConfirm={() => void doDelete()} />
      <ConfirmDialog visible={confirmDiscard} destructive title={t('garage.discardTitle')} message={t('garage.discardBody')} confirmLabel={t('garage.discard')} cancelLabel={t('garage.keepEditing')}
        onCancel={() => setConfirmDiscard(false)} onConfirm={() => { setConfirmDiscard(false); leave(); }} />
    </Screen>
  );
}
