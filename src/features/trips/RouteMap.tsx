import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { Text } from '@/components/ui/Text';
import type { RoutePoint } from '@/domain/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

interface Props {
  route: readonly RoutePoint[];
  /** Live mode: highlights the latest point as the current position instead of an end flag. */
  live?: boolean;
  height?: number;
  testID?: string;
}

/**
 * Route trace drawn with react-native-svg. There is no tile/map library in this project, so this is a plain trace
 * (equirectangular, north up) with start/end markers; it is labelled "no base map" in the UI. Interruptions (new
 * segments) are not joined by a solid line: a dashed connector marks the gap.
 */
export function RouteMap({ route, live, height = 220, testID }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const pad = 22;
  const body = (() => {
    if (w <= 0 || route.length === 0) return null;
    const lats = route.map((p) => p.lat);
    const lngs = route.map((p) => p.lng);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    const kx = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
    const spanX = Math.max((maxLng - minLng) * kx, 1e-6);
    const spanY = Math.max(maxLat - minLat, 1e-6);
    const scale = Math.min((w - pad * 2) / spanX, (height - pad * 2) / spanY);
    const ox = (w - spanX * scale) / 2;
    const oy = (height - spanY * scale) / 2;
    const xy = (p: RoutePoint) => [ox + (p.lng - minLng) * kx * scale, oy + (maxLat - p.lat) * scale] as const;
    const segs = new Map<number, RoutePoint[]>();
    route.forEach((p) => segs.set(p.seg, [...(segs.get(p.seg) ?? []), p]));
    const ordered = [...segs.entries()].sort((a, b) => a[0] - b[0]).map(([, pts]) => pts);
    const path = (pts: RoutePoint[]) => pts.map((p, i) => { const [x, y] = xy(p); return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }).join(' ');
    const first = xy(route[0]);
    const last = xy(route[route.length - 1]);
    return (
      <Svg width={w} height={height}>
        {[0.25, 0.5, 0.75].map((f) => (
          <React.Fragment key={f}>
            <Line x1={w * f} y1={0} x2={w * f} y2={height} stroke={colors.border} strokeWidth={1} opacity={0.5} />
            <Line x1={0} y1={height * f} x2={w} y2={height * f} stroke={colors.border} strokeWidth={1} opacity={0.5} />
          </React.Fragment>
        ))}
        {ordered.slice(1).map((pts, i) => {
          const a = xy(ordered[i][ordered[i].length - 1]);
          const b = xy(pts[0]);
          return <Line key={`gap${i}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={colors.warning} strokeWidth={2} strokeDasharray="4 5" />;
        })}
        {ordered.map((pts, i) => (pts.length > 1
          ? <Path key={i} d={path(pts)} stroke={colors.accent} strokeWidth={4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          : <Circle key={i} cx={xy(pts[0])[0]} cy={xy(pts[0])[1]} r={3} fill={colors.accent} />))}
        <Circle cx={first[0]} cy={first[1]} r={7} fill={colors.success} stroke={colors.surface} strokeWidth={3} />
        {live
          ? (<><Circle cx={last[0]} cy={last[1]} r={13} fill={colors.accent} opacity={0.22} /><Circle cx={last[0]} cy={last[1]} r={7} fill={colors.info} stroke={colors.surface} strokeWidth={3} /></>)
          : route.length > 1 ? <Circle cx={last[0]} cy={last[1]} r={7} fill={colors.danger} stroke={colors.surface} strokeWidth={3} /> : null}
      </Svg>
    );
  })();
  return (
    <View testID={testID} accessibilityRole="image" accessibilityLabel={t('trips.track.mapNote')} style={{ gap: spacing.sm }}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height, borderRadius: radius.md, backgroundColor: colors.surfaceSunken, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' }}>
        {body}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, alignItems: 'center' }}>
        <Legend color={colors.success} label={t('trips.track.mapStart')} />
        <Legend color={live ? colors.info : colors.danger} label={t(live ? 'trips.track.mapCurrent' : 'trips.track.mapEnd')} />
        {new Set(route.map((p) => p.seg)).size > 1 ? <Legend color={colors.warning} label={t('trips.track.mapGap')} /> : null}
        <Text variant="caption" tone="tertiary" style={{ flexShrink: 1 }}>{t('trips.track.mapNote')}</Text>
      </View>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      <Text variant="caption" tone="secondary">{label}</Text>
    </View>
  );
}
