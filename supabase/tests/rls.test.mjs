import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test, before } from 'node:test';

const dir = new URL('../', import.meta.url);
const db = new PGlite();
const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
let motoA;

/** Run fn as an authenticated Supabase user (RLS applies), then go back to superuser. */
async function as(uid, fn) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`); }
}
const q = (sql, p) => db.query(sql, p).then((r) => r.rows);
const rejects = (p, re) => assert.rejects(p, re);

before(async () => {
  await db.exec(readFileSync(new URL('tests/bootstrap.sql', dir), 'utf8'));
  for (const f of readdirSync(new URL('migrations/', dir)).sort())
    await db.exec(readFileSync(new URL(`migrations/${f}`, dir), 'utf8'));
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1,'a@x.test','{"display_name":"Amine"}'), ($2,'b@x.test','{}')`, [A, B]);
  [{ id: motoA }] = await as(A, () => q(`insert into motorcycles (user_id, brand, model, year, engine_cc, registration_number, current_mileage)
     values ($1,'Yamaha','MT-07',2021,689,'12345-A-6',10000) returning id`, [A]));
});

test('new users get a profile and default preferences (MAD, fr)', async () => {
  const [p] = await q(`select display_name from profiles where id=$1`, [A]);
  assert.equal(p.display_name, 'Amine');
  const [pref] = await q(`select currency, language from user_preferences where user_id=$1`, [A]);
  assert.deepEqual({ ...pref }, { currency: 'MAD', language: 'fr' });
});

test('RLS: users only see their own motorcycles', async () => {
  assert.equal((await as(A, () => q('select * from motorcycles'))).length, 1);
  assert.equal((await as(B, () => q('select * from motorcycles'))).length, 0);
  assert.equal((await as(null, () => q('select * from motorcycles'))).length, 0, 'no session sees nothing');
});

test('RLS: cannot insert a row owned by someone else', async () => {
  await rejects(as(B, () => q(`insert into motorcycles (user_id, brand, model) values ($1,'Evil','Bike')`, [A])), /row-level security/);
});

test('RLS: cannot update or delete another user\'s rows', async () => {
  await as(B, () => q(`update motorcycles set brand='Hacked' where id=$1`, [motoA]));
  await as(B, () => q(`delete from motorcycles where id=$1`, [motoA]));
  const [m] = await q('select brand from motorcycles where id=$1', [motoA]);
  assert.equal(m.brand, 'Yamaha');
});

test('composite FK: cannot attach own record to another user\'s motorcycle', async () => {
  await rejects(as(B, () => q(`insert into fuel_records (user_id, motorcycle_id, filled_on, odometer, liters, total_price)
     values ($1,$2,'2026-01-01',100,5,60)`, [B, motoA])), /foreign key/);
});

test('check constraints reject invalid data', async () => {
  const bad = [
    [`insert into motorcycles (user_id, brand, model, current_mileage) values ($1,'X','Y',-5)`, [A]],
    [`insert into fuel_records (user_id, motorcycle_id, filled_on, odometer, liters, total_price) values ($1,$2,'2026-01-01',100,0,10)`, [A, motoA]],
    [`insert into trips (user_id, motorcycle_id, title, started_on, start_odometer, end_odometer) values ($1,$2,'T','2026-01-01',500,400)`, [A, motoA]],
    [`insert into maintenance_schedules (user_id, motorcycle_id, service_type, title) values ($1,$2,'oil_change','Vidange')`, [A, motoA]],
    [`insert into expenses (user_id, category, amount, spent_on) values ($1,'fuel',-1,'2026-01-01')`, [A]],
    [`insert into expenses (user_id, category, amount, spent_on) values ($1,'crypto',5,'2026-01-01')`, [A]],
  ];
  for (const [sql, p] of bad) await rejects(as(A, () => q(sql, p)), /violates check constraint/);
});

test('duplicate registration numbers are rejected per user (case-insensitive)', async () => {
  await rejects(as(A, () => q(`insert into motorcycles (user_id, brand, model, registration_number) values ($1,'Honda','CB','12345-a-6')`, [A])), /duplicate key/);
  await as(B, () => q(`insert into motorcycles (user_id, brand, model, registration_number) values ($1,'Honda','CB','12345-A-6')`, [B]));
});

test('fuel record: price_per_liter computed, mileage bumped, expense mirrored', async () => {
  const [f] = await as(A, () => q(`insert into fuel_records (user_id, motorcycle_id, filled_on, odometer, liters, total_price, station)
     values ($1,$2,'2026-03-01',10450,12.5,150,'Afriquia') returning id, price_per_liter`, [A, motoA]));
  assert.equal(Number(f.price_per_liter), 12);
  assert.equal((await q('select current_mileage from motorcycles where id=$1', [motoA]))[0].current_mileage, 10450);
  const exp = await q(`select category, amount::float8 as amount, description from expenses where source_id=$1`, [f.id]);
  assert.deepEqual(exp.map((r) => ({ ...r })), [{ category: 'fuel', amount: 150, description: 'Afriquia' }]);
  await as(A, () => q(`update fuel_records set total_price=160 where id=$1`, [f.id]));
  assert.equal((await q(`select amount::float8 as a from expenses where source_id=$1`, [f.id]))[0].a, 160);
  await as(A, () => q(`delete from fuel_records where id=$1`, [f.id]));
  assert.equal((await q(`select 1 from expenses where source_id=$1`, [f.id])).length, 0);
});

test('mileage never decreases when an older reading is added', async () => {
  await as(A, () => q(`insert into maintenance_records (user_id, motorcycle_id, service_type, title, performed_on, mileage, cost)
     values ($1,$2,'oil_change','Vidange','2025-01-01',5000,300)`, [A, motoA]));
  assert.equal((await q('select current_mileage from motorcycles where id=$1', [motoA]))[0].current_mileage, 10450);
  const e = await q(`select category, amount::float8 as amount from expenses where category='maintenance' and user_id=$1`, [A]);
  assert.equal(e.length, 1); assert.equal(e[0].amount, 300);
});

test('zero-cost maintenance creates no expense', async () => {
  const [r] = await as(A, () => q(`insert into maintenance_records (user_id, motorcycle_id, service_type, title, performed_on, mileage, cost)
     values ($1,$2,'inspection','Contrôle visuel','2025-02-01',5200,0) returning id`, [A, motoA]));
  assert.equal((await q('select 1 from expenses where source_id=$1', [r.id])).length, 0);
});

test('trip distance is derived from odometer readings', async () => {
  const [t] = await as(A, () => q(`insert into trips (user_id, motorcycle_id, title, destination, started_on, start_odometer, end_odometer)
     values ($1,$2,'Marrakech','Marrakech','2026-04-01',10450,10900) returning distance_km`, [A, motoA]));
  assert.equal(t.distance_km, 450);
});

test('deleting a motorcycle cascades to its records', async () => {
  const [m] = await as(B, () => q(`insert into motorcycles (user_id, brand, model) values ($1,'Kawasaki','Z650') returning id`, [B]));
  await as(B, () => q(`insert into fuel_records (user_id, motorcycle_id, filled_on, odometer, liters, total_price) values ($1,$2,'2026-01-01',1,5,60)`, [B, m.id]));
  await as(B, () => q(`delete from motorcycles where id=$1`, [m.id]));
  assert.equal((await q('select 1 from fuel_records where user_id=$1', [B])).length, 0);
  assert.equal((await q(`select 1 from expenses where user_id=$1`, [B])).length, 0);
});

test('document categories: system rows visible to all, user rows private', async () => {
  assert.ok((await as(B, () => q('select * from document_categories where user_id is null'))).length >= 5);
  await as(A, () => q(`insert into document_categories (user_id,key,label_fr,label_en,label_ar) values ($1,'vignette','Vignette','Road tax','الضريبة')`, [A]));
  assert.equal((await as(B, () => q(`select 1 from document_categories where key='vignette'`))).length, 0);
  assert.equal((await as(A, () => q(`select 1 from document_categories where key='vignette'`))).length, 1);
  await rejects(as(A, () => q(`insert into document_categories (user_id,key,label_fr,label_en,label_ar) values (null,'sys','a','b','c')`)), /row-level security/);
});

test('documents: file path must live in the owner\'s folder; size/mime validated', async () => {
  const [cat] = await q(`select id from document_categories where key='insurance'`);
  const ins = (uid, path, mime = 'application/pdf', size = 1000) => as(uid, () => q(
    `insert into documents (user_id, category_id, title, file_path, mime_type, size_bytes, expires_on) values ($1,$2,'Assurance',$3,$4,$5,'2027-01-01')`,
    [uid, cat.id, path, mime, size]));
  await ins(A, `${A}/assurance.pdf`);
  await rejects(ins(A, `${B}/steal.pdf`), /violates check constraint/);
  await rejects(ins(A, `${A}/x.exe`, 'application/x-msdownload'), /violates check constraint/);
  await rejects(ins(A, `${A}/big.pdf`, 'application/pdf', 99999999), /violates check constraint/);
  assert.equal((await as(B, () => q('select 1 from documents'))).length, 0);
});

test('storage: buckets are private and objects are scoped to the owner folder', async () => {
  const buckets = await q('select id, public from storage.buckets order by id');
  assert.deepEqual(buckets.map((b) => b.id), ['documents', 'motorcycle-photos', 'receipts']);
  assert.ok(buckets.every((b) => b.public === false));
  const put = (uid, name) => as(uid, () => q(`insert into storage.objects (bucket_id, name) values ('documents',$1)`, [name]));
  await put(A, `${A}/doc.pdf`);
  await rejects(put(B, `${A}/evil.pdf`), /row-level security/);
  assert.equal((await as(B, () => q('select 1 from storage.objects'))).length, 0);
  assert.equal((await as(A, () => q('select 1 from storage.objects'))).length, 1);
});

test('motorcycle notes: optional, length-limited, owner-only', async () => {
  await as(A, () => q(`update motorcycles set notes='Pneus neufs' where id=$1`, [motoA]));
  assert.equal((await as(A, () => q('select notes from motorcycles where id=$1', [motoA])))[0].notes, 'Pneus neufs');
  await rejects(as(A, () => q(`update motorcycles set notes=$2 where id=$1`, [motoA, 'x'.repeat(1001)])), /violates check constraint/);
  await as(B, () => q(`update motorcycles set notes='hacked' where id=$1`, [motoA]));
  assert.equal((await q('select notes from motorcycles where id=$1', [motoA]))[0].notes, 'Pneus neufs');
});

test('every public table has RLS enabled', async () => {
  const rows = await q(`select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
     where n.nspname='public' and c.relkind='r' and not c.relrowsecurity`);
  assert.deepEqual(rows, []);
});
