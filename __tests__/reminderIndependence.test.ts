import { DemoRepository } from '@/data/demo/demoRepository';
import { evaluateSchedule, resolveSchedule } from '@/domain/maintenance';
import type { MaintenanceInput } from '@/domain/types';
import { deleteMaintenance, saveMaintenance } from '@/features/maintenance/service';

const NOW = new Date(2026, 11, 7, 12);
const TODAY = '2026-12-07';
let repo: DemoRepository;
beforeEach(() => { repo = new DemoRepository(NOW, 0); });

const linkedTo = async (scheduleId: string) => (await repo.listMaintenance('moto-001')).filter((r) => r.scheduleId === scheduleId);
const schedule = async (id: string) => (await repo.listSchedules('moto-001')).find((s) => s.id === id);

describe('deleting the only record linked to a reminder keeps an independent reminder', () => {
  it('the reminder survives with exactly the due values it had, and is still active and editable', async () => {
    const [rec] = await linkedTo('sch-006'); // brake fluid: next due by date only
    expect(rec.nextDueOn).toBeTruthy();
    const before = resolveSchedule((await schedule('sch-006'))!, await repo.listMaintenance('moto-001'));
    const dueBefore = evaluateSchedule(before, 30_000, TODAY);

    await deleteMaintenance(repo, rec);

    expect(await linkedTo('sch-006')).toHaveLength(0);
    const after = (await schedule('sch-006'))!;
    expect(after).toBeDefined();
    expect(after.isActive).toBe(true);
    expect(after).toMatchObject({ nextDueOn: rec.nextDueOn, nextDueMileage: rec.nextDueMileage, lastDoneOn: rec.performedOn, lastDoneMileage: rec.mileage });
    // what the user sees (status / due date) is unchanged by the deletion
    const dueAfter = evaluateSchedule(resolveSchedule(after, await repo.listMaintenance('moto-001')), 30_000, TODAY);
    expect(dueAfter).toMatchObject({ status: dueBefore.status, dueOn: dueBefore.dueOn, dueMileage: dueBefore.dueMileage });
    // and it can still be edited like any user-created reminder
    await expect(repo.updateSchedule('sch-006', { title: 'Liquide de frein (renommé)' })).resolves.toMatchObject({ title: 'Liquide de frein (renommé)' });
  });

  it('with several linked records, deleting one does not rewrite the reminder; it resolves from the remaining one', async () => {
    const [first] = await linkedTo('sch-001');
    const extra: MaintenanceInput = { ...first, id: undefined, title: 'Vidange récente', performedOn: '2026-12-01', mileage: first.mileage + 3_000, scheduleId: 'sch-001', nextDueMileage: null, nextDueOn: null } as unknown as MaintenanceInput;
    delete (extra as unknown as { id?: string }).id;
    const newer = await repo.createMaintenance(extra);
    const stored = { ...(await schedule('sch-001'))! };

    await deleteMaintenance(repo, newer);

    expect(await schedule('sch-001')).toEqual(stored); // untouched
    const resolved = resolveSchedule((await schedule('sch-001'))!, await repo.listMaintenance('moto-001'));
    expect(resolved.lastDoneMileage).toBe(first.mileage);
  });

  it('a reminder with no linked record at all is never touched', async () => {
    const created = await repo.createSchedule({ motorcycleId: 'moto-001', serviceType: 'custom', title: 'Contrôle perso', intervalKm: 5000, intervalDays: null, lastDoneMileage: null, lastDoneOn: null, nextDueMileage: 40_000, nextDueOn: null, isActive: true });
    const [other] = await linkedTo('sch-006');
    await deleteMaintenance(repo, other);
    expect(await schedule(created.id)).toEqual(created);
  });

  it('a record without a reminder deletes normally', async () => {
    const free = (await repo.listMaintenance('moto-001')).find((r) => !r.scheduleId)!;
    const schedules = await repo.listSchedules('moto-001');
    await deleteMaintenance(repo, free);
    expect(await repo.listSchedules('moto-001')).toEqual(schedules);
    expect((await repo.listMaintenance('moto-001')).some((r) => r.id === free.id)).toBe(false);
  });

  it('a failed deletion changes nothing visible (the frozen values equal what the record already resolved to)', async () => {
    const [rec] = await linkedTo('sch-006');
    const resolvedBefore = resolveSchedule((await schedule('sch-006'))!, await repo.listMaintenance('moto-001'));
    // listMaintenance + updateSchedule succeed, the delete itself fails
    const real = repo.deleteMaintenance.bind(repo);
    repo.deleteMaintenance = async () => { throw new Error('boom'); };
    await expect(deleteMaintenance(repo, rec)).rejects.toThrow('boom');
    repo.deleteMaintenance = real;
    const resolvedAfter = resolveSchedule((await schedule('sch-006'))!, await repo.listMaintenance('moto-001'));
    expect(resolvedAfter).toEqual(resolvedBefore);
    expect(await linkedTo('sch-006')).toHaveLength(1);
  });

  it('re-pointing the only linked record to another reminder (or none) also keeps the old reminder independent', async () => {
    const [rec] = await linkedTo('sch-006');
    await saveMaintenance(repo, { existing: rec, input: { ...rec, scheduleId: null } });
    const after = (await schedule('sch-006'))!;
    expect(after).toMatchObject({ nextDueOn: rec.nextDueOn, lastDoneOn: rec.performedOn, isActive: true });
    expect(await linkedTo('sch-006')).toHaveLength(0);
  });
});
