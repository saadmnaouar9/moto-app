import { useRouter } from 'expo-router';
import { FolderOpen, Fuel, Navigation, Plus, Receipt, Route, TrendingDown, TrendingUp, Wrench, type LucideIcon } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Button } from '@/components/ui/Button';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { FuelGauge } from '@/components/ui/FuelGauge';
import { Icon } from '@/components/ui/Icon';
import { PressableScale } from '@/components/ui/PressableScale';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Sparkline } from '@/components/ui/Sparkline';
import { StackedBar } from '@/components/ui/StackedBar';
import { Text } from '@/components/ui/Text';
import type { ActivityItem } from '@/domain/activity';
import type { Dashboard } from '@/domain/dashboard';
import { documentState, type DocumentSummary } from '@/domain/documents';
import { bindingLimit, type DueInfo, type MaintenanceStatus } from '@/domain/maintenance';
import type { Motorcycle } from '@/domain/types';
import { insufficiencyMessage } from '@/features/fuel/meta';
import { MotoPhoto } from '@/features/garage/MotoPhoto';
import { categoryColor } from '@/features/expenses/meta';
import { CategoryBubble, SourceBadge } from '@/features/expenses/rows';
import { StatusBadge } from '@/features/documents/rows';
import { useFormat } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

type Fmt = ReturnType<typeof useFormat>;

/* ---------- Hero ---------- */
export function HeroCard({ moto, onPress }: { moto: Motorcycle; onPress: () => void }) {
  const { t } = useTranslation();
  const f = useFormat();
  const name = `${moto.brand} ${moto.model}`;
  const chips = [moto.year ? String(moto.year) : null, moto.engineCc ? `${moto.engineCc} ${t('garage.units.cc')}` : null].filter(Boolean) as string[];
  return (
    <Card padded={false} raised onPress={onPress} accessibilityLabel={`${name}, ${f.km(moto.currentMileage)}`} style={{ overflow: 'hidden' }}>
      <MotoPhoto path={moto.photoPath} label={name} artWidth={150} style={{ height: 170 }} />
      <View style={{ padding: spacing.lg, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.md }}>
        <View style={{ flexShrink: 1 }}>
          <Text variant="overline" tone="tertiary">{t('dashboard.mileage')}</Text>
          <Text variant="numericLarge" style={{ fontSize: 34, lineHeight: 40 }} numberOfLines={1} adjustsFontSizeToFit>{f.km(moto.currentMileage)}</Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          {moto.registrationNumber ? <PlateTag value={moto.registrationNumber} /> : null}
          <View style={{ flexDirection: 'row', gap: 6 }}>{chips.map((c) => <Badge key={c} label={c} />)}</View>
        </View>
      </View>
    </Card>
  );
}

export function PlateTag({ value }: { value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }}>
      <Text variant="caption" style={{ fontFamily: 'Inter_600SemiBold', letterSpacing: 0.6, fontSize: 12, lineHeight: 16 }}>{value}</Text>
    </View>
  );
}

/* ---------- Range ---------- */
export function RangeCard({ data, moto }: { data: Pick<Dashboard, 'range'>; moto: Motorcycle }) {
  const { t } = useTranslation();
  const f = useFormat();
  const { colors } = useTheme();
  const router = useRouter();
  const r = data.range;
  const open = () => router.push('/fuel');
  if (r.status !== 'ok') {
    return (
      <Card onPress={r.reason === 'noTank' ? undefined : open} accessibilityLabel={t('dashboard.range')}>
        <SectionHeader title={t('dashboard.range')} />
        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
          <IconBubble icon={Fuel} />
          <Text variant="body" tone="secondary" style={{ flex: 1 }}>{t(`dashboard.rangeUnavailable.${r.reason}`)}</Text>
        </View>
        {r.reason !== 'noTank' ? <Text variant="caption" tone="accent" style={{ marginTop: spacing.md, fontFamily: 'Inter_600SemiBold' }}>{t('fuel.dash.rangeAdd')}</Text> : null}
      </Card>
    );
  }
  const fraction = r.fraction ?? 0;
  const tone = fraction < 0.15 ? 'danger' : fraction < 0.3 ? 'warning' : 'accent';
  const basis = t(r.consumptionSource === 'measured' ? 'dashboard.rangeMeasured' : 'dashboard.rangeDeclared', { value: f.consumption(r.consumptionLPer100 ?? 0) });
  return (
    <Card onPress={open} accessibilityLabel={`${t('dashboard.range')}: ${f.km(r.rangeKm ?? 0)}`}>
      <SectionHeader title={t('dashboard.range')} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
        <FuelGauge fraction={fraction} size={132} tone={tone} accessibilityLabel={`${t('dashboard.range')}: ${f.km(r.rangeKm ?? 0)}`}>
          <Text variant="numericLarge" style={{ fontSize: 30, lineHeight: 34 }}>{f.number(r.rangeKm ?? 0)}</Text>
          <Text variant="caption" tone="secondary">{t('dashboard.rangeUnit')}</Text>
        </FuelGauge>
        <View style={{ flex: 1, gap: spacing.sm }}>
          <Text variant="bodyStrong">{t('dashboard.rangeLeft', { liters: f.liters(r.remainingLiters ?? 0), tank: f.liters(moto.tankCapacityL ?? 0, 0) })}</Text>
          <Text variant="caption" tone="secondary">{basis}</Text>
        </View>
      </View>
      {r.stale ? (
        <View style={{ marginTop: spacing.md, backgroundColor: colors.warningSoft, borderRadius: radius.sm, padding: spacing.sm + 2 }}>
          <Text variant="caption" tone="warning">{t('dashboard.rangeStale')}</Text>
        </View>
      ) : null}
      <Text variant="caption" tone="tertiary" style={{ marginTop: spacing.md }}>{t('dashboard.rangeDisclaimer')}</Text>
    </Card>
  );
}

function IconBubble({ icon, tone = 'accent' }: { icon: LucideIcon; tone?: 'accent' | 'success' | 'info' }) {
  const { colors } = useTheme();
  const bg = tone === 'success' ? colors.successSoft : tone === 'info' ? colors.infoSoft : colors.accentSoft;
  return (
    <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon icon={icon} size={20} tone={tone} />
    </View>
  );
}

/* ---------- Next maintenance ---------- */
const STATUS_TONE: Record<MaintenanceStatus, BadgeTone> = { overdue: 'danger', dueSoon: 'warning', upcoming: 'neutral' };

export function dueText(info: DueInfo, t: TFunction, f: Fmt): string {
  const lim = bindingLimit(info);
  if (!lim) return '';
  const value = lim.kind === 'km' ? f.km(Math.abs(lim.value)) : t('dashboard.days', { count: Math.abs(lim.value) });
  if (info.status === 'overdue') return t('dashboard.overdueBy', { value });
  if (lim.kind === 'days' && lim.value === 0) return t('dashboard.today');
  return t('dashboard.inValue', { value });
}

export function NextMaintenanceCard({ data }: { data: Dashboard }) {
  const { t } = useTranslation();
  const f = useFormat();
  const router = useRouter();
  const d = data.nextMaintenance;
  const go = () => router.navigate('/maintenance');
  if (!d) {
    return (
      <Card onPress={go} accessibilityLabel={t('dashboard.noSchedulesTitle')}>
        <SectionHeader title={t('dashboard.nextMaintenance')} />
        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
          <IconBubble icon={Wrench} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{t('dashboard.noSchedulesTitle')}</Text>
            <Text variant="caption" tone="secondary">{t('dashboard.noSchedulesBody')}</Text>
          </View>
        </View>
      </Card>
    );
  }
  const barTone = d.status === 'overdue' ? 'danger' : d.status === 'dueSoon' ? 'warning' : 'accent';
  const more = data.overdueCount - (d.status === 'overdue' ? 1 : 0);
  return (
    <Card onPress={go} accessibilityLabel={`${t('dashboard.nextMaintenance')}: ${d.schedule.title}`}>
      <SectionHeader title={t('dashboard.nextMaintenance')} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Text variant="subheading" numberOfLines={1}>{d.schedule.title}</Text>
          <Text variant="body" tone={d.status === 'overdue' ? 'danger' : 'secondary'}>{dueText(d, t, f)}</Text>
        </View>
        <Badge label={t(`dashboard.status.${d.status}`)} tone={STATUS_TONE[d.status]} />
      </View>
      <View style={{ marginTop: spacing.md }}><ProgressBar value={d.progress} tone={barTone} /></View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm }}>
        <Text variant="caption" tone="tertiary">{d.dueMileage != null ? f.km(d.dueMileage) : ''}</Text>
        <Text variant="caption" tone="tertiary">{d.dueOn ? f.date(d.dueOn) : ''}</Text>
      </View>
      {more > 0 ? <Text variant="caption" tone="danger" style={{ marginTop: spacing.sm }}>{t('dashboard.moreOverdue', { count: more })}</Text> : null}
    </Card>
  );
}

/* ---------- Monthly expenses ---------- */

export function MonthExpensesCard({ data }: { data: Dashboard }) {
  const { t } = useTranslation();
  const f = useFormat();
  const { colors } = useTheme();
  const router = useRouter();
  const m = data.month;
  const delta = m.deltaPct;
  return (
    <Card onPress={() => router.navigate('/expenses')} accessibilityLabel={t('dashboard.monthExpenses')}>
      <SectionHeader title={t('dashboard.monthExpenses')} />
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text variant="numeric" style={{ fontSize: 28, lineHeight: 34 }}>{f.money(m.total)}</Text>
        {delta !== null ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon icon={delta > 0 ? TrendingUp : TrendingDown} size={16} tone={delta > 0 ? 'warning' : 'success'} />
            <Text variant="caption" tone={delta > 0 ? 'warning' : 'success'} style={{ fontFamily: 'Inter_600SemiBold' }}>{t('dashboard.vsLast', { pct: f.percent(delta) })}</Text>
          </View>
        ) : null}
      </View>
      {m.total > 0 ? (
        <>
          <View style={{ marginVertical: spacing.md }}><StackedBar segments={m.byCategory.map((c) => ({ share: c.share, color: categoryColor(c.category, colors.chart) }))} /></View>
          <View style={{ gap: 6 }}>
            {m.byCategory.slice(0, 4).map((c) => (
              <View key={c.category} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: categoryColor(c.category, colors.chart) }} />
                <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{t(`categories.${c.category}`)}</Text>
                <Text variant="caption" style={{ fontFamily: 'Inter_600SemiBold' }}>{f.money(c.amount)}</Text>
              </View>
            ))}
          </View>
        </>
      ) : (
        <Text variant="caption" tone="secondary" style={{ marginTop: spacing.sm }}>{t('dashboard.noExpenses')}</Text>
      )}
    </Card>
  );
}

/* ---------- Recent expenses ---------- */

export function RecentExpensesCard({ data }: { data: Dashboard }) {
  const { t } = useTranslation();
  const f = useFormat();
  const router = useRouter();
  const list = data.recentExpenses;
  return (
    <Card testID="dashboard-recent-expenses">
      <SectionHeader title={t('dashboard.recentExpenses')} actionLabel={list.length > 0 ? t('expenses.viewAll') : undefined} onAction={() => router.navigate('/expenses')} />
      {list.length === 0 ? (
        <Text variant="caption" tone="secondary">{t('dashboard.noRecentExpenses')}</Text>
      ) : (
        <View style={{ gap: spacing.md }}>
          {list.map((e) => (
            <PressableScale key={e.id} haptic="tap" scaleTo={0.99} accessibilityLabel={`${e.description || t(`categories.${e.category}`)}, ${f.money(e.amount)}`} onPress={() => router.push({ pathname: '/expense/[id]', params: { id: e.id } })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <CategoryBubble category={e.category} size={36} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyStrong" numberOfLines={1}>{e.description || t(`categories.${e.category}`)}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text variant="caption" tone="tertiary">{f.dateShort(e.spentOn)}</Text>
                  <SourceBadge expense={e} />
                </View>
              </View>
              <Text variant="bodyStrong">{f.money(e.amount)}</Text>
            </PressableScale>
          ))}
        </View>
      )}
    </Card>
  );
}

/* ---------- Documents ---------- */

/** Expired and soon-to-expire documents of this motorcycle (and the user's general ones). Real data only. */
export function DocumentsCard({ summary, today, onOpen, onAdd }: { summary: DocumentSummary; today: string; onOpen: (id?: string) => void; onAdd: () => void }) {
  const { t } = useTranslation();
  const urgent = [...summary.expired, ...summary.expiringSoon];
  return (
    <Card testID="dashboard-documents">
      <SectionHeader title={t('dashboard.documents')} actionLabel={summary.total > 0 ? t('expenses.viewAll') : undefined} onAction={() => onOpen()} />
      {summary.total === 0 ? (
        <View style={{ gap: spacing.md }}>
          <Text variant="caption" tone="secondary">{t('dashboard.noDocuments')}</Text>
          <Button label={t('documents.add')} icon={Plus} variant="secondary" fullWidth onPress={onAdd} />
        </View>
      ) : urgent.length === 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <IconBubble icon={FolderOpen} />
          <Text variant="body" tone="secondary" style={{ flex: 1 }}>{t('dashboard.documentsOk', { count: summary.total })}</Text>
        </View>
      ) : (
        <View style={{ gap: spacing.md }}>
          {urgent.slice(0, 3).map((d) => (
            <PressableScale key={d.id} haptic="tap" scaleTo={0.99} accessibilityLabel={d.title} onPress={() => onOpen(d.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyStrong" numberOfLines={1}>{d.title}</Text>
                <StatusBadge state={documentState(d, today)} />
              </View>
            </PressableScale>
          ))}
          {urgent.length > 3 ? <Text variant="caption" tone="tertiary">{t('dashboard.moreDocuments', { count: urgent.length - 3 })}</Text> : null}
        </View>
      )}
    </Card>
  );
}

/* ---------- Fuel statistics ---------- */
function Metric({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceSunken, borderRadius: radius.md, padding: spacing.md, gap: 2 }}>
      <Text variant="overline" tone="tertiary" numberOfLines={1} style={{ fontSize: 10 }}>{label}</Text>
      <Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

export function FuelStatsCard({ data }: { data: Dashboard }) {
  const { t } = useTranslation();
  const f = useFormat();
  const router = useRouter();
  const s = data.fuelStats;
  const open = () => router.push('/fuel');
  if (s.status !== 'ok') {
    const msg = insufficiencyMessage(s);
    return (
      <Card onPress={open} accessibilityLabel={t('dashboard.fuel')}>
        <SectionHeader title={t('dashboard.fuel')} />
        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }} testID="dashboard-fuel-insufficient">
          <IconBubble icon={Fuel} />
          <Text variant="body" tone="secondary" style={{ flex: 1 }}>{t(msg.key, { count: msg.count })}</Text>
        </View>
        <Text variant="caption" tone="accent" style={{ marginTop: spacing.md, fontFamily: 'Inter_600SemiBold' }}>{t('fuel.dash.rangeAdd')}</Text>
      </Card>
    );
  }
  return (
    <Card onPress={open} accessibilityLabel={t('dashboard.fuel')}>
      <SectionHeader title={t('dashboard.fuel')} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Metric label={t('dashboard.avgCons')} value={f.consumption(s.avgLPer100 ?? 0)} />
        <Metric label={t('dashboard.lastCons')} value={f.consumption(s.lastLPer100 ?? 0)} />
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
        <Metric label={t('dashboard.costPerKm')} value={`${f.number(s.costPerKm ?? 0, 2)} DH`} />
        <Metric label={t('dashboard.pricePerL')} value={`${f.number(s.avgPricePerLiter ?? 0, 2)} DH`} />
      </View>
      <View style={{ marginTop: spacing.md }}><Sparkline values={s.intervals.slice(-10).map((i) => i.lPer100)} /></View>
      <Text variant="caption" tone="tertiary" style={{ marginTop: spacing.sm }}>
        {t('dashboard.fuelMethod')}{s.ignoredFills + s.excludedIntervals > 0 ? ` ${t('dashboard.fuelIgnored', { count: s.ignoredFills + s.excludedIntervals })}` : ''}
      </Text>
    </Card>
  );
}

/* ---------- Fuel this month + latest fill ---------- */
export function FuelMonthCard({ data }: { data: Dashboard }) {
  const { t } = useTranslation();
  const f = useFormat();
  const router = useRouter();
  const { fuelMonth: m, lastFuel: last, daysSinceFill: days } = data;
  if (!last) {
    return (
      <Card onPress={() => router.push('/fuel/new')} accessibilityLabel={t('fuel.dash.none')}>
        <SectionHeader title={t('fuel.dash.month')} />
        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }} testID="dashboard-fuel-empty">
          <IconBubble icon={Fuel} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="bodyStrong">{t('fuel.dash.none')}</Text>
            <Text variant="caption" tone="secondary">{t('fuel.dash.noneBody')}</Text>
          </View>
        </View>
        <Text variant="caption" tone="accent" style={{ marginTop: spacing.md, fontFamily: 'Inter_600SemiBold' }}>{t('fuel.dash.rangeAdd')}</Text>
      </Card>
    );
  }
  const ago = days === 0 ? t('fuel.dash.today') : t('fuel.dash.daysAgo', { count: days ?? 0 });
  return (
    <Card onPress={() => router.push('/fuel')} accessibilityLabel={t('fuel.dash.month')}>
      <SectionHeader title={t('fuel.dash.month')} />
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text variant="numeric" testID="dashboard-fuel-month" style={{ fontSize: 28, lineHeight: 34 }}>{f.money(m.spent)}</Text>
        <Text variant="caption" tone="secondary">{m.fills > 0 ? t('fuel.dash.monthTotal', { liters: f.liters(m.liters, 1), count: m.fills }) : t('fuel.dash.empty')}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md }} testID="dashboard-last-fill">
        <FillMark full={last.isFullTank} />
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong" numberOfLines={1}>{t('fuel.dash.last')} · {t(last.isFullTank ? 'fuel.fullShort' : 'fuel.partialShort')}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>{f.liters(last.liters, 2)} · {f.money(last.totalPrice)} · {f.date(last.filledOn)} ({ago})</Text>
        </View>
      </View>
    </Card>
  );
}

function FillMark({ full }: { full: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: full ? colors.accentSoft : colors.warningSoft, borderWidth: full ? 0 : 1.5, borderStyle: 'dashed', borderColor: colors.warning, alignItems: 'center', justifyContent: 'center' }}>
      <Icon icon={Fuel} size={20} tone={full ? 'accent' : 'warning'} />
    </View>
  );
}

/* ---------- Trips ---------- */
export function TripsCard({ data }: { data: Dashboard }) {
  const { t } = useTranslation();
  const f = useFormat();
  const router = useRouter();
  const { tripMonth, recentTrips, tripCount } = data;
  return (
    <Card testID="dashboard-trips" style={{ gap: spacing.md }}>
      <SectionHeader title={t('trips.dash.month')} actionLabel={tripCount > 0 ? t('trips.dash.open') : undefined} onAction={() => router.push('/trips')} />
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text variant="numeric" testID="dashboard-trips-km" style={{ fontSize: 28, lineHeight: 34 }}>{f.km(tripMonth.km)}</Text>
        <Text variant="caption" tone="secondary" testID="dashboard-trips-count">{tripMonth.count > 0 ? t('trips.dash.count', { count: tripMonth.count }) : t('trips.dash.empty')}</Text>
      </View>
      {recentTrips.length === 0 ? (
        <Text variant="caption" tone="secondary">{t('trips.dash.noneBody')}</Text>
      ) : recentTrips.map((tr) => (
        <PressableScale key={tr.id} haptic="tap" scaleTo={0.99} onPress={() => router.push({ pathname: '/trip/[id]', params: { id: tr.id } })} accessibilityLabel={`${tr.title}, ${f.km(tr.distanceKm)}, ${f.date(tr.startedOn)}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }} testID={`dashboard-trip-${tr.id}`}>
          <IconBubble icon={Route} tone="success" />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong" numberOfLines={1}>{tr.title}</Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>{f.date(tr.startedOn)}</Text>
          </View>
          <Text variant="bodyStrong">{f.km(tr.distanceKm)}</Text>
        </PressableScale>
      ))}
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}><Button label={t('trips.dash.start')} icon={Navigation} variant="secondary" onPress={() => router.push('/trip/track')} /></View>
        <View style={{ flex: 1 }}><Button label={t('trips.dash.add')} icon={Plus} variant="secondary" onPress={() => router.push('/trip/new')} /></View>
      </View>
    </Card>
  );
}

/* ---------- Recent activity ---------- */
const KIND_ICON: Record<ActivityItem['kind'], LucideIcon> = { fuel: Fuel, maintenance: Wrench, trip: Route };

export function ActivityCard({ items }: { items: ActivityItem[] }) {
  const { t } = useTranslation();
  const f = useFormat();
  const { colors } = useTheme();
  return (
    <Card padded={false}>
      <View style={{ padding: spacing.lg, paddingBottom: spacing.sm }}><SectionHeader title={t('dashboard.recent')} /></View>
      {items.length === 0 ? (
        <Text variant="caption" tone="secondary" style={{ padding: spacing.lg, paddingTop: 0 }}>{t('dashboard.recentEmpty')}</Text>
      ) : (
        items.map((it, i) => {
          const title = it.kind === 'maintenance' ? it.record.title : it.kind === 'trip' ? it.record.title : t('dashboard.activity.fuel');
          const detail =
            it.kind === 'fuel' ? t('dashboard.fuelLine', { liters: f.liters(it.record.liters), price: f.money(it.record.totalPrice) })
            : it.kind === 'maintenance' ? `${t('dashboard.activity.maintenance')}${it.record.cost > 0 ? ` · ${f.money(it.record.cost)}` : ''}`
            : t('dashboard.tripLine', { km: f.km(it.record.distanceKm) });
          return (
            <View key={it.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth * 1.5, borderTopColor: colors.border }} accessibilityLabel={`${title}, ${detail}, ${f.date(it.date)}`} accessible testID={`activity-${i}`}>
              <IconBubble icon={KIND_ICON[it.kind]} tone={it.kind === 'fuel' ? 'info' : it.kind === 'trip' ? 'success' : 'accent'} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong" numberOfLines={1}>{title}</Text>
                <Text variant="caption" tone="secondary" numberOfLines={1}>{detail}</Text>
              </View>
              <Text variant="caption" tone="tertiary">{f.dateShort(it.date)}</Text>
            </View>
          );
        })
      )}
    </Card>
  );
}

/* ---------- Quick actions ---------- */
export interface QuickAction { key: string; icon: LucideIcon; label: string; onPress?: () => void }

/** An action without `onPress` is rendered disabled and labelled "Soon": never a dead, clickable-looking button. */
export function QuickActions({ actions }: { actions: QuickAction[] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View>
      <SectionHeader title={t('dashboard.quick')} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {actions.map((a) => {
          const enabled = !!a.onPress;
          return (
            <PressableScale key={a.key} disabled={!enabled} haptic="tap" onPress={a.onPress ?? (() => undefined)} accessibilityLabel={enabled ? a.label : `${a.label}, ${t('dashboard.soon')}`} accessibilityHint={enabled ? undefined : t('dashboard.quickSoonHint')} accessibilityState={{ disabled: !enabled }}
              style={{ flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth * 1.5, borderColor: colors.border, paddingVertical: spacing.md, alignItems: 'center', gap: 6, opacity: enabled ? 1 : 0.6 }}>
              <IconBubble icon={a.icon} />
              <Text variant="caption" style={{ fontFamily: 'Inter_600SemiBold' }} numberOfLines={1}>{a.label}</Text>
              {!enabled ? <Text variant="caption" tone="tertiary" style={{ fontSize: 10, lineHeight: 12 }}>{t('dashboard.soon')}</Text> : <View style={{ height: 12 }} />}
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

export const QUICK_ICONS = { fuel: Fuel, maintenance: Wrench, expense: Receipt, trip: Route } as const;
