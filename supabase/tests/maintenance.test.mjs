import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test, before } from 'node:test';

const dir = new URL('../', import.meta.url);
const db = new PGlite();
const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
let motoA, motoA2, motoB, schedA;

async function as(uid, fn) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`); }
}
const q = (sql, p) => db.query(sql, p).then((r) => r.rows);
const rec = (uid, moto, over = {}) => {
  const r = { service_type: 'oil_change', title: 'Vidange', performed_on: '2026-06-01', mileage: 10000, cost: 300, ...over };
  return as(uid, () => q(
    `insert into maintenance_records (user_id, motorcycle_id, schedule_id, service_type, title, performed_on, mileage, cost, provider, next_due_mileage, next_due_on, receipt_path)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
    [uid, moto, r.schedule_id ?? null, r.service_type, r.title, r.performed_on, r.mileage, r.cost, r.provider ?? null, r.next_due_mileage ?? null, r.next_due_on ?? null, r.receipt_path ?? null]));
};
const expenses = (id) => q(`select category, amount::float8 as amount, spent_on::text as spent_on, motorcycle_id from expenses where source_table='maintenance_records' and source_id=$1`, [id]);

before(async () => {
  await db.exec(readFileSync(new URL('tests/bootstrap.sql', dir), 'utf8'));
  for (const f of readdirSync(new URL('migrations/', dir)).sort()) await db.exec(readFileSync(new URL(`migrations/${f}`, dir), 'utf8'));
  await db.query(`insert into auth.users (id, email) values ($1,'a@x.test'), ($2,'b@x.test')`, [A, B]);
  [{ id: motoA }] = await as(A, () => q(`insert into motorcycles (user_id, brand, model, current_mileage) values ($1,'Yamaha','MT-07',10000) returning id`, [A]));
  [{ id: motoA2 }] = await as(A, () => q(`insert into motorcycles (user_id, brand, model, current_mileage) values ($1,'Honda','PCX',3000) returning id`, [A]));
  [{ id: motoB }] = await as(B, () => q(`insert into motorcycles (user_id, brand, model, current_mileage) values ($1,'Kawasaki','Z650',500) returning id`, [B]));
  [{ id: schedA }] = await as(A, () => q(`insert into maintenance_schedules (user_id, motorcycle_id, service_type, title, interval_km) values ($1,$2,'oil_change','Vidange',4000) returning id`, [A, motoA]));
});

test('all twelve categories are accepted; legacy "inspection" is gone', async () => {
  for (const s of ['oil_change', 'oil_filter', 'air_filter', 'brake_pads', 'brake_fluid', 'tires', 'chain', 'battery', 'spark_plug', 'general_service', 'repair', 'custom'])
    await rec(A, motoA, { service_type: s, cost: 0 });
  await assert.rejects(rec(A, motoA, { service_type: 'inspection' }), /check constraint/);
});

test('optional fields round-trip: provider, next mileage/date, receipt in own folder', async () => {
  const [r] = await rec(A, motoA, { provider: 'Garage Atlas', next_due_mileage: 14000, next_due_on: '2026-12-01', receipt_path: `${A}/rcpt-1.jpg` });
  const [row] = await q(`select provider, next_due_mileage, next_due_on::text as d, receipt_path from maintenance_records where id=$1`, [r.id]);
  assert.deepEqual({ ...row }, { provider: 'Garage Atlas', next_due_mileage: 14000, d: '2026-12-01', receipt_path: `${A}/rcpt-1.jpg` });
});

test('boundaries: next mileage must exceed the service mileage, next date must follow the service date', async () => {
  await assert.rejects(rec(A, motoA, { mileage: 10000, next_due_mileage: 10000 }), /maintenance_next_mileage_after/);
  await assert.rejects(rec(A, motoA, { mileage: 10000, next_due_mileage: 9000 }), /maintenance_next_mileage_after/);
  await rec(A, motoA, { mileage: 10000, next_due_mileage: 10001, cost: 0 });
  await assert.rejects(rec(A, motoA, { performed_on: '2026-06-01', next_due_on: '2026-06-01' }), /maintenance_next_date_after/);
  await assert.rejects(rec(A, motoA, { performed_on: '2026-06-01', next_due_on: '2026-05-31' }), /maintenance_next_date_after/);
  await rec(A, motoA, { performed_on: '2026-06-01', next_due_on: '2026-06-02', cost: 0 });
  await assert.rejects(rec(A, motoA, { mileage: -1 }), /check constraint/);
  await assert.rejects(rec(A, motoA, { cost: -5 }), /check constraint/);
});

test('a receipt path outside the owner folder is rejected', async () => {
  await assert.rejects(rec(A, motoA, { receipt_path: `${B}/steal.jpg` }), /maintenance_receipt_in_owner_folder/);
  await assert.rejects(rec(A, motoA, { receipt_path: 'loose.jpg' }), /maintenance_receipt_in_owner_folder/);
});

test('ownership: users only see their own records; cannot write to someone else\'s motorcycle', async () => {
  const [mine] = await rec(A, motoA, { title: 'Privé', cost: 0 });
  assert.equal((await as(B, () => q(`select 1 from maintenance_records where id=$1`, [mine.id]))).length, 0);
  assert.equal((await as(null, () => q(`select 1 from maintenance_records`))).length, 0);
  await assert.rejects(rec(B, motoA), /foreign key/);                 // B -> A's motorcycle
  await assert.rejects(rec(A, motoB), /foreign key/);                 // A -> B's motorcycle
  await assert.rejects(as(B, () => q(`insert into maintenance_records (user_id, motorcycle_id, service_type, title, performed_on, mileage) values ($1,$2,'custom','x','2026-01-01',1)`, [A, motoA])), /row-level security/);
  await as(B, () => q(`update maintenance_records set title='Hacked' where id=$1`, [mine.id]));
  await as(B, () => q(`delete from maintenance_records where id=$1`, [mine.id]));
  assert.equal((await q(`select title from maintenance_records where id=$1`, [mine.id]))[0].title, 'Privé');
});

test('a record can only link to a reminder of the same motorcycle and owner', async () => {
  await rec(A, motoA, { schedule_id: schedA, cost: 0 });                          // same motorcycle: ok
  await assert.rejects(rec(A, motoA2, { schedule_id: schedA }), /foreign key/);   // other motorcycle of the same user
  const [sB] = await as(B, () => q(`insert into maintenance_schedules (user_id, motorcycle_id, service_type, title, interval_days) values ($1,$2,'chain','Chaîne',30) returning id`, [B, motoB]));
  await assert.rejects(rec(A, motoA, { schedule_id: sB.id }), /foreign key/);     // another user's reminder
});

test('deleting a reminder keeps its records (link cleared)', async () => {
  const [s] = await as(A, () => q(`insert into maintenance_schedules (user_id, motorcycle_id, service_type, title, interval_km) values ($1,$2,'chain','Chaîne',1000) returning id`, [A, motoA]));
  const [r] = await rec(A, motoA, { schedule_id: s.id, service_type: 'chain', cost: 0 });
  await as(A, () => q(`delete from maintenance_schedules where id=$1`, [s.id]));
  const [row] = await q(`select schedule_id from maintenance_records where id=$1`, [r.id]);
  assert.equal(row.schedule_id, null);
});

test('expense sync: insert, edit, recategorise, zero-out and delete never duplicate', async () => {
  const [r] = await rec(A, motoA, { title: 'Plaquettes', service_type: 'brake_pads', cost: 480 });
  assert.deepEqual((await expenses(r.id)).map((e) => ({ ...e })), [{ category: 'maintenance', amount: 480, spent_on: '2026-06-01', motorcycle_id: motoA }]);

  await as(A, () => q(`update maintenance_records set cost=520, performed_on='2026-06-03' where id=$1`, [r.id]));
  let e = await expenses(r.id);
  assert.equal(e.length, 1); assert.equal(e[0].amount, 520); assert.equal(e[0].spent_on, '2026-06-03');

  await as(A, () => q(`update maintenance_records set service_type='repair' where id=$1`, [r.id]));
  e = await expenses(r.id);
  assert.equal(e.length, 1); assert.equal(e[0].category, 'repair', 'repairs are categorised as repair expenses');

  await as(A, () => q(`update maintenance_records set title='Plaquettes AV', service_type='brake_pads' where id=$1`, [r.id]));
  e = await expenses(r.id);
  assert.equal(e.length, 1); assert.equal(e[0].category, 'maintenance');
  assert.equal((await q(`select description from expenses where source_id=$1`, [r.id]))[0].description, 'Plaquettes AV');

  await as(A, () => q(`update maintenance_records set cost=0 where id=$1`, [r.id]));
  assert.equal((await expenses(r.id)).length, 0, 'cost 0 removes the mirrored expense');
  await as(A, () => q(`update maintenance_records set cost=75 where id=$1`, [r.id]));
  assert.equal((await expenses(r.id)).length, 1, 'and a later cost brings it back, once');

  await as(A, () => q(`delete from maintenance_records where id=$1`, [r.id]));
  assert.equal((await expenses(r.id)).length, 0, 'deleting the record deletes its expense');
});

test('expense sync: totals stay consistent with the records after a series of edits', async () => {
  const [r1] = await rec(A, motoA2, { cost: 100, title: 'a', mileage: 100 });
  const [r2] = await rec(A, motoA2, { cost: 250.5, title: 'b', mileage: 200 });
  await as(A, () => q(`update maintenance_records set cost=150 where id=$1`, [r1.id]));
  await as(A, () => q(`delete from maintenance_records where id=$1`, [r2.id]));
  const [sum] = await q(`select coalesce(sum(amount),0)::float8 as s from expenses where motorcycle_id=$1 and source_table='maintenance_records'`, [motoA2]);
  assert.equal(sum.s, 150);
});

test('a record keeps its mileage bump but the odometer never moves backwards on edit', async () => {
  const [r] = await rec(A, motoA2, { mileage: 9000, cost: 0, title: 'high' });
  assert.equal((await q('select current_mileage from motorcycles where id=$1', [motoA2]))[0].current_mileage, 9000);
  await as(A, () => q(`update maintenance_records set mileage=4000 where id=$1`, [r.id]));
  assert.equal((await q('select current_mileage from motorcycles where id=$1', [motoA2]))[0].current_mileage, 9000);
});

test('deleting a motorcycle removes its maintenance records and their expenses', async () => {
  const [m] = await as(B, () => q(`insert into motorcycles (user_id, brand, model) values ($1,'Tmp','Bike') returning id`, [B]));
  const [r] = await rec(B, m.id, { cost: 99 });
  assert.equal((await expenses(r.id)).length, 1);
  await as(B, () => q(`delete from motorcycles where id=$1`, [m.id]));
  assert.equal((await q(`select 1 from maintenance_records where id=$1`, [r.id])).length, 0);
  assert.equal((await expenses(r.id)).length, 0);
});
