import { addDays, daysBetween } from './dates';
import type { MaintenanceSchedule } from './types';

export type MaintenanceStatus = 'overdue' | 'dueSoon' | 'upcoming';

export interface DueInfo {
  schedule: MaintenanceSchedule;
  status: MaintenanceStatus;
  /** Negative = overdue by that many km. null when the schedule has no mileage interval. */
  remainingKm: number | null;
  /** Negative = overdue by that many days. null when the schedule has no calendar interval. */
  remainingDays: number | null;
  dueMileage: number | null;
  dueOn: string | null;
  /** Share of the interval already used (max of km/day shares). >1 means overdue. */
  progress: number;
}

export const DEFAULT_LEAD = { days: 7, km: 300 } as const;
const RANK: Record<MaintenanceStatus, number> = { overdue: 0, dueSoon: 1, upcoming: 2 };

export function evaluateSchedule(
  s: MaintenanceSchedule, currentMileage: number, today: string, lead: { days: number; km: number } = DEFAULT_LEAD,
): DueInfo {
  const dueMileage = s.nextDueMileage ?? (s.intervalKm != null && s.lastDoneMileage != null ? s.lastDoneMileage + s.intervalKm : null);
  const dueOn = s.nextDueOn ?? (s.intervalDays != null && s.lastDoneOn ? addDays(s.lastDoneOn, s.intervalDays) : null);
  const remainingKm = dueMileage != null ? dueMileage - currentMileage : null;
  const remainingDays = dueOn ? daysBetween(today, dueOn) : null;

  const overdue = (remainingKm != null && remainingKm <= 0) || (remainingDays != null && remainingDays < 0);
  const soon = (remainingKm != null && remainingKm <= lead.km) || (remainingDays != null && remainingDays <= lead.days);
  const shares: number[] = [];
  if (s.intervalKm && s.lastDoneMileage != null) shares.push((currentMileage - s.lastDoneMileage) / s.intervalKm);
  if (s.intervalDays && s.lastDoneOn) shares.push(-daysBetween(today, s.lastDoneOn) / s.intervalDays);
  const progress = shares.length ? Math.max(0, ...shares) : 0;
  return { schedule: s, status: overdue ? 'overdue' : soon ? 'dueSoon' : 'upcoming', remainingKm, remainingDays, dueMileage, dueOn, progress };
}

/** Fraction of the interval left; the smaller, the more urgent. Overdue items are <= 0. */
function urgency(d: DueInfo): number {
  const parts: number[] = [];
  if (d.remainingKm != null && d.schedule.intervalKm) parts.push(d.remainingKm / d.schedule.intervalKm);
  if (d.remainingDays != null && d.schedule.intervalDays) parts.push(d.remainingDays / d.schedule.intervalDays);
  if (!parts.length) parts.push(d.remainingKm ?? d.remainingDays ?? Infinity);
  return Math.min(...parts);
}

/** Active schedules for one motorcycle, most urgent first (overdue → due soon → upcoming). */
export function rankSchedules(schedules: readonly MaintenanceSchedule[], currentMileage: number, today: string, lead = DEFAULT_LEAD): DueInfo[] {
  return schedules
    .filter((s) => s.isActive)
    .map((s) => evaluateSchedule(s, currentMileage, today, lead))
    .sort((a, b) => RANK[a.status] - RANK[b.status] || urgency(a) - urgency(b));
}

/**
 * The single limit worth showing a person: the one already exceeded (overdue), otherwise the one closest to
 * running out relative to its own interval. Returns null when the schedule has no due point at all.
 */
export function bindingLimit(d: DueInfo): { kind: 'km' | 'days'; value: number } | null {
  const km = d.remainingKm;
  const days = d.remainingDays;
  if (km == null && days == null) return null;
  if (d.status === 'overdue') {
    if (km != null && km <= 0) return { kind: 'km', value: km };
    return { kind: 'days', value: days as number };
  }
  const fk = km != null && d.schedule.intervalKm ? km / d.schedule.intervalKm : Infinity;
  const fd = days != null && d.schedule.intervalDays ? days / d.schedule.intervalDays : Infinity;
  if (km != null && (days == null || fk <= fd)) return { kind: 'km', value: km };
  return { kind: 'days', value: days as number };
}
