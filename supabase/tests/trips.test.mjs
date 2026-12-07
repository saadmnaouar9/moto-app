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
const trip = (uid, moto, o = {}) => {
  const r = { title: 'Trajet', started_on: '2026-06-01', started_time: null, ended_on: null, ended_time: null, start: 1000, end: 1100, type: 'personal',
    start_location: null, end_location: null, destination: null, gps: false, gps_km: null, route: null, notes: null, fav: false, ...o };
  return as(uid, () => q(
    `insert into trips (user_id, motorcycle_id, title, trip_type, start_location, end_location, destination, started_on, started_time, ended_on, ended_time,
       start_odometer, end_odometer, tracked_with_gps, gps_distance_km, route, notes, is_favorite)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17,$18) returning id, distance_km`,
    [uid, moto, r.title, r.type, r.start_location, r.end_location, r.destination, r.started_on, r.started_time, r.ended_on, r.ended_time, r.start, r.end, r.gps, r.gps_km,
      r.route ? JSON.stringify(r.route) : null, r.notes, r.fav]));
};

before(async () => {
  await db.exec(readFileSync(new URL('tests/bootstrap.sql', dir), 'utf8'));
  for (const f of readdirSync(new URL('migrations/', dir)).sort()) await db.exec(readFileSync(new URL(`migrations/${f}`, dir), 'utf8'));
  await db.query(`insert into auth.users (id, email) values ($1,'a@x.test'), ($2,'b@x.test')`, [A, B]);
  [{ id: motoA }] = await as(A, () => q(`insert into motorcycles (user_id, brand, model, current_mileage) values ($1,'Yamaha','MT-07',500) returning id`, [A]));
  [{ id: motoA2 }] = await as(A, () => q(`insert into motorcycles (user_id, brand, model, current_mileage) values ($1,'Honda','PCX',500) returning id`, [A]));
  [{ id: motoB }] = await as(B, () => q(`insert into motorcycles (user_id, brand, model, current_mileage) values ($1,'Kawasaki','Z650',500) returning id`, [B]));
});

test('all new fields round-trip; distance is derived from the odometer', async () => {
  const route = [{ lat: 33.59, lng: -7.61, t: 1, seg: 0 }, { lat: 33.6, lng: -7.62, t: 2, seg: 0 }];
  const [r] = await trip(A, motoA, { title: 'Casa → Rabat', type: 'touring', start_location: 'Casablanca', end_location: 'Rabat', destination: 'Rabat', started_on: '2026-06-01', started_time: '08:15',
    ended_on: '2026-06-01', ended_time: '10:40', start: 2000, end: 2092, gps: true, gps_km: 90.4, route, fav: true, notes: 'ok' });
  assert.equal(r.distance_km, 92);
  const [row] = await q(`select trip_type, start_location, end_location, started_time::text t1, ended_on::text e, ended_time::text t2, gps_distance_km::float8 g, route, is_favorite from trips where id=$1`, [r.id]);
  assert.deepEqual({ ...row }, { trip_type: 'touring', start_location: 'Casablanca', end_location: 'Rabat', t1: '08:15:00', e: '2026-06-01', t2: '10:40:00', g: 90.4, route, is_favorite: true });
});

test('validation: trip type, text lengths, odometer order, gps distance', async () => {
  await assert.rejects(trip(A, motoA, { type: 'holiday', start: 3000, end: 3010 }), /check constraint/);
  await assert.rejects(trip(A, motoA, { start_location: '', start: 3000, end: 3010 }), /check constraint/);
  await assert.rejects(trip(A, motoA, { end_location: 'x'.repeat(121), start: 3000, end: 3010 }), /check constraint/);
  await assert.rejects(trip(A, motoA, { start: 3010, end: 3000 }), /trip_odometer_order/);
  await assert.rejects(trip(A, motoA, { start: -1, end: 3 }), /check constraint/);
  await assert.rejects(trip(A, motoA, { gps: true, gps_km: -1, start: 3000, end: 3010 }), /check constraint/);
  await trip(A, motoA, { start: 3000, end: 3000 });   // zero-length (a fuel-up round trip) is allowed
});

test('dates: end may not precede start (day or same-day time); future start/end rejected', async () => {
  await assert.rejects(trip(A, motoA, { started_on: '2026-06-02', ended_on: '2026-06-01', start: 4000, end: 4010 }), /trips_end_date_order/);
  await assert.rejects(trip(A, motoA, { started_on: '2026-06-02', started_time: '10:00', ended_on: '2026-06-02', ended_time: '09:59', start: 4000, end: 4010 }), /trips_end_time_order/);
  await trip(A, motoA, { started_on: '2026-06-02', started_time: '10:00', ended_on: '2026-06-02', ended_time: '10:00', start: 4000, end: 4010 });
  await trip(A, motoA, { started_on: '2026-06-02', started_time: '22:00', ended_on: '2026-06-03', ended_time: '01:00', start: 4010, end: 4100 });  // overnight is fine
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  await assert.rejects(trip(A, motoA, { started_on: day(3), start: 4100, end: 4110 }), /trip_future_date/);
  await assert.rejects(trip(A, motoA, { started_on: '2026-06-05', ended_on: day(3), start: 4100, end: 4110 }), /trip_future_date/);
});

test('odometer ranges of one motorcycle may not overlap (touching is fine, other motorcycles independent)', async () => {
  await trip(A, motoA, { start: 5000, end: 5100 });
  await assert.rejects(trip(A, motoA, { start: 5050, end: 5200 }), /trip_odometer_overlap/);
  await assert.rejects(trip(A, motoA, { start: 4900, end: 5001 }), /trip_odometer_overlap/);
  await assert.rejects(trip(A, motoA, { start: 5020, end: 5030 }), /trip_odometer_overlap/);
  await assert.rejects(trip(A, motoA, { start: 5050, end: 5050 }), /trip_odometer_overlap/);
  await trip(A, motoA, { start: 5100, end: 5200 });   // touches the end
  await trip(A, motoA, { start: 4950, end: 5000 });   // touches the start
  await trip(A, motoA2, { start: 5050, end: 5150 });  // another motorcycle
});

test('edits are checked too, and a trip never conflicts with itself', async () => {
  const [t] = await trip(A, motoA, { start: 6000, end: 6100 });
  await as(A, () => q(`update trips set notes='x', end_odometer=6120 where id=$1`, [t.id]));
  const [o] = await trip(A, motoA, { start: 6200, end: 6300 });
  await assert.rejects(as(A, () => q(`update trips set end_odometer=6250 where id=$1`, [t.id])), /trip_odometer_overlap/);
  await assert.rejects(as(A, () => q(`update trips set start_odometer=6100 where id=$1`, [o.id])), /trip_odometer_overlap/);
  await as(A, () => q(`update trips set is_favorite=true where id=$1`, [o.id]));
});

test('route: array only, at most 2000 points, only for GPS-tracked trips', async () => {
  const pts = (n) => Array.from({ length: n }, (_, i) => ({ lat: 33 + i * 1e-5, lng: -7, t: i, seg: 0 }));
  await trip(A, motoA, { gps: true, route: pts(2000), start: 7000, end: 7010 });
  await assert.rejects(trip(A, motoA, { gps: true, route: pts(2001), start: 7010, end: 7020 }), /check constraint/);
  await assert.rejects(trip(A, motoA, { gps: false, route: pts(3), start: 7010, end: 7020 }), /trips_route_needs_gps/);
  await assert.rejects(as(A, () => q(`insert into trips (user_id, motorcycle_id, title, started_on, start_odometer, end_odometer, tracked_with_gps, route) values ($1,$2,'x','2026-06-01',7010,7020,true,'{"a":1}'::jsonb)`, [A, motoA])), /check constraint/);
});

test('ownership: private to the owner; cannot attach to another user\'s motorcycle', async () => {
  const [mine] = await trip(A, motoA, { start: 8000, end: 8050 });
  assert.equal((await as(B, () => q(`select 1 from trips where id=$1`, [mine.id]))).length, 0);
  assert.equal((await as(null, () => q(`select 1 from trips`))).length, 0);
  await assert.rejects(trip(B, motoA, { start: 8100, end: 8110 }), /foreign key/);
  await assert.rejects(trip(A, motoB, { start: 8100, end: 8110 }), /foreign key/);
  await as(B, () => q(`update trips set title='hack' where id=$1`, [mine.id]));
  await as(B, () => q(`delete from trips where id=$1`, [mine.id]));
  assert.equal((await q(`select title from trips where id=$1`, [mine.id]))[0].title, 'Trajet');
});

test('trips never create expenses (no invented costs); the odometer bump still happens', async () => {
  const before = (await q(`select count(*)::int c from expenses where user_id=$1`, [A]))[0].c;
  const [m] = await as(A, () => q(`insert into motorcycles (user_id, brand, model, current_mileage) values ($1,'Tmp','Bike',100) returning id`, [A]));
  const [t] = await trip(A, m.id, { start: 100, end: 450 });
  assert.equal((await q(`select 1 from expenses where source_id=$1`, [t.id])).length, 0);
  assert.equal((await q(`select count(*)::int c from expenses where user_id=$1`, [A]))[0].c, before);
  assert.equal((await q(`select current_mileage from motorcycles where id=$1`, [m.id]))[0].current_mileage, 450);
  await as(A, () => q(`delete from motorcycles where id=$1`, [m.id]));
  assert.equal((await q(`select 1 from trips where id=$1`, [t.id])).length, 0);
});
