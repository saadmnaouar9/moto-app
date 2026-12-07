import type { FuelRecord, MaintenanceRecord, Trip } from './types';

export type ActivityItem =
  | { kind: 'fuel'; id: string; date: string; record: FuelRecord }
  | { kind: 'maintenance'; id: string; date: string; record: MaintenanceRecord }
  | { kind: 'trip'; id: string; date: string; record: Trip };

const ORDER = { maintenance: 0, fuel: 1, trip: 2 } as const;

/** Most recent fuel / maintenance / trip entries merged into one timeline (newest first). */
export function recentActivity(
  data: { fuel: readonly FuelRecord[]; maintenance: readonly MaintenanceRecord[]; trips: readonly Trip[] }, limit = 6,
): ActivityItem[] {
  const items: ActivityItem[] = [
    ...data.fuel.map((record): ActivityItem => ({ kind: 'fuel', id: record.id, date: record.filledOn, record })),
    ...data.maintenance.map((record): ActivityItem => ({ kind: 'maintenance', id: record.id, date: record.performedOn, record })),
    ...data.trips.map((record): ActivityItem => ({ kind: 'trip', id: record.id, date: record.startedOn, record })),
  ];
  return items.sort((a, b) => b.date.localeCompare(a.date) || ORDER[a.kind] - ORDER[b.kind] || a.id.localeCompare(b.id)).slice(0, limit);
}
