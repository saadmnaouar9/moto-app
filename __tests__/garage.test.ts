import { DemoRepository } from '@/data/demo/demoRepository';
import { RepoError } from '@/data/repository';
import { mapDbError, motorcycleToRow, rowToFuel, rowToMotorcycle } from '@/data/supabase/mappers';
import { emptyMotorcycleForm, formFromMotorcycle, makeMotorcycleSchema, toMotorcycleInput, type MotorcycleFormValues } from '@/features/garage/schema';
import { resolveSelectedId, selectionAfterDelete } from '@/features/garage/selection';
import { deleteMotorcycle, saveMotorcycle } from '@/features/garage/service';
import type { MotorcycleInput } from '@/domain/types';

const TODAY = new Date(2026, 11, 7);
const newRepo = () => new DemoRepository(TODAY, 0);
const input = (o: Partial<MotorcycleInput> = {}): MotorcycleInput => ({
  brand: 'Kawasaki', model: 'Z650', year: 2022, engineCc: 649, registrationNumber: '99001-C-6', currentMileage: 5000,
  purchaseDate: '2022-05-01', tankCapacityL: 15, avgConsumptionL100: 4.8, photoPath: null, notes: null, ...o,
});

describe('garage CRUD (demo repository, same rules as the DB)', () => {
  it('lists the seeded motorcycles', async () => {
    const list = await newRepo().listMotorcycles();
    expect(list.map((m) => m.model)).toEqual(['MT-07', 'PCX 125']);
  });
  it('creates a motorcycle with a new id and returns it in the list', async () => {
    const repo = newRepo();
    const created = await repo.createMotorcycle(input());
    expect(created.id).toMatch(/^moto-new-/);
    expect((await repo.listMotorcycles()).map((m) => m.id)).toContain(created.id);
  });
  it('updates only the fields given', async () => {
    const repo = newRepo();
    const [m] = await repo.listMotorcycles();
    const u = await repo.updateMotorcycle(m.id, { currentMileage: m.currentMileage + 120, notes: 'Chaîne neuve' });
    expect(u).toMatchObject({ brand: 'Yamaha', model: 'MT-07', currentMileage: m.currentMileage + 120, notes: 'Chaîne neuve' });
  });
  it('rejects duplicate registration numbers (case-insensitive), allows keeping your own', async () => {
    const repo = newRepo();
    await expect(repo.createMotorcycle(input({ registrationNumber: '48213-b-6' }))).rejects.toMatchObject({ code: 'duplicate_registration' });
    const [m] = await repo.listMotorcycles();
    await expect(repo.updateMotorcycle(m.id, { registrationNumber: '48213-B-6', notes: 'x' })).resolves.toBeTruthy();
    await expect(repo.updateMotorcycle(m.id, { registrationNumber: '7731-A-26' })).rejects.toMatchObject({ code: 'duplicate_registration' });
  });
  it.each([
    ['negative mileage', { currentMileage: -1 }], ['empty brand', { brand: '  ' }], ['year 1800', { year: 1800 }],
    ['0 cc', { engineCc: 0 }], ['100 L tank', { tankCapacityL: 100 }], ['0 consumption', { avgConsumptionL100: 0 }], ['long notes', { notes: 'x'.repeat(1001) }],
  ])('rejects %s like the CHECK constraints do', async (_n, bad) => {
    await expect(newRepo().createMotorcycle(input(bad as Partial<MotorcycleInput>))).rejects.toMatchObject({ code: 'invalid_data' });
  });
  it('update/delete of an unknown id is not_found', async () => {
    const repo = newRepo();
    await expect(repo.updateMotorcycle('nope', { notes: 'x' })).rejects.toMatchObject({ code: 'not_found' });
    await expect(repo.deleteMotorcycle('nope')).rejects.toMatchObject({ code: 'not_found' });
  });
  it('deleting a motorcycle cascades to all its records and expenses, and leaves the others intact', async () => {
    const repo = newRepo();
    await repo.deleteMotorcycle('moto-001');
    expect((await repo.listMotorcycles()).map((m) => m.id)).toEqual(['moto-002']);
    expect(await repo.listFuel('moto-001')).toEqual([]);
    expect(await repo.listMaintenance('moto-001')).toEqual([]);
    expect(await repo.listSchedules('moto-001')).toEqual([]);
    expect(await repo.listTrips('moto-001')).toEqual([]);
    expect((await repo.listExpenses()).some((e) => e.motorcycleId === 'moto-001')).toBe(false);
    expect((await repo.listFuel('moto-002')).length).toBeGreaterThan(0);
  });
  it('returns copies, so callers cannot mutate the store by accident', async () => {
    const repo = newRepo();
    const [m] = await repo.listMotorcycles();
    m.brand = 'HACKED';
    expect((await repo.listMotorcycles())[0].brand).toBe('Yamaha');
  });
  it('simulated network failure surfaces as a typed error', async () => {
    const repo = newRepo();
    repo.failNext = 1;
    await expect(repo.listMotorcycles()).rejects.toBeInstanceOf(RepoError);
    await expect(repo.listMotorcycles()).resolves.toHaveLength(2);
  });
  it('two repositories are isolated (demo data never leaks between sessions)', async () => {
    const a = newRepo();
    const b = newRepo();
    await a.deleteMotorcycle('moto-001');
    expect(await b.listMotorcycles()).toHaveLength(2);
  });
});

describe('saveMotorcycle: photo handling', () => {
  it('create without a photo', async () => {
    const r = await saveMotorcycle(newRepo(), { input: input() });
    expect(r).toMatchObject({ photoFailed: false, motorcycle: { photoPath: null } });
  });
  it('create with a photo uploads and stores the path', async () => {
    const repo = newRepo();
    const r = await saveMotorcycle(repo, { input: input(), newPhotoUri: 'file:///cache/new.jpg' });
    expect(r.motorcycle.photoPath).toBe('file:///cache/new.jpg');
    expect((await repo.listMotorcycles()).find((m) => m.id === r.motorcycle.id)?.photoPath).toBe('file:///cache/new.jpg');
  });
  it('a failed upload still saves the motorcycle and reports photoFailed', async () => {
    const repo = newRepo();
    jest.spyOn(repo, 'uploadPhoto').mockRejectedValue(new RepoError('network'));
    const r = await saveMotorcycle(repo, { input: input(), newPhotoUri: 'file:///x.jpg' });
    expect(r.photoFailed).toBe(true);
    expect((await repo.listMotorcycles()).some((m) => m.id === r.motorcycle.id)).toBe(true);
    expect(r.motorcycle.photoPath).toBeNull();
  });
  it('replacing a photo removes the old one; removing clears the path and deletes the file', async () => {
    const repo = newRepo();
    const created = (await saveMotorcycle(repo, { input: input(), newPhotoUri: 'file:///old.jpg' })).motorcycle;
    const rm = jest.spyOn(repo, 'removePhoto');
    const replaced = await saveMotorcycle(repo, { existing: created, input: input(), newPhotoUri: 'file:///new.jpg' });
    expect(replaced.motorcycle.photoPath).toBe('file:///new.jpg');
    expect(rm).toHaveBeenCalledWith('file:///old.jpg');
    const cleared = await saveMotorcycle(repo, { existing: replaced.motorcycle, input: input(), removePhoto: true });
    expect(cleared.motorcycle.photoPath).toBeNull();
    expect(rm).toHaveBeenCalledWith('file:///new.jpg');
  });
  it('editing without touching the photo keeps it', async () => {
    const repo = newRepo();
    const created = (await saveMotorcycle(repo, { input: input(), newPhotoUri: 'file:///keep.jpg' })).motorcycle;
    const edited = await saveMotorcycle(repo, { existing: created, input: input({ notes: 'ok' }) });
    expect(edited.motorcycle).toMatchObject({ photoPath: 'file:///keep.jpg', notes: 'ok' });
  });
  it('deleteMotorcycle removes the stored photo best-effort', async () => {
    const repo = newRepo();
    const created = (await saveMotorcycle(repo, { input: input(), newPhotoUri: 'file:///gone.jpg' })).motorcycle;
    const rm = jest.spyOn(repo, 'removePhoto');
    await deleteMotorcycle(repo, created);
    expect(rm).toHaveBeenCalledWith('file:///gone.jpg');
    expect((await repo.listMotorcycles()).some((m) => m.id === created.id)).toBe(false);
  });
});

describe('motorcycle switching / selection', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  it('keeps a valid stored selection', () => expect(resolveSelectedId(list, 'b')).toBe('b'));
  it('falls back to the first bike for null, unknown or foreign ids (e.g. left over from another account)', () => {
    expect(resolveSelectedId(list, null)).toBe('a');
    expect(resolveSelectedId(list, 'someone-elses-bike')).toBe('a');
  });
  it('no bikes -> null', () => expect(resolveSelectedId([], 'a')).toBeNull());
  it('after deleting the selected bike, selects its neighbour', () => {
    expect(selectionAfterDelete(list, 'b', 'b')).toBe('c');
    expect(selectionAfterDelete(list, 'c', 'c')).toBe('b');
    expect(selectionAfterDelete(list, 'a', 'a')).toBe('b');
  });
  it('after deleting a different bike, the selection is unchanged', () => expect(selectionAfterDelete(list, 'a', 'c')).toBe('c'));
  it('deleting the last bike -> null', () => expect(selectionAfterDelete([{ id: 'a' }], 'a', 'a')).toBeNull());
});

describe('motorcycle form validation', () => {
  const schema = makeMotorcycleSchema({ today: '2026-12-07', minMileage: 1000 });
  const valid: MotorcycleFormValues = { ...emptyMotorcycleForm, brand: 'Yamaha', model: 'MT-07', currentMileage: '1 200' };
  const errs = (v: Partial<MotorcycleFormValues>) => {
    const r = schema.safeParse({ ...valid, ...v });
    return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message]));
  };
  it('accepts a minimal valid form (only brand, model, mileage are required)', () => expect(errs({})).toEqual({}));
  it('requires brand, model and mileage', () => {
    expect(errs({ brand: ' ', model: '', currentMileage: '' })).toEqual({ brand: 'garage.validation.required', model: 'garage.validation.required', currentMileage: 'garage.validation.required' });
  });
  it('validates year, cc, tank and consumption ranges', () => {
    expect(errs({ year: '1899' }).year).toBeDefined();
    expect(errs({ year: '2028' }).year).toBeDefined();
    expect(errs({ year: '2027' }).year).toBeUndefined();
    expect(errs({ engineCc: '0' }).engineCc).toBeDefined();
    expect(errs({ engineCc: '3001' }).engineCc).toBeDefined();
    expect(errs({ tankCapacityL: '0' }).tankCapacityL).toBeDefined();
    expect(errs({ tankCapacityL: '14,5' }).tankCapacityL).toBeUndefined();
    expect(errs({ avgConsumptionL100: 'abc' }).avgConsumptionL100).toBeDefined();
  });
  it('purchase date must be a real, non-future date in JJ/MM/AAAA', () => {
    expect(errs({ purchaseDate: '31/02/2026' }).purchaseDate).toBe('garage.validation.date');
    expect(errs({ purchaseDate: '08/12/2026' }).purchaseDate).toBe('garage.validation.dateFuture');
    expect(errs({ purchaseDate: '07/12/2026' }).purchaseDate).toBeUndefined();
  });
  it('mileage cannot go below the highest recorded reading', () => {
    expect(errs({ currentMileage: '999' }).currentMileage).toBe('garage.validation.mileageBelowReading');
    expect(errs({ currentMileage: '1000' }).currentMileage).toBeUndefined();
  });
  it('toMotorcycleInput converts strings to typed values (comma decimals, dates, blanks -> null)', () => {
    const out = toMotorcycleInput({ ...valid, year: '2021', engineCc: '689', registrationNumber: ' 48213-B-6 ', tankCapacityL: '14,5', avgConsumptionL100: '4,6', purchaseDate: '07/12/2026', notes: '  ' }, null);
    expect(out).toEqual({ brand: 'Yamaha', model: 'MT-07', year: 2021, engineCc: 689, registrationNumber: '48213-B-6', currentMileage: 1200, purchaseDate: '2026-12-07', tankCapacityL: 14.5, avgConsumptionL100: 4.6, photoPath: null, notes: null });
  });
  it('round-trips an existing motorcycle through the form', () => {
    const m = { id: 'x', ...input({ tankCapacityL: 14.5, notes: 'Ok' }) };
    const { id: _id, ...expected } = m;
    expect(toMotorcycleInput(formFromMotorcycle(m), m.photoPath)).toEqual(expected);
  });
});

describe('supabase mappers', () => {
  it('maps a DB row (snake_case, numeric strings) to the domain model', () => {
    const m = rowToMotorcycle({ id: 'u1', brand: 'Honda', model: 'PCX', year: 2019, engine_cc: 125, registration_number: null, current_mileage: '34000', purchase_date: '2020-01-02', tank_capacity_l: '8.00', avg_consumption_l100: '2.40', photo_path: null, notes: null });
    expect(m).toEqual({ id: 'u1', brand: 'Honda', model: 'PCX', year: 2019, engineCc: 125, registrationNumber: null, currentMileage: 34000, purchaseDate: '2020-01-02', tankCapacityL: 8, avgConsumptionL100: 2.4, photoPath: null, notes: null });
  });
  it('partial updates only emit the provided columns, never user_id', () => {
    expect(motorcycleToRow({ currentMileage: 5, notes: undefined as unknown as string })).toEqual({ current_mileage: 5, notes: null });
    expect(motorcycleToRow({ brand: 'X' })).toEqual({ brand: 'X' });
    expect(Object.keys(motorcycleToRow(input()))).not.toContain('user_id');
  });
  it('maps fuel rows incl. the generated price_per_liter', () => {
    expect(rowToFuel({ id: 'f', motorcycle_id: 'm', filled_on: '2026-01-01', odometer: 10, liters: '12.50', total_price: '150.00', price_per_liter: '12.000', is_full_tank: true, station: null }))
      .toMatchObject({ liters: 12.5, totalPrice: 150, pricePerLiter: 12, isFullTank: true });
  });
  it.each([
    [{ code: '23505' }, 'duplicate_registration'], [{ code: '23514' }, 'invalid_data'], [{ code: 'PGRST116' }, 'not_found'],
    [{ code: '42501' }, 'unauthorized'], [{ message: 'new row violates row-level security policy' }, 'unauthorized'],
    [{ status: 401 }, 'unauthorized'], [{ message: 'Failed to fetch' }, 'network'], [{ message: '???' }, 'unknown'],
  ])('maps DB error %j -> %s', (e, code) => expect(mapDbError(e).code).toBe(code));
});
