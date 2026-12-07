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
import { SERVICE_TYPES, type MaintenanceRecord, type MaintenanceSchedule, type Motorcycle, type ServiceType } from '@/domain/types';
import { maskDateInput } from '@/lib/input';
import { spacing } from '@/theme/tokens';
import { SERVICE_ICON } from './meta';
import { useSaveMaintenance } from './queries';
import { ReceiptField, type ReceiptState } from './ReceiptField';
import { emptyMaintenanceForm, formFromMaintenance, makeMaintenanceSchema, toMaintenanceInput, type MaintenanceFormValues } from './schema';

interface Props {
  motorcycle: Motorcycle;
  existing?: MaintenanceRecord;
  /** The motorcycle's reminders: the form can link the record to one. */
  schedules: MaintenanceSchedule[];
  /** "Mark as done" from a reminder: start from its type, title and link. */
  presetScheduleId?: string;
}

/** Shared by "add" and "edit". Next-maintenance values create or update a reminder automatically (see service.ts). */
export function MaintenanceForm({ motorcycle, existing, schedules, presetScheduleId }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const save = useSaveMaintenance();
  const today = toISODate(new Date());
  const schema = useMemo(() => makeMaintenanceSchema({ today }), [today]);
  const active = useMemo(() => schedules.filter((s) => s.isActive || s.id === existing?.scheduleId), [schedules, existing?.scheduleId]);
  const preset = presetScheduleId ? schedules.find((s) => s.id === presetScheduleId) : undefined;
  const [receipt, setReceipt] = useState<ReceiptState>({ existingPath: existing?.receiptPath ?? null, newUri: null, removed: false });
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const reminderTouched = useRef(!!existing || !!preset);
  const kmRef = useRef<InputRef>(null);
  const costRef = useRef<InputRef>(null);
  const providerRef = useRef<InputRef>(null);

  const defaults = useMemo<MaintenanceFormValues>(() => {
    if (existing) return formFromMaintenance(existing);
    const base = emptyMaintenanceForm(today, motorcycle.currentMileage);
    return preset ? { ...base, serviceType: preset.serviceType, title: preset.title, scheduleId: preset.id } : base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { control, handleSubmit, setValue, getValues, formState: { isDirty } } = useForm<MaintenanceFormValues>({ resolver: zodResolver(schema), defaultValues: defaults });
  const dirty = isDirty || !!receipt.newUri || receipt.removed;
  const err = (m?: string) => (m ? t(m) : undefined);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/service/history'));

  const pickType = (type: ServiceType) => {
    const prevLabel = t(`maintenance.types.${getValues('serviceType')}`);
    const title = getValues('title');
    setValue('serviceType', type, { shouldDirty: true });
    if (title.trim() === '' || title === prevLabel) setValue('title', t(`maintenance.types.${type}`), { shouldDirty: true });
    if (!reminderTouched.current) {
      const matches = active.filter((s) => s.serviceType === type && s.isActive);
      setValue('scheduleId', matches.length === 1 ? matches[0].id : '', { shouldDirty: true });
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    try {
      const res = await save.mutateAsync({
        existing, input: toMaintenanceInput(values, motorcycle.id, existing?.receiptPath ?? null), newReceiptUri: receipt.newUri, removeReceipt: receipt.removed,
      });
      toast.success(t(existing ? 'maintenance.updated' : 'maintenance.created'));
      if (res.receiptFailed) setTimeout(() => toast.error(t('maintenance.receipt.uploadFailed')), 600);
      if (existing) leave();
      else router.replace({ pathname: '/service/[id]', params: { id: res.record.id } });
    } catch (e) {
      const code = e instanceof RepoError ? e.code : 'unknown';
      toast.error(t(`maintenance.errors.${code}`));
    }
  });

  const txt = (name: keyof MaintenanceFormValues, label: string, extra: Partial<React.ComponentProps<typeof Input>> & { ref?: React.Ref<InputRef>; next?: React.RefObject<InputRef | null>; mask?: boolean } = {}) => {
    const { ref, next, mask, ...rest } = extra;
    return (
      <Controller control={control} name={name} render={({ field, fieldState }) => (
        <Input ref={ref} label={label} value={field.value as string} onBlur={field.onBlur} onChangeText={(v) => field.onChange(mask ? maskDateInput(v) : v)}
          error={err(fieldState.error?.message)} returnKeyType={next ? 'next' : 'done'} onSubmitEditing={() => next?.current?.focus()} {...rest} />
      )} />
    );
  };

  return (
    <Screen
      title={t(existing ? 'maintenance.form.editTitle' : 'maintenance.form.newTitle')}
      subtitle={`${motorcycle.brand} ${motorcycle.model}`}
      headerLeft={<View style={{ marginStart: -8, marginBottom: 4 }}><BackButton onPress={() => (dirty ? setConfirmDiscard(true) : leave())} fallback="/service/history" /></View>}
    >
      <View style={{ gap: spacing.lg }}>
        <View style={{ gap: spacing.sm }}>
          <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('maintenance.form.type')}</Text>
          <Controller control={control} name="serviceType" render={({ field }) => (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {SERVICE_TYPES.map((s) => <Chip key={s} label={t(`maintenance.types.${s}`)} icon={SERVICE_ICON[s]} selected={field.value === s} onPress={() => pickType(s)} />)}
            </View>
          )} />
        </View>
        {txt('title', t('maintenance.form.name'), { autoCapitalize: 'sentences', maxLength: 100 })}
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>{txt('performedOn', t('maintenance.form.date'), { mask: true, keyboardType: 'number-pad', maxLength: 10, placeholder: t('maintenance.form.hints.date'), next: kmRef })}</View>
          <View style={{ flex: 1 }}>{txt('mileage', t('maintenance.form.mileage'), { ref: kmRef, keyboardType: 'number-pad', suffix: t('garage.units.km'), next: costRef })}</View>
        </View>
        <Text variant="caption" tone="tertiary" style={{ marginTop: -spacing.sm }}>{t('maintenance.form.hints.mileage')}</Text>
        {txt('cost', t('maintenance.form.cost'), { ref: costRef, keyboardType: 'decimal-pad', suffix: 'DH', next: providerRef, hint: t('maintenance.form.hints.cost') })}
        {txt('provider', t('maintenance.form.provider'), { ref: providerRef, autoCapitalize: 'words', maxLength: 100 })}
        <Controller control={control} name="notes" render={({ field, fieldState }) => (
          <Input label={t('maintenance.form.notes')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} multiline numberOfLines={4} textAlignVertical="top"
            error={err(fieldState.error?.message)} style={{ minHeight: 84, paddingTop: 12 }} />
        )} />
        <ReceiptField value={receipt} onChange={setReceipt} />

        <View style={{ gap: spacing.md, paddingTop: spacing.sm }}>
          <Text variant="heading">{t('maintenance.form.nextSection')}</Text>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}>{txt('nextDueMileage', t('maintenance.form.nextMileage'), { keyboardType: 'number-pad', suffix: t('garage.units.km') })}</View>
            <View style={{ flex: 1 }}>{txt('nextDueOn', t('maintenance.form.nextDate'), { mask: true, keyboardType: 'number-pad', maxLength: 10, placeholder: t('maintenance.form.hints.date') })}</View>
          </View>
          <Text variant="caption" tone="tertiary" style={{ marginTop: -spacing.xs }}>{t('maintenance.form.hints.next')}</Text>
          {active.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('maintenance.form.reminder')}</Text>
              <Controller control={control} name="scheduleId" render={({ field }) => (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  <Chip label={t('maintenance.form.reminderNone')} selected={field.value === ''} onPress={() => { reminderTouched.current = true; field.onChange(''); }} />
                  {active.map((s) => <Chip key={s.id} label={s.title} icon={SERVICE_ICON[s.serviceType]} selected={field.value === s.id} onPress={() => { reminderTouched.current = true; field.onChange(s.id); }} />)}
                </View>
              )} />
              <Text variant="caption" tone="tertiary">{t('maintenance.form.hints.reminder')}</Text>
            </View>
          ) : null}
        </View>
        <Button label={t(existing ? 'maintenance.form.saveChanges' : 'common.save')} size="lg" fullWidth loading={save.isPending} onPress={() => void onSubmit()} />
      </View>
      <ConfirmDialog visible={confirmDiscard} destructive title={t('garage.discardTitle')} message={t('garage.discardBody')} confirmLabel={t('garage.discard')} cancelLabel={t('garage.keepEditing')}
        onCancel={() => setConfirmDiscard(false)} onConfirm={() => { setConfirmDiscard(false); leave(); }} />
    </Screen>
  );
}
