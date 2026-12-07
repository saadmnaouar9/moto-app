import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { Satellite } from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Switch, View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Icon } from '@/components/ui/Icon';
import { Input, type InputRef } from '@/components/ui/Input';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { RepoError } from '@/data/repository';
import { toISODate } from '@/domain/dates';
import { TRIP_TYPES, type Motorcycle, type Trip } from '@/domain/types';
import { simplifyRoute } from '@/domain/trips';
import { useFormat } from '@/lib/format';
import { isoToDateInput, maskDateInput, maskTimeInput } from '@/lib/input';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { useSaveTrip } from './queries';
import { TRIP_ICON, useKm1 } from './rows';
import { emptyTripForm, formFromTrip, liveDistance, makeTripSchema, NO_EXTRAS, toTripInput, type TripExtras, type TripFormValues } from './schema';
import { useTracker } from './tracker';

interface Props {
  motorcycle: Motorcycle;
  existing?: Trip;
  /** All of this motorcycle's trips (the form validates against the OTHERS). */
  trips: Trip[];
  /** Prefill from the reviewed GPS session (still fully editable; nothing is saved until the user confirms). */
  fromTracker?: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (ms: number) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

/** Shared by "add", "edit" and "save a tracked trip". Distance is derived from the two odometers, never typed. */
export function TripForm({ motorcycle, existing, trips, fromTracker }: Props) {
  const { t } = useTranslation();
  const f = useFormat();
  const km1 = useKm1();
  const { colors } = useTheme();
  const router = useRouter();
  const save = useSaveTrip();
  const today = toISODate(new Date());
  const others = useMemo(() => trips.filter((x) => x.id !== existing?.id), [trips, existing?.id]);
  const schema = useMemo(() => makeTripSchema({ today, others }), [today, others]);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const startLocRef = useRef<InputRef>(null);
  const endLocRef = useRef<InputRef>(null);
  const destRef = useRef<InputRef>(null);
  const sTimeRef = useRef<InputRef>(null);
  const eDateRef = useRef<InputRef>(null);
  const eTimeRef = useRef<InputRef>(null);
  const sOdoRef = useRef<InputRef>(null);
  const eOdoRef = useRef<InputRef>(null);

  const tracker = useTracker.getState();
  const session = fromTracker && tracker.phase === 'review' && tracker.motorcycleId === motorcycle.id ? tracker.session : null;
  const gpsKm = session ? Math.round(session.distanceKm * 100) / 100 : null;

  const extras = useMemo<TripExtras>(() => {
    if (existing) return { trackedWithGps: existing.trackedWithGps, gpsDistanceKm: existing.gpsDistanceKm, route: existing.route };
    if (session && gpsKm !== null) return { trackedWithGps: true, gpsDistanceKm: gpsKm, route: simplifyRoute(session.points) };
    return NO_EXTRAS;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const defaults = useMemo<TripFormValues>(() => {
    if (existing) return formFromTrip(existing);
    if (session && gpsKm !== null) {
      const stop = tracker.stoppedAt ?? session.lastFixAt ?? session.startedAt;
      const base = emptyTripForm(toISODate(new Date(session.startedAt)), hhmm(session.startedAt), motorcycle.currentMileage);
      return { ...base, title: t('trips.track.title'), endedOn: isoToDateInput(toISODate(new Date(stop))), endedTime: hhmm(stop), endOdometer: String(motorcycle.currentMileage + Math.round(gpsKm)) };
    }
    const now = new Date();
    return emptyTripForm(today, hhmm(now.getTime()), motorcycle.currentMileage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { control, handleSubmit, formState: { isDirty } } = useForm<TripFormValues>({ resolver: zodResolver(schema), defaultValues: defaults });
  const startOdo = useWatch({ control, name: 'startOdometer' });
  const endOdo = useWatch({ control, name: 'endOdometer' });
  const dist = liveDistance({ startOdometer: startOdo, endOdometer: endOdo });
  const dirty = isDirty; // a reviewed GPS session stays in the tracker until saved or discarded explicitly
  const err = (m?: string) => (m ? t(m) : undefined);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/trips'));

  const onSubmit = handleSubmit(async (values) => {
    try {
      const row = await save.mutateAsync({ existing, input: toTripInput(values, motorcycle.id, extras) });
      if (session) useTracker.getState().discard();
      toast.success(t(existing ? 'trips.updated' : 'trips.created'));
      if (existing) leave();
      else router.replace({ pathname: '/trip/[id]', params: { id: row.id } });
    } catch (e) {
      toast.error(t(`trips.errors.${e instanceof RepoError ? e.code : 'unknown'}`));
    }
  });

  const txt = (name: keyof TripFormValues, label: string, extra: Partial<React.ComponentProps<typeof Input>> & { ref?: React.Ref<InputRef>; next?: React.RefObject<InputRef | null>; mask?: 'date' | 'time' } = {}) => {
    const { ref, next, mask, ...rest } = extra;
    return (
      <Controller control={control} name={name} render={({ field, fieldState }) => (
        <Input ref={ref} label={label} value={field.value as string} onBlur={field.onBlur}
          onChangeText={(v) => field.onChange(mask === 'date' ? maskDateInput(v) : mask === 'time' ? maskTimeInput(v) : v)}
          error={err(fieldState.error?.message)} returnKeyType={next ? 'next' : 'done'} onSubmitEditing={() => next?.current?.focus()} {...rest} />
      )} />
    );
  };
  const dateHint = t('trips.form.hints.date');
  const timeHint = t('trips.form.hints.time');

  return (
    <Screen
      title={t(existing ? 'trips.form.editTitle' : 'trips.form.newTitle')}
      subtitle={`${motorcycle.brand} ${motorcycle.model}`}
      headerLeft={<View style={{ marginStart: -8, marginBottom: 4 }}><BackButton onPress={() => (dirty ? setConfirmDiscard(true) : leave())} fallback="/trips" /></View>}
    >
      <View style={{ gap: spacing.lg }}>
        {session && gpsKm !== null ? (
          <Card style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center', borderColor: colors.info }} testID="trip-form-tracked">
            <Icon icon={Satellite} size={22} tone="info" />
            <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{t('trips.form.tracked', { km: km1(gpsKm) })}</Text>
          </Card>
        ) : null}

        {txt('title', t('trips.form.title'), { autoCapitalize: 'sentences', maxLength: 100, next: startLocRef })}

        <View style={{ gap: spacing.sm }}>
          <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('trips.form.type')}</Text>
          <Controller control={control} name="tripType" render={({ field }) => (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {TRIP_TYPES.map((k) => <Chip key={k} label={t(`trips.types.${k}`)} icon={TRIP_ICON[k]} selected={field.value === k} onPress={() => field.onChange(k)} />)}
            </View>
          )} />
        </View>

        {txt('startLocation', t('trips.form.startLocation'), { ref: startLocRef, autoCapitalize: 'words', maxLength: 120, next: endLocRef })}
        {txt('endLocation', t('trips.form.endLocation'), { ref: endLocRef, autoCapitalize: 'words', maxLength: 120, next: destRef })}
        {txt('destination', t('trips.form.destination'), { ref: destRef, autoCapitalize: 'words', maxLength: 120 })}

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 3 }}>{txt('startedOn', t('trips.form.startDate'), { mask: 'date', keyboardType: 'number-pad', maxLength: 10, placeholder: dateHint, next: sTimeRef })}</View>
          <View style={{ flex: 2 }}>{txt('startedTime', t('trips.form.startTime'), { ref: sTimeRef, mask: 'time', keyboardType: 'number-pad', maxLength: 5, placeholder: timeHint, next: eDateRef })}</View>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 3 }}>{txt('endedOn', t('trips.form.endDate'), { ref: eDateRef, mask: 'date', keyboardType: 'number-pad', maxLength: 10, placeholder: dateHint, next: eTimeRef })}</View>
          <View style={{ flex: 2 }}>{txt('endedTime', t('trips.form.endTime'), { ref: eTimeRef, mask: 'time', keyboardType: 'number-pad', maxLength: 5, placeholder: timeHint, next: sOdoRef })}</View>
        </View>

        {txt('startOdometer', t('trips.form.startOdometer'), { ref: sOdoRef, keyboardType: 'number-pad', suffix: t('garage.units.km'), next: eOdoRef, hint: t('trips.form.hints.startOdo', { value: f.km(motorcycle.currentMileage) }) })}
        {txt('endOdometer', t('trips.form.endOdometer'), { ref: eOdoRef, keyboardType: 'number-pad', suffix: t('garage.units.km'), hint: session && gpsKm !== null ? t('trips.form.hints.endTracked', { value: km1(gpsKm) }) : undefined })}

        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }} accessibilityLabel={t('trips.form.distance')}>
          <View style={{ flex: 1 }}>
            <Text variant="overline" tone="tertiary">{t('trips.form.distance')}</Text>
            <Text variant="caption" tone="tertiary">{t('trips.form.distanceAuto')}</Text>
          </View>
          <Text variant="numeric" testID="trip-distance" style={{ fontSize: 22, lineHeight: 28 }}>{dist != null ? f.km(dist) : '—'}</Text>
        </Card>

        <Controller control={control} name="notes" render={({ field, fieldState }) => (
          <Input label={t('trips.form.notes')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} multiline numberOfLines={3} textAlignVertical="top"
            error={err(fieldState.error?.message)} style={{ minHeight: 76, paddingTop: 12 }} />
        )} />
        <Controller control={control} name="isFavorite" render={({ field }) => (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Text variant="bodyStrong" style={{ flex: 1 }}>{t('trips.form.favorite')}</Text>
            <Switch value={field.value} onValueChange={field.onChange} accessibilityLabel={t('trips.form.favorite')} trackColor={{ true: colors.accent, false: colors.border }} />
          </Card>
        )} />
        <Button label={t(existing ? 'trips.form.saveChanges' : 'common.save')} size="lg" fullWidth loading={save.isPending} onPress={() => void onSubmit()} />
      </View>
      <ConfirmDialog visible={confirmDiscard} destructive title={t('garage.discardTitle')} message={t('garage.discardBody')} confirmLabel={t('garage.discard')} cancelLabel={t('garage.keepEditing')}
        onCancel={() => setConfirmDiscard(false)} onConfirm={() => { setConfirmDiscard(false); leave(); }} />
    </Screen>
  );
}
