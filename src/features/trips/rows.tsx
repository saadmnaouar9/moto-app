import { Briefcase, ChevronLeft, ChevronRight, Compass, Mountain, Route as RouteIcon, Satellite, Star, type LucideIcon } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { PressableScale } from '@/components/ui/PressableScale';
import { Text } from '@/components/ui/Text';
import type { Trip, TripType } from '@/domain/types';
import { formatDuration, tripDistance, tripDurationMinutes } from '@/domain/trips';
import { useFormat } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export const TRIP_ICON: Record<TripType, LucideIcon> = { personal: Compass, commuting: Briefcase, touring: Mountain, other: RouteIcon };

export function TripBubble({ type, size = 40 }: { type: TripType; size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft }}>
      <Icon icon={TRIP_ICON[type]} size={Math.round(size * 0.5)} tone="accent" />
    </View>
  );
}

/** "2 h 05 min" / "35 min" / null when unknown. */
export function useDurationText() {
  const { t } = useTranslation();
  return (minutes: number | null) => {
    if (minutes == null) return null;
    const { h, m } = formatDuration(minutes);
    return h > 0 ? t('trips.detail.duration_hm', { h, m: String(m).padStart(2, '0') }) : t('trips.detail.duration_m', { m });
  };
}

/** Kilometres with up to one decimal (GPS distances), unlike `f.km` which rounds to whole km. */
export function useKm1() {
  const f = useFormat();
  const { t } = useTranslation();
  return (km: number) => `${f.number(km, 1)} ${t('garage.units.km')}`;
}

export function TripBadges({ trip }: { trip: Pick<Trip, 'trackedWithGps' | 'isFavorite'> }) {
  const { t } = useTranslation();
  return (
    <>
      {trip.trackedWithGps ? <Badge label={t('trips.gpsBadge')} tone="info" /> : null}
      {trip.isFavorite ? <Badge label={t('trips.favorite')} tone="accent" /> : null}
    </>
  );
}

/** One line of trip history: title, route/places, date and duration, distance. */
export function TripRow({ trip, onPress, last }: { trip: Trip; onPress: () => void; last?: boolean }) {
  const { t } = useTranslation();
  const f = useFormat();
  const { colors } = useTheme();
  const dur = useDurationText()(tripDurationMinutes(trip));
  const places = [trip.startLocation, trip.endLocation ?? trip.destination].filter(Boolean).join(' → ');
  const when = trip.startedTime ? t('fuel.at', { date: f.date(trip.startedOn), time: trip.startedTime }) : f.date(trip.startedOn);
  const dist = f.km(tripDistance(trip));
  return (
    <PressableScale
      accessibilityLabel={`${trip.title}, ${t(`trips.types.${trip.tripType}`)}, ${when}, ${dist}`} haptic="tap" scaleTo={0.99} onPress={onPress} testID={`trip-row-${trip.id}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}
    >
      <TripBubble type={trip.tripType} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{trip.title}</Text>
          {trip.isFavorite ? <Icon icon={Star} size={14} tone="accent" /> : null}
          {trip.trackedWithGps ? <Icon icon={Satellite} size={14} tone="info" /> : null}
        </View>
        {places ? <Text variant="caption" tone="secondary" numberOfLines={1}>{places}</Text> : null}
        <Text variant="caption" tone="tertiary" numberOfLines={1}>{[when, dur].filter(Boolean).join(' · ')}</Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <Text variant="bodyStrong">{dist}</Text>
        <Icon icon={I18nManager.isRTL ? ChevronLeft : ChevronRight} size={16} tone="textTertiary" />
      </View>
    </PressableScale>
  );
}
