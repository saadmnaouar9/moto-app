import { DemoRepository } from '@/data/demo/demoRepository';
import { maintenanceToRow, rowToMaintenance, scheduleToRow } from '@/data/supabase/mappers';
import { buildDashboard } from '@/domain/dashboard';
import {
  evaluateSchedule, filterRecords, latestRecord, maintenanceStats, rankSchedules, resolveSchedule, scheduleFromRecord,
} from '@/domain/maintenance';
import { SERVICE_TYPES, type MaintenanceInput, type MaintenanceRecord, type MaintenanceSchedule } from '@/domain/types';
import { emptyMaintenanceForm, emptyReminderForm, makeMaintenanceSchema, makeReminderSchema, toMaintenanceInput, toScheduleInput } from '@/features/maintenance/schema';
import { deleteMaintenance, saveMaintenance } from '@/features/maintenance/service';

const TODAY = '2026-12-07';
const TODAY_DATE = new Date(2026, 11, 7);

const sch = (o: Partial<MaintenanceSchedule> = {}): MaintenanceSchedule => ({
  id: 's1', motorcycleId: 'm1', serviceType: 'oil_change', title: 'Vidange', intervalKm: 4000, intervalDays: null,
  lastDoneMileage: null, lastDoneOn: null, nextDueMileage: null, nextDueOn: null, isActive: true, ...o,
});
const rec = (o: Partial<MaintenanceRecord> = {}): MaintenanceRecord => ({
  id: 'r1', motorcycleId: 'm1', scheduleId: null, serviceType: 'oil_change', title: 'Vidange', performedOn: '2026-06-01', mileage: 10000, cost: 300,
  notes: null, provider: null, receiptPath: null, nextDueMileage: null, nextDueOn: null, ...o,
});
const input = (o: Partial<MaintenanceInput> = {}): MaintenanceInput => {
  const { id: _id, ...rest } = rec(o);
  return rest;
};

describe('categories', () => {
  it('exposes the twelve requested categories', () => {
    expect([...SERVICE_TYPES].sort()).toEqual(
      ['air_filter', 'battery', 'brake_fluid', 'brake_pads', 'chain', 'custom', 'general_service', 'oil_change', 'oil_filter', 'repair', 'spark_plug', 'tires'].sort(),
    );
  });
});

describe('reminder resolution from records', () => {
  it('uses the reminder as stored when no record is linked', () => {
    const s = sch({ lastDoneMileage: 1000, nextDueMileage: 5000 });
    expect(resolveSchedule(s, [rec({ scheduleId: 'other' })])).toBe(s);
  });
  it('the latest linked record sets last-done; its own next values win over stored ones', () => {
    const s = sch({ lastDoneMileage: 1000, nextDueMileage: 5000 });
    const r = resolveSchedule(s, [rec({ scheduleId: 's1', mileage: 9000, performedOn: '2026-05-01', nextDueMileage: 12000 })]);
    expect(r).toMatchObject({ lastDoneMileage: 9000, lastDoneOn: '2026-05-01', nextDueMileage: 12000 });
  });
  it('without next values on the record, the interval applies from that record', () => {
    const r = resolveSchedule(sch({ nextDueMileage: 5000 }), [rec({ scheduleId: 's1', mileage: 9000 })]);
    expect(evaluateSchedule(r, 10000, TODAY).dueMileage).toBe(13000);
  });
  it('latest = newest date, then highest mileage', () => {
    const a = rec({ id: 'a', performedOn: '2026-05-01', mileage: 100 });
    const b = rec({ id: 'b', performedOn: '2026-06-01', mileage: 50 });
    const c = rec({ id: 'c', performedOn: '2026-06-01', mileage: 70 });
    expect(latestRecord([a, b, c])?.id).toBe('c');
    expect(latestRecord([])).toBeNull();
  });
  it('editing the latest record moves the due point; deleting it falls back to the previous one', () => {
    const older = rec({ id: 'o', scheduleId: 's1', performedOn: '2026-01-01', mileage: 6000 });
    const newer = rec({ id: 'n', scheduleId: 's1', performedOn: '2026-06-01', mileage: 10000 });
    const s = sch();
    expect(evaluateSchedule(resolveSchedule(s, [older, newer]), 10000, TODAY).dueMileage).toBe(14000);
    expect(evaluateSchedule(resolveSchedule(s, [older, { ...newer, mileage: 11000 }]), 10000, TODAY).dueMileage).toBe(15000);
    expect(evaluateSchedule(resolveSchedule(s, [older]), 10000, TODAY).dueMileage).toBe(10000);
  });
});

describe('status boundaries (mileage)', () => {
  const at = (cur: number) => evaluateSchedule(sch({ nextDueMileage: 10000 }), cur, TODAY).status;
  it('overdue at 0 km remaining and beyond', () => { expect(at(10000)).toBe('overdue'); expect(at(10001)).toBe('overdue'); });
  it('due soon from 1 to 300 km remaining', () => { expect(at(9999)).toBe('dueSoon'); expect(at(9700)).toBe('dueSoon'); });
  it('upcoming at 301 km remaining', () => expect(at(9699)).toBe('upcoming'));
});

describe('status boundaries (date)', () => {
  const at = (dueOn: string) => evaluateSchedule(sch({ intervalKm: null, intervalDays: 30, nextDueOn: dueOn }), 0, TODAY).status;
  it('yesterday is overdue; today is due soon (not overdue)', () => { expect(at('2026-12-06')).toBe('overdue'); expect(at('2026-12-07')).toBe('dueSoon'); });
  it('7 days is due soon; 8 days is upcoming', () => { expect(at('2026-12-14')).toBe('dueSoon'); expect(at('2026-12-15')).toBe('upcoming'); });
  it('handles month and year boundaries', () => {
    expect(evaluateSchedule(sch({ intervalKm: null, intervalDays: 30, nextDueOn: '2027-01-01' }), 0, '2026-12-31').remainingDays).toBe(1);
    expect(evaluateSchedule(sch({ intervalKm: null, intervalDays: 30, nextDueOn: '2028-03-01' }), 0, '2028-02-28').remainingDays).toBe(2); // leap year
  });
  it('either limit can trigger: km fine but date passed -> overdue', () => {
    expect(evaluateSchedule(sch({ intervalDays: 30, nextDueMileage: 50000, nextDueOn: '2026-12-01' }), 10000, TODAY).status).toBe('overdue');
  });
  it('an inactive reminder is never ranked', () => {
    expect(rankSchedules([sch({ isActive: false, nextDueMileage: 1 })], 100, TODAY)).toEqual([]);
  });
});

describe('scheduleFromRecord (reminder implied by a record)', () => {
  it('derives intervals from the user\'s own next values', () => {
    const s = scheduleFromRecord(input({ mileage: 10000, nextDueMileage: 14000, performedOn: '2026-06-01', nextDueOn: '2026-12-01' }));
    expect(s).toMatchObject({ intervalKm: 4000, intervalDays: 183, lastDoneMileage: 10000, lastDoneOn: '2026-06-01', isActive: true });
  });
  it('km-only and date-only are supported', () => {
    expect(scheduleFromRecord(input({ nextDueMileage: 12000 }))).toMatchObject({ intervalKm: 2000, intervalDays: null });
    expect(scheduleFromRecord(input({ nextDueOn: '2026-07-01' }))).toMatchObject({ intervalKm: null, intervalDays: 30 });
  });
  it('returns null with no next values, or when they do not come after the service', () => {
    expect(scheduleFromRecord(input())).toBeNull();
    expect(scheduleFromRecord(input({ nextDueMileage: 10000 }))).toBeNull();
    expect(scheduleFromRecord(input({ nextDueOn: '2026-06-01' }))).toBeNull();
  });
});

describe('search & filter', () => {
  const list = [
    rec({ id: 'a', title: 'Vidange moteur', provider: 'Garage Atlas', performedOn: '2026-03-01', serviceType: 'oil_change', notes: 'Huile Motul' }),
    rec({ id: 'b', title: 'Réparation levier', provider: 'Atelier Élite', performedOn: '2026-05-01', serviceType: 'repair' }),
    rec({ id: 'c', title: 'Pneus', performedOn: '2026-05-01', mileage: 12000, serviceType: 'tires' }),
  ];
  it('sorts newest first, ties by mileage', () => expect(filterRecords(list, {}).map((r) => r.id)).toEqual(['c', 'b', 'a']));
  it('is accent- and case-insensitive over title, notes and provider', () => {
    expect(filterRecords(list, { query: 'reparation' }).map((r) => r.id)).toEqual(['b']);
    expect(filterRecords(list, { query: 'ELITE' }).map((r) => r.id)).toEqual(['b']);
    expect(filterRecords(list, { query: 'motul' }).map((r) => r.id)).toEqual(['a']);
  });
  it('multi-word queries must all match', () => {
    expect(filterRecords(list, { query: 'garage atlas' }).map((r) => r.id)).toEqual(['a']);
    expect(filterRecords(list, { query: 'garage pneus' })).toEqual([]);
  });
  it('searches the category label when provided', () => {
    expect(filterRecords(list, { query: 'tyre' }, (t) => (t === 'tires' ? 'Tyre' : t)).map((r) => r.id)).toEqual(['c']);
  });
  it('filters by category (multi-select) and inclusive date bounds', () => {
    expect(filterRecords(list, { types: ['repair', 'tires'] }).map((r) => r.id)).toEqual(['c', 'b']);
    expect(filterRecords(list, { from: '2026-03-01', to: '2026-03-01' }).map((r) => r.id)).toEqual(['a']);
    expect(filterRecords(list, { from: '2026-05-02' })).toEqual([]);
  });
});

describe('maintenanceStats', () => {
  const list = [
    rec({ id: '1', cost: 420, mileage: 20000, performedOn: '2026-06-20', serviceType: 'oil_change' }),
    rec({ id: '2', cost: 2100, mileage: 15000, performedOn: '2025-12-30', serviceType: 'tires' }),
    rec({ id: '3', cost: 0, mileage: 21000, performedOn: '2026-11-02', serviceType: 'chain' }),
    rec({ id: '4', cost: 80.5, mileage: 22000, performedOn: '2026-11-03', serviceType: 'oil_change' }),
  ];
  const s = maintenanceStats(list, TODAY);
  it('totals, year total and average are exact', () => {
    expect(s.count).toBe(4);
    expect(s.totalSpent).toBe(2600.5);
    expect(s.yearSpent).toBe(500.5);
    expect(s.averageCost).toBe(650.13);
  });
  it('groups by category, biggest first, omitting zero-cost ones', () => {
    expect(s.byType).toEqual([{ type: 'tires', total: 2100, count: 1 }, { type: 'oil_change', total: 500.5, count: 2 }]);
  });
  it('last service and cost per km over the recorded span', () => {
    expect(s.lastServiceOn).toBe('2026-11-03');
    expect(s.costPerKm).toBe(0.37); // 2600.5 / (22000-15000)
  });
  it('is empty-safe', () => {
    expect(maintenanceStats([], TODAY)).toMatchObject({ count: 0, totalSpent: 0, averageCost: null, costPerKm: null, lastServiceOn: null, byType: [] });
    expect(maintenanceStats([rec()], TODAY).costPerKm).toBeNull();
  });
});

describe('maintenance CRUD (demo repository, same invariants as the DB)', () => {
  const repo = () => new DemoRepository(TODAY_DATE, 0);
  const firstMoto = async (r: DemoRepository) => (await r.listMotorcycles())[0];
  const expensesFor = async (r: DemoRepository, id: string) => (await r.listExpenses()).filter((e) => e.sourceTable === 'maintenance_records' && e.sourceId === id);

  it('creates, lists (selected motorcycle only), reads back and mirrors one expense', async () => {
    const r = repo();
    const m = await firstMoto(r);
    const created = await r.createMaintenance(input({ motorcycleId: m.id, title: '  Bougies  ', serviceType: 'spark_plug', cost: 120 }));
    expect(created.id).toMatch(/^mnt-new-/);
    expect(created.title).toBe('Bougies');
    expect((await r.listMaintenance(m.id)).map((x) => x.id)).toContain(created.id);
    const [other] = (await r.listMotorcycles()).slice(1);
    expect((await r.listMaintenance(other.id)).map((x) => x.id)).not.toContain(created.id);
    expect(await expensesFor(r, created.id)).toEqual([expect.objectContaining({ category: 'maintenance', amount: 120, motorcycleId: m.id })]);
  });
  it('repairs are mirrored as repair expenses', async () => {
    const r = repo();
    const m = await firstMoto(r);
    const c = await r.createMaintenance(input({ motorcycleId: m.id, serviceType: 'repair', cost: 650 }));
    expect((await expensesFor(r, c.id))[0].category).toBe('repair');
    await r.updateMaintenance(c.id, { serviceType: 'general_service' });
    expect((await expensesFor(r, c.id))[0].category).toBe('maintenance');
  });
  it('expense sync: edit updates in place, zero removes, restoring re-adds once, delete removes', async () => {
    const r = repo();
    const m = await firstMoto(r);
    const before = (await r.listExpenses()).length;
    const c = await r.createMaintenance(input({ motorcycleId: m.id, cost: 300, performedOn: '2026-12-01' }));
    await r.updateMaintenance(c.id, { cost: 350, performedOn: '2026-12-02', title: 'Renamed' });
    expect(await expensesFor(r, c.id)).toEqual([expect.objectContaining({ amount: 350, spentOn: '2026-12-02', description: 'Renamed' })]);
    await r.updateMaintenance(c.id, { cost: 0 });
    expect(await expensesFor(r, c.id)).toHaveLength(0);
    await r.updateMaintenance(c.id, { cost: 40 });
    await r.updateMaintenance(c.id, { cost: 45 });
    expect(await expensesFor(r, c.id)).toHaveLength(1);
    await r.deleteMaintenance(c.id);
    expect(await expensesFor(r, c.id)).toHaveLength(0);
    expect((await r.listExpenses()).length).toBe(before);
    await expect(r.deleteMaintenance(c.id)).rejects.toMatchObject({ code: 'not_found' });
  });
  it('the odometer only moves forward', async () => {
    const r = repo();
    const m = await firstMoto(r);
    const c = await r.createMaintenance(input({ motorcycleId: m.id, mileage: m.currentMileage + 500, nextDueMileage: null }));
    expect((await firstMoto(r)).currentMileage).toBe(m.currentMileage + 500);
    await r.updateMaintenance(c.id, { mileage: 100 });
    expect((await firstMoto(r)).currentMileage).toBe(m.currentMileage + 500);
  });
  it('rejects invalid boundaries exactly like the CHECK constraints', async () => {
    const r = repo();
    const m = await firstMoto(r);
    const bad = (o: Partial<MaintenanceInput>) => expect(r.createMaintenance(input({ motorcycleId: m.id, ...o }))).rejects.toMatchObject({ code: 'invalid_data' });
    await bad({ mileage: -1 });
    await bad({ cost: -0.01 });
    await bad({ title: '   ' });
    await bad({ title: 'x'.repeat(101) });
    await bad({ notes: 'x'.repeat(2001) });
    await bad({ mileage: 10000, nextDueMileage: 10000 });
    await bad({ performedOn: '2026-06-01', nextDueOn: '2026-06-01' });
    await expect(r.createMaintenance(input({ motorcycleId: m.id, mileage: 10000, nextDueMileage: 10001, cost: 0 }))).resolves.toBeTruthy();
    await expect(r.createMaintenance(input({ motorcycleId: m.id, performedOn: '2026-06-01', nextDueOn: '2026-06-02', cost: 0 }))).resolves.toBeTruthy();
  });
  it('an edit is checked against the stored row (next must still follow the new service mileage)', async () => {
    const r = repo();
    const m = await firstMoto(r);
    const c = await r.createMaintenance(input({ motorcycleId: m.id, mileage: 1000, nextDueMileage: 2000, cost: 0 }));
    await expect(r.updateMaintenance(c.id, { mileage: 2000 })).rejects.toMatchObject({ code: 'invalid_data' });
  });
  it('ownership: unknown motorcycle, other motorcycle\'s reminder and re-parenting are all rejected', async () => {
    const r = repo();
    const [a, b] = await r.listMotorcycles();
    await expect(r.createMaintenance(input({ motorcycleId: 'nope' }))).rejects.toMatchObject({ code: 'invalid_data' });
    const schedA = (await r.listSchedules(a.id))[0];
    await expect(r.createMaintenance(input({ motorcycleId: b.id, scheduleId: schedA.id }))).rejects.toMatchObject({ code: 'invalid_data' });
    const mine = await r.createMaintenance(input({ motorcycleId: a.id, scheduleId: schedA.id, cost: 0 }));
    expect(mine.scheduleId).toBe(schedA.id);
    await expect(r.updateMaintenance(mine.id, { motorcycleId: b.id })).rejects.toMatchObject({ code: 'invalid_data' });
    await expect(r.updateMaintenance('missing', { cost: 1 })).rejects.toMatchObject({ code: 'not_found' });
  });
  it('deleting a motorcycle removes its maintenance and the mirrored expenses', async () => {
    const r = repo();
    const m = await firstMoto(r);
    const c = await r.createMaintenance(input({ motorcycleId: m.id, cost: 99 }));
    await r.deleteMotorcycle(m.id);
    expect(await expensesFor(r, c.id)).toHaveLength(0);
    await expect(r.listMaintenance(m.id)).resolves.toEqual([]);
  });
  it('reminders: need an interval, belong to a motorcycle, and deleting one keeps (and unlinks) its records', async () => {
    const r = repo();
    const m = await firstMoto(r);
    const base = { motorcycleId: m.id, serviceType: 'chain' as const, title: 'Chaîne', intervalKm: null, intervalDays: null, lastDoneMileage: null, lastDoneOn: null, nextDueMileage: null, nextDueOn: null, isActive: true };
    await expect(r.createSchedule(base)).rejects.toMatchObject({ code: 'invalid_data' });
    await expect(r.createSchedule({ ...base, intervalKm: 0 })).rejects.toMatchObject({ code: 'invalid_data' });
    await expect(r.createSchedule({ ...base, intervalKm: 1000, motorcycleId: 'nope' })).rejects.toMatchObject({ code: 'invalid_data' });
    const s = await r.createSchedule({ ...base, intervalKm: 1000 });
    await expect(r.updateSchedule(s.id, { intervalKm: null })).rejects.toMatchObject({ code: 'invalid_data' });
    const linked = await r.createMaintenance(input({ motorcycleId: m.id, scheduleId: s.id, cost: 0 }));
    await r.deleteSchedule(s.id);
    expect((await r.listMaintenance(m.id)).find((x) => x.id === linked.id)?.scheduleId).toBeNull();
  });
  it('failures surface as RepoError network and leave data untouched', async () => {
    const r = repo();
    const m = await firstMoto(r);
    const n = (await r.listMaintenance(m.id)).length;
    r.failNext = 1;
    await expect(r.createMaintenance(input({ motorcycleId: m.id }))).rejects.toMatchObject({ code: 'network' });
    expect((await r.listMaintenance(m.id)).length).toBe(n);
  });
});

describe('saveMaintenance / deleteMaintenance (service layer)', () => {
  const repo = () => new DemoRepository(TODAY_DATE, 0);
  const moto = async (r: DemoRepository) => (await r.listMotorcycles())[0];

  it('next values + no reminder -> creates a reminder from the user\'s values and links it, once', async () => {
    const r = repo();
    const m = await moto(r);
    const before = (await r.listSchedules(m.id)).length;
    const res = await saveMaintenance(r, { input: input({ motorcycleId: m.id, serviceType: 'spark_plug', title: 'Bougies', mileage: 20000, nextDueMileage: 30000 }) });
    expect(res.createdSchedule).toMatchObject({ serviceType: 'spark_plug', intervalKm: 10000, lastDoneMileage: 20000 });
    expect(res.record.scheduleId).toBe(res.createdSchedule?.id);
    expect((await r.listSchedules(m.id)).length).toBe(before + 1);
    // editing the same record must NOT create another reminder
    const again = await saveMaintenance(r, { existing: res.record, input: { ...input({ motorcycleId: m.id, serviceType: 'spark_plug', title: 'Bougies', mileage: 20000, nextDueMileage: 31000 }), scheduleId: res.record.scheduleId } });
    expect(again.createdSchedule).toBeNull();
    expect((await r.listSchedules(m.id)).length).toBe(before + 1);
  });
  it('no next values -> no reminder; a chosen reminder is linked, not duplicated', async () => {
    const r = repo();
    const m = await moto(r);
    const before = (await r.listSchedules(m.id)).length;
    const plain = await saveMaintenance(r, { input: input({ motorcycleId: m.id }) });
    expect(plain.createdSchedule).toBeNull();
    const s = (await r.listSchedules(m.id))[0];
    const linked = await saveMaintenance(r, { input: input({ motorcycleId: m.id, scheduleId: s.id, nextDueMileage: 99999 }) });
    expect(linked.createdSchedule).toBeNull();
    expect((await r.listSchedules(m.id)).length).toBe(before);
  });
  it('a failed record save removes the reminder it just created (no orphans)', async () => {
    const r = repo();
    const m = await moto(r);
    const before = (await r.listSchedules(m.id)).length;
    const spy = jest.spyOn(r, 'createMaintenance').mockRejectedValueOnce(new Error('boom'));
    await expect(saveMaintenance(r, { input: input({ motorcycleId: m.id, nextDueMileage: 20000 }) })).rejects.toThrow('boom');
    await new Promise((res) => setTimeout(res, 5));
    expect((await r.listSchedules(m.id)).length).toBe(before);
    spy.mockRestore();
  });
  it('receipt: record is kept when the upload fails; a replaced receipt is removed best-effort', async () => {
    const r = repo();
    const m = await moto(r);
    const up = jest.spyOn(r, 'uploadReceipt').mockRejectedValueOnce(new Error('offline'));
    const failed = await saveMaintenance(r, { input: input({ motorcycleId: m.id, cost: 10 }), newReceiptUri: 'file:///a.jpg' });
    expect(failed.receiptFailed).toBe(true);
    expect((await r.listMaintenance(m.id)).some((x) => x.id === failed.record.id)).toBe(true);
    up.mockRestore();

    const ok = await saveMaintenance(r, { input: input({ motorcycleId: m.id }), newReceiptUri: 'file:///old.jpg' });
    expect(ok.record.receiptPath).toBe('file:///old.jpg');
    const rm = jest.spyOn(r, 'removeReceipt');
    const swapped = await saveMaintenance(r, { existing: ok.record, input: input({ motorcycleId: m.id }), newReceiptUri: 'file:///new.jpg' });
    expect(swapped.record.receiptPath).toBe('file:///new.jpg');
    expect(rm).toHaveBeenCalledWith('file:///old.jpg');
    rm.mockClear();
    const removed = await saveMaintenance(r, { existing: swapped.record, input: input({ motorcycleId: m.id }), removeReceipt: true });
    expect(removed.record.receiptPath).toBeNull();
    expect(rm).toHaveBeenCalledWith('file:///new.jpg');
  });
  it('delete removes the record, its expense and its receipt, keeps the reminder', async () => {
    const r = repo();
    const m = await moto(r);
    const s = (await r.listSchedules(m.id))[0];
    const saved = await saveMaintenance(r, { input: input({ motorcycleId: m.id, scheduleId: s.id, cost: 60 }), newReceiptUri: 'file:///r.jpg' });
    const rm = jest.spyOn(r, 'removeReceipt');
    await deleteMaintenance(r, saved.record);
    expect(rm).toHaveBeenCalledWith('file:///r.jpg');
    expect((await r.listExpenses()).some((e) => e.sourceId === saved.record.id)).toBe(false);
    expect((await r.listSchedules(m.id)).some((x) => x.id === s.id)).toBe(true);
  });
});

describe('dashboard integration', () => {
  const load = async (r: DemoRepository) => {
    const m = (await r.listMotorcycles())[0];
    const [schedules, maintenance, fuel, trips, expenses] = await Promise.all([r.listSchedules(m.id), r.listMaintenance(m.id), r.listFuel(m.id), r.listTrips(m.id), r.listExpenses()]);
    return { motorcycle: m, schedules, maintenance, fuel, trips, expenses };
  };
  it('logging the overdue service clears the overdue state; deleting it brings it back', async () => {
    const r = new DemoRepository(TODAY_DATE, 0);
    let d = buildDashboard(await load(r), TODAY_DATE);
    expect(d.nextMaintenance?.status).toBe('overdue');
    expect(d.nextMaintenance?.schedule.title).toBe('Vidange moteur');
    const overdue = d.nextMaintenance!.schedule;

    const m = (await r.listMotorcycles())[0];
    const done = await saveMaintenance(r, { input: input({ motorcycleId: m.id, scheduleId: overdue.id, serviceType: 'oil_change', title: 'Vidange', mileage: m.currentMileage, performedOn: '2026-12-07', cost: 400 }) });
    d = buildDashboard(await load(r), TODAY_DATE);
    expect(d.overdueCount).toBe(0);
    expect(d.nextMaintenance?.schedule.id).not.toBe(overdue.id);
    const oil = rankSchedules((await load(r)).schedules.map((s) => resolveSchedule(s, [done.record])), m.currentMileage, TODAY).find((x) => x.schedule.id === overdue.id)!;
    expect(oil.remainingKm).toBe(4000); // interval re-applied from the new record

    await deleteMaintenance(r, done.record);
    d = buildDashboard(await load(r), TODAY_DATE);
    expect(d.nextMaintenance?.status).toBe('overdue');
  });
  it('month expenses include the mirrored maintenance cost, once', async () => {
    const r = new DemoRepository(TODAY_DATE, 0);
    const m = (await r.listMotorcycles())[0];
    const base = buildDashboard(await load(r), TODAY_DATE).month.total;
    const done = await saveMaintenance(r, { input: input({ motorcycleId: m.id, performedOn: '2026-12-05', cost: 250 }) });
    expect(buildDashboard(await load(r), TODAY_DATE).month.total).toBe(base + 250);
    await r.updateMaintenance(done.record.id, { cost: 300 });
    expect(buildDashboard(await load(r), TODAY_DATE).month.total).toBe(base + 300);
    await deleteMaintenance(r, done.record);
    expect(buildDashboard(await load(r), TODAY_DATE).month.total).toBe(base);
  });
});

describe('forms (validation + conversion)', () => {
  const schema = makeMaintenanceSchema({ today: TODAY });
  const valid = { ...emptyMaintenanceForm(TODAY, 10000), title: 'Vidange' };
  const errors = (v: object) => {
    const r = schema.safeParse(v);
    return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message]));
  };
  it('a minimal record is valid', () => expect(errors(valid)).toEqual({}));
  it('requires title, date and mileage', () => {
    expect(errors({ ...valid, title: ' ', performedOn: '', mileage: '' })).toMatchObject({
      title: 'maintenance.form.validation.required', performedOn: 'maintenance.form.validation.required', mileage: 'maintenance.form.validation.required',
    });
  });
  it('date boundaries: today ok, tomorrow rejected, impossible date rejected', () => {
    expect(errors({ ...valid, performedOn: '07/12/2026' })).toEqual({});
    expect(errors({ ...valid, performedOn: '08/12/2026' }).performedOn).toBe('maintenance.form.validation.dateFuture');
    expect(errors({ ...valid, performedOn: '31/02/2026' }).performedOn).toBe('maintenance.form.validation.date');
  });
  it('cost accepts decimals with comma or dot, rejects text and negatives', () => {
    expect(errors({ ...valid, cost: '1 250,50' })).toEqual({});
    expect(errors({ ...valid, cost: 'abc' }).cost).toBe('maintenance.form.validation.cost');
    expect(errors({ ...valid, cost: '-5' }).cost).toBe('maintenance.form.validation.cost');
  });
  it('next mileage / date must come strictly after the service', () => {
    expect(errors({ ...valid, nextDueMileage: '10000' }).nextDueMileage).toBe('maintenance.form.validation.nextMileage');
    expect(errors({ ...valid, nextDueMileage: '10001' })).toEqual({});
    expect(errors({ ...valid, performedOn: '01/06/2026', nextDueOn: '01/06/2026' }).nextDueOn).toBe('maintenance.form.validation.nextDate');
    expect(errors({ ...valid, performedOn: '01/06/2026', nextDueOn: '02/06/2026' })).toEqual({});
  });
  it('converts strings to a typed input (empty optionals become null, cost defaults to 0)', () => {
    const i = toMaintenanceInput({ ...valid, cost: '1 250,5', provider: ' Atlas ', nextDueMileage: '14000', nextDueOn: '', scheduleId: '' }, 'm1', null);
    expect(i).toMatchObject({ motorcycleId: 'm1', title: 'Vidange', mileage: 10000, cost: 1250.5, provider: 'Atlas', notes: null, nextDueMileage: 14000, nextDueOn: null, scheduleId: null, performedOn: '2026-12-07' });
    expect(toMaintenanceInput(valid, 'm1', null).cost).toBe(0);
  });
  it('reminder form needs at least one positive whole-number interval', () => {
    const rs = makeReminderSchema();
    const run = (v: object) => { const r = rs.safeParse(v); return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])); };
    const base = { ...emptyReminderForm, title: 'Chaîne' };
    expect(run(base).intervalKm).toBe('maintenance.reminders.validation.intervalRequired');
    expect(run({ ...base, intervalKm: '0' }).intervalKm).toBe('maintenance.reminders.validation.intervalInvalid');
    expect(run({ ...base, intervalKm: '1,5' }).intervalKm).toBe('maintenance.reminders.validation.intervalInvalid');
    expect(run({ ...base, intervalDays: '30' })).toEqual({});
    expect(toScheduleInput({ ...base, intervalKm: '1000' }, 'm1')).toMatchObject({ intervalKm: 1000, intervalDays: null, isActive: true, nextDueMileage: null });
  });
});

describe('supabase mappers', () => {
  it('maps a DB row to a record, including the new columns and numeric strings', () => {
    expect(rowToMaintenance({
      id: 'x', motorcycle_id: 'm', schedule_id: null, service_type: 'brake_fluid', title: 'T', performed_on: '2026-01-02', mileage: 5, cost: '180.00',
      notes: null, receipt_path: 'u/r.jpg', provider: 'Atlas', next_due_mileage: 9, next_due_on: '2027-01-02',
    })).toMatchObject({ cost: 180, provider: 'Atlas', nextDueMileage: 9, nextDueOn: '2027-01-02', receiptPath: 'u/r.jpg', serviceType: 'brake_fluid' });
  });
  it('only writes the columns that are present in a patch (never user_id)', () => {
    expect(maintenanceToRow({ cost: 5, receiptPath: null })).toEqual({ cost: 5, receipt_path: null });
    expect(maintenanceToRow(input())).not.toHaveProperty('user_id');
    expect(scheduleToRow({ isActive: false, intervalDays: 30 })).toEqual({ is_active: false, interval_days: 30 });
  });
});
