import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test, before } from 'node:test';

const dir = new URL('../', import.meta.url);
const db = new PGlite();
const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
let motoA, motoA2, motoB;

async function as(uid, fn) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`); }
}
const q = (sql, p) => db.query(sql, p).then((r) => r.rows);
const fill = (uid, moto, o = {}) => {
  const r = { filled_on: '2026-06-01', filled_time: null, odometer: 1000, liters: 10, total_price: 120, full: true, station: null, notes: null, receipt_path: null, ...o };
  return as(uid, () => q(
    `insert into fuel_records (user_id, motorcycle_id, filled_on, filled_time, odometer, liters, total_price, is_full_tank, station, notes, receipt_path)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id, price_per_liter::float8 as ppl`,
    [uid, moto, r.filled_on, r.filled_time, r.odometer, r.liters, r.total_price, r.full, r.station, r.notes, r.receipt_path]));
};
const exp = (id) => q(`select category, amount::float8 as amount, spent_on::text as spent_on, motorcycle_id, description from expenses where source_table='fuel_records' and source_id=$1`, [id]);

before(async () => {
  await db.exec(readFileSync(new URL('tests/bootstrap.sql', dir), 'utf8'));
  for (const f of readdirSync(new URL('migrations/', dir)).sort()) await db.exec(readFileSync(new URL(`migrations/${f}`, dir), 'utf8'));
  await db.query(`insert into auth.users (id, email) values ($1,'a@x.test'), ($2,'b@x.test')`, [A, B]);
  [{ id: motoA }] = await as(A, () => q(`insert into motorcycles (user_id, brand, model, current_mileage) values ($1,'Yamaha','MT-07',500) returning id`, [A]));
  [{ id: motoA2 }] = await as(A, () => q(`insert into motorcycles (user_id, brand, model, current_mileage) values ($1,'Honda','PCX',500) returning id`, [A]));
  [{ id: motoB }] = await as(B, () => q(`insert into motorcycles (user_id, brand, model, current_mileage) values ($1,'Kawasaki','Z650',500) returning id`, [B]));
});

test('new fields round-trip: time, notes, receipt in own folder; price per litre is computed (3 decimals)', async () => {
  const [r] = await fill(A, motoA, { odometer: 1000, liters: 7.33, total_price: 90, filled_time: '08:45', notes: 'Plein avant la route', receipt_path: `${A}/f-1.jpg` });
  assert.equal(r.ppl, 12.278);
  const [row] = await q(`select filled_time::text as t, notes, receipt_path from fuel_records where id=$1`, [r.id]);
  assert.deepEqual({ ...row }, { t: '08:45:00', notes: 'Plein avant la route', receipt_path: `${A}/f-1.jpg` });
});

test('validation: litres positive, price non-negative, odometer non-negative, receipt in own folder', async () => {
  await assert.rejects(fill(A, motoA, { odometer: 2000, liters: 0 }), /check constraint/);
  await assert.rejects(fill(A, motoA, { odometer: 2000, liters: -1 }), /check constraint/);
  await assert.rejects(fill(A, motoA, { odometer: 2000, total_price: -0.01 }), /check constraint/);
  await assert.rejects(fill(A, motoA, { odometer: -5 }), /check constraint/);
  await assert.rejects(fill(A, motoA, { odometer: 2000, receipt_path: `${B}/x.jpg` }), /fuel_receipt_in_owner_folder/);
  const [free] = await fill(A, motoA, { odometer: 2000, total_price: 0 });   // free fuel is allowed...
  assert.equal((await exp(free.id)).length, 1, '...and still mirrors exactly one expense (1 record = 1 expense)');
  assert.equal((await exp(free.id))[0].amount, 0);
});

test('duplicates: same odometer for the same motorcycle is rejected, other motorcycles are independent', async () => {
  await fill(A, motoA, { odometer: 3000, filled_on: '2026-06-05' });
  await assert.rejects(fill(A, motoA, { odometer: 3000, filled_on: '2026-06-06' }), /fuel_records_moto_odometer_uq/);
  await fill(A, motoA2, { odometer: 3000, filled_on: '2026-06-06' });
});

test('consistency: odometer must follow date order (no lower odometer on a later date, and vice versa)', async () => {
  await fill(A, motoA, { odometer: 4000, filled_on: '2026-06-10' });
  await assert.rejects(fill(A, motoA, { odometer: 3500, filled_on: '2026-06-11' }), /fuel_odometer_inconsistent/); // later date, lower km
  await assert.rejects(fill(A, motoA, { odometer: 4500, filled_on: '2026-06-09' }), /fuel_odometer_inconsistent/); // earlier date, higher km
  await fill(A, motoA, { odometer: 4500, filled_on: '2026-06-10' });                                              // same day: fine
  await fill(A, motoA, { odometer: 3800, filled_on: '2026-06-09' });                                              // back-filled in order: fine
});

test('consistency also guards edits', async () => {
  const [r] = await fill(A, motoA, { odometer: 5000, filled_on: '2026-06-20' });
  await assert.rejects(as(A, () => q(`update fuel_records set odometer=3900 where id=$1`, [r.id])), /fuel_odometer_inconsistent/);
  await assert.rejects(as(A, () => q(`update fuel_records set filled_on='2026-06-01' where id=$1`, [r.id])), /fuel_odometer_inconsistent/);
  await as(A, () => q(`update fuel_records set liters=11 where id=$1`, [r.id]));        // unrelated edits still fine
});

test('future dates are rejected (tomorrow tolerated for timezone skew)', async () => {
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  await assert.rejects(fill(A, motoA, { odometer: 9000, filled_on: day(3) }), /fuel_future_date/);
  const [m] = await as(A, () => q(`insert into motorcycles (user_id, brand, model) values ($1,'Tmp','Future') returning id`, [A]));
  await fill(A, m.id, { odometer: 9001, filled_on: day(1) });
});

test('ownership: private to the owner, cannot attach to another user\'s motorcycle', async () => {
  const [mine] = await fill(A, motoA, { odometer: 9500, filled_on: '2026-06-30' });
  assert.equal((await as(B, () => q(`select 1 from fuel_records where id=$1`, [mine.id]))).length, 0);
  assert.equal((await as(null, () => q(`select 1 from fuel_records`))).length, 0);
  await assert.rejects(fill(B, motoA, { odometer: 123456 }), /foreign key/);
  await assert.rejects(fill(A, motoB, { odometer: 123457 }), /foreign key/);
  await as(B, () => q(`update fuel_records set liters=1 where id=$1`, [mine.id]));
  await as(B, () => q(`delete from fuel_records where id=$1`, [mine.id]));
  assert.equal((await q(`select liters::float8 as l from fuel_records where id=$1`, [mine.id]))[0].l, 10);
  assert.equal((await as(B, () => q(`select 1 from expenses where source_id=$1`, [mine.id]))).length, 0);
});

test('expense sync: one record = one expense through create, edit, move, delete', async () => {
  const [r] = await fill(A, motoA2, { odometer: 6000, filled_on: '2026-07-01', total_price: 140, station: 'Afriquia' });
  assert.deepEqual((await exp(r.id)).map((e) => ({ ...e })), [{ category: 'fuel', amount: 140, spent_on: '2026-07-01', motorcycle_id: motoA2, description: 'Afriquia' }]);
  await as(A, () => q(`update fuel_records set total_price=155.5, filled_on='2026-07-02', station='Total' where id=$1`, [r.id]));
  const e = await exp(r.id);
  assert.equal(e.length, 1);
  assert.deepEqual({ amount: e[0].amount, spent_on: e[0].spent_on, description: e[0].description }, { amount: 155.5, spent_on: '2026-07-02', description: 'Total' });
  await as(A, () => q(`update fuel_records set is_full_tank=false, notes='x' where id=$1`, [r.id]));
  assert.equal((await exp(r.id)).length, 1, 'unrelated edits never duplicate');
  await as(A, () => q(`delete from fuel_records where id=$1`, [r.id]));
  assert.equal((await exp(r.id)).length, 0);
});

test('expense totals always equal the sum of fuel records', async () => {
  const sumFuel = (await q(`select coalesce(sum(total_price),0)::float8 as s from fuel_records where user_id=$1`, [A]))[0].s;
  const sumExp = (await q(`select coalesce(sum(amount),0)::float8 as s from expenses where user_id=$1 and source_table='fuel_records'`, [A]))[0].s;
  assert.equal(sumExp, sumFuel);
  assert.equal((await q(`select count(*)::int as c from expenses where source_table='fuel_records' and user_id=$1`, [A]))[0].c,
               (await q(`select count(*)::int as c from fuel_records where user_id=$1`, [A]))[0].c);
});

test('failure + recovery: a rejected save leaves no expense behind, a retry creates exactly one', async () => {
  const before = (await q(`select count(*)::int as c from expenses where user_id=$1`, [A]))[0].c;
  await assert.rejects(fill(A, motoA2, { odometer: 7000, filled_on: '2026-07-09', liters: 0, total_price: 50 }), /check constraint/);
  assert.equal((await q(`select count(*)::int as c from expenses where user_id=$1`, [A]))[0].c, before, 'statement rolled back atomically');
  const [ok] = await fill(A, motoA2, { odometer: 7000, filled_on: '2026-07-10', liters: 5, total_price: 50 });
  assert.equal((await exp(ok.id)).length, 1);
  assert.equal((await q(`select count(*)::int as c from expenses where user_id=$1`, [A]))[0].c, before + 1);
});

test('failure + recovery: a missing mirrored expense (drift) is restored by touching the record, never duplicated', async () => {
  const [r] = await fill(A, motoA2, { odometer: 7100, filled_on: '2026-07-11', total_price: 80 });
  await db.query(`delete from expenses where source_table='fuel_records' and source_id=$1`, [r.id]);   // simulate drift (e.g. manual DB edit)
  assert.equal((await exp(r.id)).length, 0);
  await as(A, () => q(`update fuel_records set total_price=80 where id=$1`, [r.id]));
  assert.equal((await exp(r.id)).length, 1);
  await as(A, () => q(`update fuel_records set total_price=81 where id=$1`, [r.id]));
  const e = await exp(r.id);
  assert.equal(e.length, 1); assert.equal(e[0].amount, 81);
});

test('mileage bump: odometer raises the motorcycle mileage, never lowers it', async () => {
  const [{ current_mileage: before }] = await q(`select current_mileage from motorcycles where id=$1`, [motoA2]);
  await fill(A, motoA2, { odometer: 100, filled_on: '2026-01-01', total_price: 1 });
  assert.equal((await q(`select current_mileage from motorcycles where id=$1`, [motoA2]))[0].current_mileage, before);
});

test('deleting a motorcycle removes its fuel records and mirrored expenses', async () => {
  const [m] = await as(B, () => q(`insert into motorcycles (user_id, brand, model) values ($1,'Tmp','Bike') returning id`, [B]));
  const [r] = await fill(B, m.id, { odometer: 10, total_price: 33 });
  await as(B, () => q(`delete from motorcycles where id=$1`, [m.id]));
  assert.equal((await q(`select 1 from fuel_records where id=$1`, [r.id])).length, 0);
  assert.equal((await exp(r.id)).length, 0);
});
