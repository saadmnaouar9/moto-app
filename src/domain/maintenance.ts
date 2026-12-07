import { addDays, daysBetween } from './dates';
import type { MaintenanceInput, MaintenanceRecord, MaintenanceSchedule, ScheduleInput, ServiceType } from './types';

export type MaintenanceStatus = 'overdue' | 'dueSoon' | 'upcoming';

export interface DueInfo {
  schedule: MaintenanceSchedule;
  status: MaintenanceStatus;
  /** Negative = overdue by that many km. null when the schedule has no mileage due point. */
  remainingKm: number | null;
  /** Negative = overdue by that many days. null when the schedule has no calendar due point. */
  remainingDays: number | null;
  dueMileage: number | null;
  dueOn: string | null;
  /** Length of the current cycle (last done -> due), used to rank urgency. null when unknown. */
  spanKm: number | null;
  spanDays: number | null;
  /** Share of the cycle already used (max of km/day shares). >1 means overdue. */
  progress: number;
}

/** "Due soon" window. A display threshold only: it is NOT a maintenance interval and never decides what is due. */
export const DEFAULT_LEAD = { days: 7, km: 300 } as const;
const RANK: Record<MaintenanceStatus, number> = { overdue: 0, dueSoon: 1, upcoming: 2 };

/**
 * A reminder's live state comes from the LATEST record linked to it (so editing or deleting a record is reflected
 * everywhere without writing the reminder back). The record's own "next" values win; without them the reminder's
 * intervals apply on top of the record. With no linked record the reminder's stored values are used as-is.
 */
export function resolveSchedule(s: MaintenanceSchedule, records: readonly MaintenanceRecord[]): MaintenanceSchedule {
  const latest = latestRecord(records.filter((r) => r.scheduleId === s.id));
  if (!latest) return s;
  return {
    ...s,
    lastDoneMileage: latest.mileage,
    lastDoneOn: latest.performedOn,
    nextDueMileage: latest.nextDueMileage,
    nextDueOn: latest.nextDueOn,
  };
}
export const resolveSchedules = (schedules: readonly MaintenanceSchedule[], records: readonly MaintenanceRecord[]) =>
  schedules.map((s) => resolveSchedule(s, records));

export function latestRecord(records: readonly MaintenanceRecord[]): MaintenanceRecord | null {
  let best: MaintenanceRecord | null = null;
  for (const r of records) {
    if (!best || r.performedOn > best.performedOn || (r.performedOn === best.performedOn && r.mileage > best.mileage)) best = r;
  }
  return best;
}

export function evaluateSchedule(
  s: MaintenanceSchedule, currentMileage: number, today: string, lead: { days: number; km: number } = DEFAULT_LEAD,
): DueInfo {
  const dueMileage = s.nextDueMileage ?? (s.intervalKm != null && s.lastDoneMileage != null ? s.lastDoneMileage + s.intervalKm : null);
  const dueOn = s.nextDueOn ?? (s.intervalDays != null && s.lastDoneOn ? addDays(s.lastDoneOn, s.intervalDays) : null);
  const remainingKm = dueMileage != null ? dueMileage - currentMileage : null;
  const remainingDays = dueOn ? daysBetween(today, dueOn) : null;

  const overdue = (remainingKm != null && remainingKm <= 0) || (remainingDays != null && remainingDays < 0);
  const soon = (remainingKm != null && remainingKm <= lead.km) || (remainingDays != null && remainingDays <= lead.days);

  const spanKm = dueMileage != null && s.lastDoneMileage != null && dueMileage > s.lastDoneMileage ? dueMileage - s.lastDoneMileage : s.intervalKm;
  const spanDays = dueOn && s.lastDoneOn && daysBetween(s.lastDoneOn, dueOn) > 0 ? daysBetween(s.lastDoneOn, dueOn) : s.intervalDays;
  const shares: number[] = [];
  if (spanKm && s.lastDoneMileage != null) shares.push((currentMileage - s.lastDoneMileage) / spanKm);
  if (spanDays && s.lastDoneOn) shares.push(-daysBetween(today, s.lastDoneOn) / spanDays);
  const progress = shares.length ? Math.max(0, ...shares) : 0;
  return { schedule: s, status: overdue ? 'overdue' : soon ? 'dueSoon' : 'upcoming', remainingKm, remainingDays, dueMileage, dueOn, spanKm: spanKm ?? null, spanDays: spanDays ?? null, progress };
}

/** Fraction of the cycle left; the smaller, the more urgent. Overdue items are <= 0. */
function urgency(d: DueInfo): number {
  const parts: number[] = [];
  if (d.remainingKm != null && d.spanKm) parts.push(d.remainingKm / d.spanKm);
  if (d.remainingDays != null && d.spanDays) parts.push(d.remainingDays / d.spanDays);
  if (!parts.length) parts.push(d.remainingKm ?? d.remainingDays ?? Infinity);
  return Math.min(...parts);
}

/** Active reminders for one motorcycle, most urgent first (overdue → due soon → upcoming). Pass RESOLVED schedules. */
export function rankSchedules(schedules: readonly MaintenanceSchedule[], currentMileage: number, today: string, lead = DEFAULT_LEAD): DueInfo[] {
  return schedules
    .filter((s) => s.isActive)
    .map((s) => evaluateSchedule(s, currentMileage, today, lead))
    .sort((a, b) => RANK[a.status] - RANK[b.status] || urgency(a) - urgency(b) || a.schedule.title.localeCompare(b.schedule.title));
}

/**
 * The single limit worth showing a person: the one already exceeded (overdue), otherwise the one closest to
 * running out relative to its own cycle. Returns null when the reminder has no due point at all.
 */
export function bindingLimit(d: DueInfo): { kind: 'km' | 'days'; value: number } | null {
  const km = d.remainingKm;
  const days = d.remainingDays;
  if (km == null && days == null) return null;
  if (d.status === 'overdue') {
    if (km != null && km <= 0) return { kind: 'km', value: km };
    return { kind: 'days', value: days as number };
  }
  const fk = km != null && d.spanKm ? km / d.spanKm : Infinity;
  const fd = days != null && d.spanDays ? days / d.spanDays : Infinity;
  if (km != null && (days == null || fk <= fd)) return { kind: 'km', value: km };
  return { kind: 'days', value: days as number };
}

/* ------------------------------------------------------------------ records */

/**
 * Reminder implied by a record's "next maintenance" values when it has no reminder yet. The intervals are the gaps
 * the USER chose (next - current); nothing is invented. Returns null when the record has no next values.
 */
export function scheduleFromRecord(r: Pick<MaintenanceInput, 'motorcycleId' | 'serviceType' | 'title' | 'performedOn' | 'mileage' | 'nextDueMileage' | 'nextDueOn'>): ScheduleInput | null {
  const intervalKm = r.nextDueMileage != null && r.nextDueMileage > r.mileage ? r.nextDueMileage - r.mileage : null;
  const intervalDays = r.nextDueOn && daysBetween(r.performedOn, r.nextDueOn) > 0 ? daysBetween(r.performedOn, r.nextDueOn) : null;
  if (intervalKm == null && intervalDays == null) return null;
  return {
    motorcycleId: r.motorcycleId, serviceType: r.serviceType, title: r.title, intervalKm, intervalDays,
    lastDoneMileage: r.mileage, lastDoneOn: r.performedOn, nextDueMileage: r.nextDueMileage, nextDueOn: r.nextDueOn, isActive: true,
  };
}

export interface RecordFilter {
  query?: string;
  types?: readonly ServiceType[];
  /** Inclusive ISO bounds. */
  from?: string | null;
  to?: string | null;
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Newest first; same-day records by mileage then id so the order is stable. */
export function sortRecords(records: readonly MaintenanceRecord[]): MaintenanceRecord[] {
  return [...records].sort((a, b) => b.performedOn.localeCompare(a.performedOn) || b.mileage - a.mileage || a.id.localeCompare(b.id));
}

/** Accent/case-insensitive search over title, notes, provider (and the category label when supplied). */
export function filterRecords(records: readonly MaintenanceRecord[], f: RecordFilter, label?: (t: ServiceType) => string): MaintenanceRecord[] {
  const q = fold((f.query ?? '').trim());
  return sortRecords(records).filter((r) => {
    if (f.types?.length && !f.types.includes(r.serviceType)) return false;
    if (f.from && r.performedOn < f.from) return false;
    if (f.to && r.performedOn > f.to) return false;
    if (!q) return true;
    const hay = fold([r.title, r.notes ?? '', r.provider ?? '', label?.(r.serviceType) ?? ''].join(' '));
    return q.split(/\s+/).every((w) => hay.includes(w));
  });
}

export interface MaintenanceStats {
  count: number;
  totalSpent: number;
  /** Spend in the calendar year of `today`. */
  yearSpent: number;
  averageCost: number | null;
  /** Total per category, biggest first (zero-cost categories omitted). */
  byType: { type: ServiceType; total: number; count: number }[];
  lastServiceOn: string | null;
  lastServiceMileage: number | null;
  /** Total / km driven across the span of recorded services; null with fewer than 2 records or no distance. */
  costPerKm: number | null;
}

export function maintenanceStats(records: readonly MaintenanceRecord[], today: string): MaintenanceStats {
  const year = today.slice(0, 4);
  const totalSpent = round2(records.reduce((s, r) => s + r.cost, 0));
  const yearSpent = round2(records.filter((r) => r.performedOn.startsWith(year)).reduce((s, r) => s + r.cost, 0));
  const map = new Map<ServiceType, { total: number; count: number }>();
  for (const r of records) {
    const e = map.get(r.serviceType) ?? { total: 0, count: 0 };
    e.total += r.cost; e.count++;
    map.set(r.serviceType, e);
  }
  const byType = [...map.entries()].map(([type, v]) => ({ type, total: round2(v.total), count: v.count }))
    .filter((e) => e.total > 0).sort((a, b) => b.total - a.total || a.type.localeCompare(b.type));
  const last = latestRecord(records);
  const kms = records.map((r) => r.mileage);
  const span = records.length >= 2 ? Math.max(...kms) - Math.min(...kms) : 0;
  return {
    count: records.length, totalSpent, yearSpent,
    averageCost: records.length ? round2(totalSpent / records.length) : null,
    byType, lastServiceOn: last?.performedOn ?? null, lastServiceMileage: last?.mileage ?? null,
    costPerKm: span > 0 ? round2(totalSpent / span) : null,
  };
}
const round2 = (n: number) => Math.round(n * 100) / 100;
