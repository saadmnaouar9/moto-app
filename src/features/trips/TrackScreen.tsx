import { useRouter } from 'expo-router';
import { AlertTriangle, MapPinOff, Navigation, Pause, Square, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { toISODate } from '@/domain/dates';
import { useFormat } from '@/lib/format';
import { signalQuality, type SignalQuality } from '@/domain/trips';
import { useSettings } from '@/store/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { RouteMap } from './RouteMap';
import { useKm1 } from './rows';
import { LiveDot } from './TrackingBanner';
import { useTracker } from './tracker';
import { useTripData } from './useTripData';
import { clock, useNow } from './useNow';

function Stat({ label, value, testID }: { label: string; value: string; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: '48%', flexGrow: 1, backgroundColor: colors.surfaceSunken, borderRadius: radius.md, padding: spacing.md, gap: 2 }}>
      <Text variant="overline" tone="tertiary" numberOfLines={1}>{label}</Text>
      <Text variant="bodyStrong" testID={testID} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

const SIGNAL_TONE: Record<SignalQuality, 'success' | 'warning' | 'danger' | 'neutral'> = { good: 'success', weak: 'warning', lost: 'danger', searching: 'neutral' };

/**
 * The GPS tracking screen. States: consent → (permission prompt) → tracking → review, plus denied / blocked / error.
 * Tracking starts ONLY from the explicit consent button; it is foreground-only and says so.
 */
export function TrackScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const km1 = useKm1();
  const f = useFormat();
  const { moto, motorcycles, isLoading, isError, refetch } = useTripData();
  const phase = useTracker((s) => s.phase);
  const session = useTracker((s) => s.session);
  const trackedBikeId = useTracker((s) => s.motorcycleId);
  const stoppedAt = useTracker((s) => s.stoppedAt);
  const backgrounded = useTracker((s) => s.backgrounded);
  const restored = useTracker((s) => s.restored);
  const resumeFailure = useTracker((s) => s.resumeFailure);
  const providerError = useTracker((s) => s.providerError);
  const setSelected = useSettings((s) => s.setSelectedMotorcycleId);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const now = useNow(phase === 'tracking');
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/trips" /></View>;
  const title = t('trips.track.title');
  const bike = motorcycles.find((m) => m.id === (trackedBikeId ?? moto?.id));
  const bikeName = bike ? `${bike.brand} ${bike.model}` : '';
  const live = phase === 'tracking' || phase === 'review' || phase === 'recovered';

  if (!live && (isLoading)) return <Screen title={title} headerLeft={back}><Skeleton height={200} rounded={14} /></Screen>;
  if (!live && isError) return <Screen title={title} headerLeft={back}><Card><ErrorState title={t('trips.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  if (!live && !moto) {
    return <Screen title={title} headerLeft={back}><Card><EmptyState icon={Navigation} title={t('trips.noBikeTitle')} body={t('trips.noBikeBody')} action={{ label: t('garage.add'), onPress: () => router.push('/garage/new') }} /></Card></Screen>;
  }

  const manual = () => router.replace('/trip/new');
  const start = () => { if (moto) void useTracker.getState().start(moto.id, { consent: true }); };

  /* ---------------------------------------------------------------- recovered after the app was closed */
  if (phase === 'recovered' && session) {
    const last = session.lastFixAt ?? session.startedAt;
    const when = `${f.date(toISODate(new Date(last)))} ${String(new Date(last).getHours()).padStart(2, '0')}:${String(new Date(last).getMinutes()).padStart(2, '0')}`;
    return (
      <Screen title={t('trips.track.recovered.title')} subtitle={t('trips.track.for', { name: bikeName })} headerLeft={back}>
        <View style={{ gap: spacing.lg }}>
          <Card style={{ gap: spacing.sm, borderColor: colors.warning }} testID="track-recovered">
            <Warn text={t('trips.track.recovered.body')} />
            <Text variant="caption" tone="secondary" testID="track-recovered-last">{t('trips.track.recovered.lastSeen', { when })}</Text>
          </Card>
          <RouteMap route={session.points} height={220} testID="track-map" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            <Stat label={t('trips.track.distance')} value={km1(session.distanceKm)} testID="track-distance" />
            <Stat label={t('trips.track.points')} value={String(session.accepted)} testID="track-points" />
          </View>
          {resumeFailure ? <Card style={{ borderColor: colors.warning }} testID="track-resume-failed"><Warn text={t(`trips.track.recovered.failed.${resumeFailure}`)} /></Card> : null}
          <Text variant="caption" tone="tertiary">{t('trips.track.recovered.resumeHint')}</Text>
          <View style={{ gap: spacing.md }}>
            <Button label={t('trips.track.recovered.resume')} icon={Navigation} size="lg" fullWidth onPress={() => void useTracker.getState().resume({ consent: true })} />
            <Button label={t('trips.track.recovered.finish')} variant="secondary" fullWidth disabled={session.accepted < 2} onPress={() => useTracker.getState().finishRecovered()} />
            <Button label={t('trips.track.discard')} icon={Trash2} variant="ghost" fullWidth onPress={() => setConfirmDiscard(true)} />
          </View>
        </View>
        <ConfirmDialog visible={confirmDiscard} destructive title={t('trips.track.review.discardTitle')} message={t('trips.track.review.discardBody')} confirmLabel={t('common.delete')} cancelLabel={t('common.cancel')}
          onCancel={() => setConfirmDiscard(false)} onConfirm={() => { setConfirmDiscard(false); useTracker.getState().discard(); router.replace('/trips'); }} />
      </Screen>
    );
  }

  /* ---------------------------------------------------------------- tracking / review */
  if (live && session) {
    const reviewing = phase === 'review';
    const end = reviewing ? (stoppedAt ?? now) : now;
    const q = signalQuality(session, end);
    const elapsed = end - session.startedAt;
    const pts = session.points;
    const tooShort = session.accepted < 2;
    const doSave = () => {
      if (trackedBikeId) setSelected(trackedBikeId);
      router.push({ pathname: '/trip/new', params: { tracked: '1' } });
    };
    return (
      <Screen title={t(reviewing ? 'trips.track.review.title' : 'trips.track.active')} subtitle={t('trips.track.for', { name: bikeName })} headerLeft={back}>
        <View style={{ gap: spacing.lg }}>
          {!reviewing ? (
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderColor: colors.danger }} testID="tracking-indicator">
              <LiveDot color={colors.danger} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{t('trips.track.active')}</Text>
                <Text variant="caption" tone="secondary">{t('trips.track.foreground')}</Text>
              </View>
              <Badge label={t(`trips.track.signal.${q}`)} tone={SIGNAL_TONE[q]} />
            </Card>
          ) : null}

          {!reviewing && (providerError || backgrounded || q === 'weak' || q === 'lost') ? (
            <Card style={{ gap: spacing.sm, borderColor: colors.warning }} testID="tracking-warnings">
              {providerError ? <Warn text={t('trips.track.providerError')} /> : null}
              {backgrounded ? <Warn text={t('trips.track.backgroundWarn')} /> : null}
              {q === 'weak' ? <Warn text={t('trips.track.weakHint')} /> : null}
            </Card>
          ) : null}

          <RouteMap route={pts} live={!reviewing} height={reviewing ? 240 : 260} testID="track-map" />

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            <Stat label={t('trips.track.distance')} value={km1(session.distanceKm)} testID="track-distance" />
            <Stat label={t('trips.track.duration')} value={clock(elapsed)} testID="track-duration" />
            <Stat label={t('trips.track.points')} value={String(session.accepted)} testID="track-points" />
            {reviewing && session.distanceKm > 0 && elapsed > 0 ? <Stat label={t('trips.track.review.avgSpeed')} value={t('trips.detail.speedPerHour', { value: Math.round(session.distanceKm / (elapsed / 3_600_000)) })} /> : null}
          </View>
          <Text variant="caption" tone="tertiary" testID="track-quality">
            {[session.rejectedAccuracy + session.rejectedJump > 0 ? t('trips.track.ignored', { count: session.rejectedAccuracy + session.rejectedJump }) : null, session.interruptions > 0 ? t('trips.track.interruptions', { count: session.interruptions }) : null].filter(Boolean).join(' · ')}
          </Text>

          {reviewing ? (
            <View style={{ gap: spacing.md }}>
              {restored ? <Card testID="track-restored-note"><Warn text={t('trips.track.review.restoredNote')} /></Card> : null}
              {tooShort ? <Card style={{ borderColor: colors.warning }}><Warn text={t('trips.track.review.tooShort')} /></Card> : null}
              <Button label={t('trips.track.review.save')} size="lg" fullWidth disabled={tooShort} onPress={doSave} />
              <Button label={t('trips.track.discard')} icon={Trash2} variant="danger" fullWidth onPress={() => setConfirmDiscard(true)} />
            </View>
          ) : (
            <View style={{ gap: spacing.md }}>
              <Button label={t('trips.track.stop')} icon={Square} size="lg" fullWidth onPress={() => useTracker.getState().stop()} />
              <Button label={t('trips.track.discard')} icon={Trash2} variant="ghost" fullWidth onPress={() => setConfirmDiscard(true)} />
            </View>
          )}
        </View>
        <ConfirmDialog visible={confirmDiscard} destructive title={t('trips.track.review.discardTitle')} message={t('trips.track.review.discardBody')} confirmLabel={t('common.delete')} cancelLabel={t('common.cancel')}
          onCancel={() => setConfirmDiscard(false)} onConfirm={() => { setConfirmDiscard(false); useTracker.getState().discard(); router.replace('/trips'); }} />
      </Screen>
    );
  }

  /* ---------------------------------------------------------------- permission / error states */
  if (phase === 'requesting') {
    return <Screen title={title} headerLeft={back}><Card style={{ gap: spacing.md, alignItems: 'center' }} testID="track-requesting"><Icon icon={Pause} size={28} tone="accent" /><Text variant="bodyStrong">{t('trips.track.requesting')}</Text></Card></Screen>;
  }
  if (phase === 'denied') {
    return (
      <Screen title={title} headerLeft={back}>
        <Card testID="track-denied"><EmptyState icon={MapPinOff} title={t('trips.track.denied.title')} body={t('trips.track.denied.body')} action={{ label: t('trips.track.denied.retry'), onPress: start }} /></Card>
        <View style={{ marginTop: spacing.lg }}><Button label={t('trips.track.manual')} variant="secondary" fullWidth onPress={manual} /></View>
      </Screen>
    );
  }
  if (phase === 'blocked') {
    return (
      <Screen title={title} headerLeft={back}>
        <Card testID="track-blocked"><EmptyState icon={MapPinOff} title={t('trips.track.blocked.title')} body={t('trips.track.blocked.body')} action={{ label: t('trips.track.blocked.settings'), onPress: () => void Linking.openSettings() }} /></Card>
        <View style={{ marginTop: spacing.lg }}><Button label={t('trips.track.manual')} variant="secondary" fullWidth onPress={manual} /></View>
      </Screen>
    );
  }
  if (phase === 'error') {
    return (
      <Screen title={title} headerLeft={back}>
        <Card testID="track-error"><ErrorState title={t('trips.track.error.title')} body={t('trips.track.error.body')} retryLabel={t('trips.track.error.retry')} onRetry={start} /></Card>
        <View style={{ marginTop: spacing.lg }}><Button label={t('trips.track.manual')} variant="secondary" fullWidth onPress={manual} /></View>
      </Screen>
    );
  }

  /* ---------------------------------------------------------------- consent (idle) */
  return (
    <Screen title={title} subtitle={moto ? `${moto.brand} ${moto.model}` : undefined} headerLeft={back}>
      <Card style={{ gap: spacing.md }} testID="track-consent">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Icon icon={Navigation} size={20} tone="accent" /></View>
          <Text variant="heading" style={{ flex: 1 }}>{t('trips.track.consentTitle')}</Text>
        </View>
        {(['consent1', 'consent2', 'consent3', 'consent4'] as const).map((k) => (
          <View key={k} style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Text variant="body" tone="accent">•</Text>
            <Text variant="body" tone="secondary" style={{ flex: 1 }}>{t(`trips.track.${k}`)}</Text>
          </View>
        ))}
      </Card>
      <View style={{ gap: spacing.md, marginTop: spacing.xl }}>
        <Button label={t('trips.track.start')} icon={Navigation} size="lg" fullWidth onPress={start} />
        <Button label={t('trips.track.manual')} variant="secondary" fullWidth onPress={manual} />
      </View>
    </Screen>
  );
}

function Warn({ text }: { text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
      <Icon icon={AlertTriangle} size={18} tone="warning" />
      <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{text}</Text>
    </View>
  );
}
