import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test, before } from 'node:test';

const dir = new URL('../', import.meta.url);
const db = new PGlite();
const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
let motoA, catSystem, catB;

async function as(uid, fn) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`); }
}
const q = (sql, p) => db.query(sql, p).then((r) => r.rows);
const rejects = async (fn, re) => { await assert.rejects(fn, (e) => { assert.match(String(e.message), re); return true; }); };
const exp = (uid, moto, o = {}) => {
  const r = { category: 'insurance', amount: 100, on: '2026-06-01', desc: 'x', ...o };
  return as(uid, () => q(`insert into expenses (user_id, motorcycle_id, category, amount, spent_on, description) values ($1,$2,$3,$4,$5,$6) returning id`, [uid, moto, r.category, r.amount, r.on, r.desc]));
};
const doc = (uid, cat, o = {}) => {
  const r = { title: 'Doc', path: `${uid}/doc-${Math.random()}.pdf`, mime: 'application/pdf', size: 1000, ...o };
  return as(uid, () => q(`insert into documents (user_id, category_id, title, file_path, mime_type, size_bytes) values ($1,$2,$3,$4,$5,$6) returning id`, [uid, cat, r.title, r.path, r.mime, r.size]));
};

before(async () => {
  await db.exec(readFileSync(new URL('tests/bootstrap.sql', dir), 'utf8'));
  for (const f of readdirSync(new URL('migrations/', dir)).sort()) await db.exec(readFileSync(new URL(`migrations/${f}`, dir), 'utf8'));
  await db.query(`insert into auth.users (id, email) values ($1,'a@x.test'), ($2,'b@x.test')`, [A, B]);
  [{ id: motoA }] = await as(A, () => q(`insert into motorcycles (user_id, brand, model, current_mileage) values ($1,'Yamaha','MT-07',500) returning id`, [A]));
  await as(B, () => q(`insert into motorcycles (user_id, brand, model, current_mileage) values ($1,'Kawasaki','Z650',500)`, [B]));
  [{ id: catSystem }] = await q(`select id from document_categories where user_id is null and key='insurance'`);
  [{ id: catB }] = await as(B, () => q(`insert into document_categories (user_id, key, label_fr, label_en, label_ar) values ($1,'mine','a','b','c') returning id`, [B]));
});

test('manual expenses: every category including the new "accessories" is accepted', async () => {
  for (const c of ['repair', 'insurance', 'registration', 'equipment', 'accessories', 'other']) await exp(A, motoA, { category: c });
  await rejects(() => exp(A, motoA, { category: 'tyres' }), /expenses_category_check/);
});

test('manual expenses cannot be fuel/maintenance (those exist only as mirrors) and must be positive', async () => {
  await rejects(() => exp(A, motoA, { category: 'fuel' }), /expense_manual_rules/);
  await rejects(() => exp(A, motoA, { category: 'maintenance' }), /expense_manual_rules/);
  await rejects(() => exp(A, motoA, { amount: 0 }), /expense_manual_rules/);
  await rejects(() => exp(A, motoA, { amount: -5 }), /expense_manual_rules/);
});

test('future-dated manual expense rejected; tomorrow tolerated (time zones)', async () => {
  await rejects(() => exp(A, motoA, { on: '2099-01-01' }), /expense_future_date/);
  const [{ d }] = await q(`select (current_date + 1)::text d`);
  await exp(A, motoA, { on: d });
});

test('manual expense edit and delete work; the owner can retag it', async () => {
  const [{ id }] = await exp(A, motoA, { category: 'equipment', amount: 300 });
  await as(A, () => q(`update expenses set amount=350, category='accessories' where id=$1`, [id]));
  assert.equal((await q(`select amount::float8 a, category from expenses where id=$1`, [id]))[0].a, 350);
  await as(A, () => q(`delete from expenses where id=$1`, [id]));
  assert.equal((await q(`select 1 from expenses where id=$1`, [id])).length, 0);
});

test('automatic (mirrored) expenses: users cannot insert, edit or delete them directly', async () => {
  const [{ id: fid }] = await as(A, () => q(`insert into fuel_records (user_id, motorcycle_id, filled_on, odometer, liters, total_price, is_full_tank) values ($1,$2,'2026-05-01',600,8,96,true) returning id`, [A, motoA]));
  const [auto] = await q(`select id, amount::float8 a from expenses where source_table='fuel_records' and source_id=$1`, [fid]);
  assert.equal(auto.a, 96);
  await rejects(() => as(A, () => q(`update expenses set amount=1 where id=$1`, [auto.id])), /expense_automatic/);
  await rejects(() => as(A, () => q(`delete from expenses where id=$1`, [auto.id])), /expense_automatic/);
  await rejects(() => as(A, () => q(`insert into expenses (user_id, motorcycle_id, category, amount, spent_on, source_table, source_id) values ($1,$2,'fuel',5,'2026-05-02','fuel_records',gen_random_uuid())`, [A, motoA])), /expense_automatic/);
  // …but the source record still drives it (trigger path is unaffected by the guard)
  await as(A, () => q(`update fuel_records set total_price=120 where id=$1`, [fid]));
  assert.equal((await q(`select amount::float8 a from expenses where id=$1`, [auto.id]))[0].a, 120);
  await as(A, () => q(`delete from fuel_records where id=$1`, [fid]));
  assert.equal((await q(`select 1 from expenses where id=$1`, [auto.id])).length, 0);
});

test('maintenance mirror follows its record too, and a motorcycle delete still cascades its expenses', async () => {
  const [{ id: m }] = await as(A, () => q(`insert into maintenance_records (user_id, motorcycle_id, service_type, title, performed_on, mileage, cost) values ($1,$2,'oil_change','Vidange','2026-05-02',400,200) returning id`, [A, motoA]));
  assert.equal((await q(`select amount::float8 a from expenses where source_table='maintenance_records' and source_id=$1`, [m]))[0].a, 200);
  await as(A, () => q(`update maintenance_records set cost=0 where id=$1`, [m]));
  assert.equal((await q(`select 1 from expenses where source_table='maintenance_records' and source_id=$1`, [m])).length, 0);
  const [{ id: moto2 }] = await as(A, () => q(`insert into motorcycles (user_id, brand, model, current_mileage) values ($1,'Honda','PCX',100) returning id`, [A]));
  await exp(A, moto2, { category: 'repair' });
  await as(A, () => q(`delete from motorcycles where id=$1`, [moto2]));
  assert.equal((await q(`select 1 from expenses where motorcycle_id=$1`, [moto2])).length, 0);
});

test('expense ownership: private to the owner, cannot attach to another user\'s motorcycle', async () => {
  const [{ id }] = await exp(A, motoA);
  assert.equal((await as(B, () => q(`select 1 from expenses where id=$1`, [id]))).length, 0);
  await as(B, () => q(`update expenses set amount=1 where id=$1`, [id]));
  assert.notEqual((await q(`select amount::float8 a from expenses where id=$1`, [id]))[0].a, 1);
  await as(B, () => q(`delete from expenses where id=$1`, [id]));
  assert.equal((await q(`select 1 from expenses where id=$1`, [id])).length, 1);
  await assert.rejects(() => exp(B, motoA));
});

test('document categories: the two new system categories exist, system keys are unique', async () => {
  const keys = (await q(`select key from document_categories where user_id is null`)).map((r) => r.key);
  for (const k of ['registration', 'insurance', 'technical_inspection', 'purchase', 'maintenance_invoice', 'other']) assert.ok(keys.includes(k), k);
  await rejects(() => q(`insert into document_categories (user_id, key, label_fr, label_en, label_ar) values (null,'insurance','a','b','c')`), /document_categories_key_uq/);
});

test('documents: file type/size required and validated; one file per document', async () => {
  await rejects(() => doc(A, catSystem, { mime: null }), /null value/);
  await rejects(() => doc(A, catSystem, { size: null }), /null value/);
  await rejects(() => doc(A, catSystem, { mime: 'application/zip' }), /mime_type/);
  await rejects(() => doc(A, catSystem, { size: 10 * 1024 * 1024 + 1 }), /size_bytes/);
  const path = `${A}/doc-1700000000000-aaaa.pdf`;
  await doc(A, catSystem, { path });
  await rejects(() => doc(A, catSystem, { path }), /documents_file_path_uq/);
});

test('documents: file path must live in the owner folder (cannot point at another user\'s file)', async () => {
  await rejects(() => doc(A, catSystem, { path: `${B}/doc-1700000000000-bbbb.pdf` }), /documents_check/);
});

test('documents: cannot use another user\'s custom category', async () => {
  await rejects(() => doc(A, catB), /document_category_forbidden/);
  await doc(B, catB);
  await doc(B, catSystem);
});

test('documents: expiry cannot precede issue date; warning period 0-365', async () => {
  const ins = (extra) => as(A, () => q(`insert into documents (user_id, category_id, title, file_path, mime_type, size_bytes, issued_on, expires_on, reminder_days_before) values ($1,$2,'D',$3,'application/pdf',10,$4,$5,$6)`, [A, catSystem, `${A}/doc-${Math.random()}.pdf`, ...extra]));
  await rejects(() => ins(['2026-05-01', '2026-04-01', 30]), /document_dates_order/);
  await rejects(() => ins(['2026-05-01', '2026-06-01', 400]), /reminder_days_before/);
  await rejects(() => ins(['2026-05-01', '2026-06-01', -1]), /reminder_days_before/);
  await ins(['2026-05-01', '2026-05-01', 0]);
});

test('documents + storage: rows and objects of one user are invisible to another', async () => {
  const [{ id }] = await doc(A, catSystem, { title: 'Secret' });
  assert.equal((await as(B, () => q(`select 1 from documents where id=$1`, [id]))).length, 0);
  await as(B, () => q(`delete from documents where id=$1`, [id]));
  assert.equal((await q(`select 1 from documents where id=$1`, [id])).length, 1);
  await as(A, () => q(`insert into storage.objects (bucket_id, name) values ('documents',$1)`, [`${A}/doc-1700000000000-cccc.pdf`]));
  await rejects(() => as(B, () => q(`insert into storage.objects (bucket_id, name) values ('documents',$1)`, [`${A}/doc-1700000000000-dddd.pdf`])), /row-level security/);
  assert.equal((await as(B, () => q(`select 1 from storage.objects where bucket_id='documents'`))).length, 0);
  assert.equal((await q(`select public from storage.buckets where id='documents'`))[0].public, false);
});
