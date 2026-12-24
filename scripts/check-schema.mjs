import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const adminId = '11111111-1111-4111-8111-111111111111';
const file = path => readFileSync(path, 'utf8');

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  `);
  // PGlite tidak menyediakan ekstensi pgcrypto; gen_random_uuid tersedia di inti PostgreSQL.
  await db.exec(file('supabase/migrations/202612240001_init_pmb.sql').replace('create extension if not exists pgcrypto;', ''));
  await db.exec(file('supabase/migrations/202612240002_admin_config.sql'));
  await db.exec(file('supabase/migrations/202612240003_reference_catalog.sql'));
  await db.exec(file('supabase/migrations/202612240004_admin_bulk_regular.sql'));

  const catalog = await db.query('select count(*)::int as count from public.programs');
  assert.equal(catalog.rows[0].count, 6);

  await db.query('insert into auth.users(id,raw_user_meta_data) values ($1,$2)', [adminId, { full_name: 'Admin Uji' }]);
  await db.query("update public.profiles set role = 'admin' where user_id = $1", [adminId]);
  await db.exec(`set test.uid = '${adminId}'`);

  const created = await db.query('select public.admin_create_config_version($1) as id', ['Versi Uji']);
  const versionId = created.rows[0].id;
  const components = [
    { code: 'registration', label: 'Biaya daftar', amount_idr: 250000, charge_at: 'registration', semester_multiplier: 0, sort_order: 1 },
    { code: 'first', label: 'Angsuran pertama', amount_idr: 1000000, charge_at: 'first_installment', semester_multiplier: 1, sort_order: 2 },
    { code: 'monthly', label: 'Biaya bulanan berikutnya', amount_idr: 500000, charge_at: 'later', semester_multiplier: 5, sort_order: 3 },
  ];
  const bulkVersion = await db.query('select public.admin_create_config_version($1) as id', ['Reguler massal uji']);
  const bulkId = bulkVersion.rows[0].id;
  const bulk = await db.query(
    'select public.admin_create_regular_offers_bulk($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) as count',
    [bulkId, 'IF', ['raport', 'utbk'], '', 'offline', 'self', 'semester',
      '2027-01-01', '2027-12-31', 'Uji jalur bersama', components],
  );
  assert.equal(bulk.rows[0].count, 2);
  const savedBulk = await db.query('select count(*)::int as count from public.offers where config_version_id = $1', [bulkId]);
  assert.equal(savedBulk.rows[0].count, 2);
  await assert.rejects(
    db.query('select public.admin_create_regular_offers_bulk($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
      [bulkId, 'IF', ['raport', 'kipk'], '', 'offline', 'self', 'semester',
        '2027-01-01', '2027-12-31', '', components]),
    /jalur yang tidak sesuai/,
  );
  const offer = await db.query(
    'select public.admin_create_offer($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) as id',
    [versionId, 'IF', 'raport', 'Skema Uji', 'offline', 'regular', 'none', 'self',
      'monthly', '2020-01-01', '2099-12-31', 'Hanya pengujian', components],
  );
  const offerId = offer.rows[0].id;
  const before = await db.query('select public.quote_pmb_offer($1) as quote', [offerId]);
  assert.equal(before.rows[0].quote, null, 'draft tidak boleh tampil ke publik');
  await db.query('select public.admin_publish_config_version($1)', [versionId]);
  const quoted = await db.query('select public.quote_pmb_offer($1) as quote', [offerId]);
  const quote = quoted.rows[0].quote;
  assert.equal(quote.registration_fee_idr, 250000);
  assert.equal(quote.first_installment_idr, 1000000);
  assert.equal(quote.first_semester_idr, 3500000);

  const requestId = '22222222-2222-4222-8222-222222222222';
  const args = [offerId, 'Calon Uji', '081234567890', 'Sekolah Uji', requestId,
    versionId, 250000, 1000000, 3500000];
  const sent = await db.query('select public.submit_pmb_application($1,$2,$3,$4,$5,$6,$7,$8,$9) as id', args);
  const repeated = await db.query('select public.submit_pmb_application($1,$2,$3,$4,$5,$6,$7,$8,$9) as id', args);
  assert.equal(repeated.rows[0].id, sent.rows[0].id, 'pengiriman ulang harus idempoten');
  await assert.rejects(
    db.query('select public.submit_pmb_application($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [offerId, 'Calon Uji', '081234567890', 'Sekolah Uji', '33333333-3333-4333-8333-333333333333',
        versionId, 1, 1000000, 3500000]),
    /Tarif berubah/,
  );
  const registration = await db.query(`
    select i.amount_idr, i.due_at = a.submitted_at + interval '7 days' as due_exact
    from public.invoices i join public.applications a on a.id = i.application_id
    where a.id = $1 and i.kind = 'registration'
  `, [sent.rows[0].id]);
  assert.equal(registration.rows[0].amount_idr, 250000);
  assert.equal(registration.rows[0].due_exact, true);

  await db.query('select public.accept_pmb_application($1,$2)', [sent.rows[0].id, 'Diterima untuk uji']);
  const first = await db.query(`
    select i.amount_idr, i.due_at = a.accepted_at + interval '30 days' as due_exact
    from public.invoices i join public.applications a on a.id = i.application_id
    where a.id = $1 and i.kind = 'first_installment'
  `, [sent.rows[0].id]);
  assert.equal(first.rows[0].amount_idr, 1000000);
  assert.equal(first.rows[0].due_exact, true);

  const invalid = await db.query('select public.admin_create_config_version($1) as id', ['KIPK S2 uji']);
  await db.query('select public.admin_create_offer($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)',
    [invalid.rows[0].id, 'MTI', 'raport', 'KIPK S2 uji', 'offline', 'regular', 'none', 'kipk',
      'monthly', '2020-01-01', '2099-12-31', '', components]);
  await assert.rejects(
    db.query('select public.admin_publish_config_version($1)', [invalid.rows[0].id]),
    /KIPK hanya untuk S1/,
  );

  await db.exec('reset test.uid');
  await assert.rejects(db.query('select public.admin_create_config_version($1)', ['Tanpa akses']), /Tidak berwenang/);

  console.log('Skema, peran admin, versi draft/terbit, aturan KIPK, kutipan, idempotensi, perubahan tarif, dan jatuh tempo: lulus.');
} finally {
  await db.close();
}

