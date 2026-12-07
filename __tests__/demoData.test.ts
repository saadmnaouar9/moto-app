import { buildDemoData } from '@/data/demo/seed';
import { daysBetween, addDays, toISODate } from '@/domain/dates';

const TODAY = new Date(2026, 11, 7);
const data = buildDemoData(TODAY);
const now = toISODate(TODAY);

describe('demo data integrity', () => {
  const motoIds = new Set(data.motorcycles.map((m) => m.id));
  it('is deterministic', () => {
    expect(buildDemoData(TODAY)).toEqual(data);
  });
  it('has unique ids across every collection', () => {
    for (const list of [data.motorcycles, data.maintenanceRecords, data.maintenanceSchedules, data.fuelRecords, data.trips, data.expenses, data.documents]) {
      expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
    }
  });
  it('every child row references an existing motorcycle', () => {
    for (const list of [data.maintenanceRecords, data.maintenanceSchedules, data.fuelRecords, data.trips]) {
      for (const r of list) expect(motoIds.has(r.motorcycleId)).toBe(true);
    }
    for (const r of [...data.expenses, ...data.documents]) if (r.motorcycleId) expect(motoIds.has(r.motorcycleId)).toBe(true);
  });
  it('fuel odometer strictly increases with date per motorcycle', () => {
    for (const m of data.motorcycles) {
      const rows = data.fuelRecords.filter((f) => f.motorcycleId === m.id).sort((a, b) => a.filledOn.localeCompare(b.filledOn));
      for (let i = 1; i < rows.length; i++) expect(rows[i].odometer).toBeGreaterThan(rows[i - 1].odometer);
    }
  });
  it('current mileage is >= every recorded reading', () => {
    for (const m of data.motorcycles) {
      const readings = [
        ...data.fuelRecords.filter((f) => f.motorcycleId === m.id).map((f) => f.odometer),
        ...data.maintenanceRecords.filter((r) => r.motorcycleId === m.id).map((r) => r.mileage),
        ...data.trips.filter((t) => t.motorcycleId === m.id).map((t) => t.endOdometer),
      ];
      expect(m.currentMileage).toBeGreaterThanOrEqual(Math.max(...readings));
    }
  });
  it('trip distance matches odometer difference and is non-negative', () => {
    for (const t of data.trips) {
      expect(t.distanceKm).toBe(t.endOdometer - t.startOdometer);
      expect(t.distanceKm).toBeGreaterThanOrEqual(0);
    }
  });
  it('mirrors fuel and paid maintenance into expenses exactly like the DB triggers', () => {
    const mirrored = data.expenses.filter((e) => e.sourceTable);
    expect(mirrored.filter((e) => e.sourceTable === 'fuel_records')).toHaveLength(data.fuelRecords.length);
    expect(mirrored.filter((e) => e.sourceTable === 'maintenance_records')).toHaveLength(data.maintenanceRecords.filter((r) => r.cost > 0).length);
  });
  it('no future-dated records', () => {
    for (const f of data.fuelRecords) expect(f.filledOn <= now).toBe(true);
    for (const r of data.maintenanceRecords) expect(r.performedOn <= now).toBe(true);
    for (const t of data.trips) expect(t.startedOn <= now).toBe(true);
  });
  it('realistic consumption: 3–7 L/100 km sizing for the MT-07 fills, MAD prices 10–15', () => {
    for (const f of data.fuelRecords) {
      expect(f.pricePerLiter).toBeGreaterThan(10);
      expect(f.pricePerLiter).toBeLessThan(15);
    }
    for (const f of data.fuelRecords.filter((f) => f.motorcycleId === 'moto-001')) expect(f.liters).toBeLessThanOrEqual(14);
  });
  it('showcases every maintenance state: an overdue and an upcoming item', () => {
    const m = data.motorcycles[0];
    const overdue = data.maintenanceSchedules.filter((s) => s.nextDueMileage !== null && s.nextDueMileage <= m.currentMileage);
    const upcoming = data.maintenanceSchedules.filter((s) => s.nextDueOn && daysBetween(now, s.nextDueOn) > 0 && daysBetween(now, s.nextDueOn) <= 30);
    expect(overdue.length).toBeGreaterThan(0);
    expect(upcoming.length).toBeGreaterThan(0);
  });
  it('showcases document states: one expiring soon, one expired, one valid', () => {
    const days = data.documents.filter((d) => d.expiresOn).map((d) => daysBetween(now, d.expiresOn!));
    expect(days.some((x) => x < 0)).toBe(true);
    expect(days.some((x) => x >= 0 && x <= 30)).toBe(true);
    expect(days.some((x) => x > 180)).toBe(true);
  });
  it('document paths live in the owner folder with valid sizes', () => {
    for (const d of data.documents) {
      expect(d.filePath.startsWith(`${data.userId}/`)).toBe(true);
      expect(d.sizeBytes).toBeLessThanOrEqual(10 * 1024 * 1024);
    }
  });
});

describe('date helpers', () => {
  it('daysBetween is DST-safe and signed', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
    expect(daysBetween('2026-12-07', '2026-12-01')).toBe(-6);
  });
  it('addDays crosses month and year boundaries', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
