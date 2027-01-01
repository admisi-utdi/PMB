// Runs in an isolated Postgres instance. No production settings are written.
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sql = file => readFileSync('supabase/' + file, 'utf8');
const registry = readFileSync('config/themes.ts', 'utf8');
const themes = [...registry.matchAll(/\bid:\s*'([^']+)'/g)].map(m => m[1]);
assert.equal(new Set(themes).size, 12);
const db = new PGlite();
const config = async () => (await db.query('select * from public.tema_landing')).rows;
const valid = async entries => (await db.query(
  'select public.validasi_jadwal_tema_pmb($1::jsonb) as result', [JSON.stringify(entries)]
)).rows[0].result;
const annual = { tema:'akhir-tahun', mulai:'12-21', selesai:'01-03', tahunan:true };
const once = { tema:'crimson-candy', mulai:'2027-01-01', selesai:'2027-01-02', tahunan:false };

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function public.admin_pmb() returns boolean language sql as 'select false';
  `);
  await db.exec(sql('rebuild/005_tema_landing.sql'));
  await db.exec(sql('migrations/20261227151611_jadwal_tema_pmb.sql'));
  await db.exec(sql('migrations/20261228141312_heritage_clay_theme.sql'));
  await db.exec("update public.tema_landing set tema='akhir-tahun'");
  const before = await config();
  assert.equal(await valid([once]), false);
  await db.exec(sql('migrations/20270101145333_tema_pmb_crimson_aqua_burgundy.sql'));
  assert.deepEqual(await config(), before);

  for (const tema of themes) {
    const schedule = [{...annual,tema}, {...once,tema}];
    const saved = await db.query(
      'update public.tema_landing set tema=$1, jadwal=$2::jsonb returning tema',
      [tema,JSON.stringify(schedule)]
    );
    assert.equal(saved.rows[0].tema, tema);
    assert.equal((await db.query('select public.tema_tampilan_pmb() as active')).rows[0].active.tema, tema);
  }
  await db.exec("update public.tema_landing set tema='otomatis'");
  await assert.rejects(db.exec("update public.tema_landing set tema='unknown'"), /tema_landing_tema_check/);
  for (const item of [{tema:'otomatis'}, {tema:'unknown'}, {mulai:'2027-02-30'}, {selesai:'2026-12-31'}, {tahunan:'false'}]) {
    assert.equal(await valid([{...once,...item}]), false);
  }
  assert.equal(await valid(Array(50).fill(once)), true);
  assert.equal(await valid(Array(51).fill(once)), false);
  for (const [day, expected] of [['2026-12-31','akhir-tahun'],['2027-01-01',once.tema],['2027-01-03','akhir-tahun'],['2027-01-04','utdi']]) {
    const result = await db.query('select public.pilih_tema_terjadwal_pmb($1::jsonb,$2::date) as theme',
      [JSON.stringify([annual,once]),day]);
    assert.equal(result.rows[0].theme, expected);
  }
  console.log('PASS: 12 themes, saved settings, automatic selection, annual and dated schedules, invalid input');
} finally {
  await db.close();
}
