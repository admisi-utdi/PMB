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
  await db.exec(file('supabase/migrations/202612240005_regular_matrix.sql'));
  await db.exec(file('supabase/migrations/202612240006_pmb_matrix_comparison.sql'));
  await db.exec(file('supabase/migrations/202612240007_admission_taxonomy.sql'));
  await db.exec(file('supabase/migrations/202612240008_regular_installment_formula.sql'));
  await db.exec(file('supabase/migrations/202612240009_ipi_installment_schedule.sql'));
  await db.exec(file('supabase/migrations/202612240010_first_bill_components.sql'));

  const catalog = await db.query('select count(*)::int as count from public.programs');
  assert.equal(catalog.rows[0].count, 6);

  await db.query('insert into auth.users(id,raw_user_meta_data) values ($1,$2)', [adminId, { full_name: 'Admin Uji' }]);
  await db.query("update public.profiles set role = 'admin' where user_id = $1", [adminId]);
  await db.exec(`set test.uid = '${adminId}'`);

  const created = await db.query('select public.admin_create_config_version($1) as id', ['Versi Uji']);
  const versionId = created.rows[0].id;
  const taxonomyVersion = await db.query('select public.admin_create_config_version($1) as id', ['Taksonomi uji']);
  const taxonomyId = taxonomyVersion.rows[0].id;
  await db.query('select public.admin_set_regular_matrix_option($1,$2,$3,$4,true)', [taxonomyId,'IF','pathway','tka']);
  await assert.rejects(
    db.query('select public.admin_set_regular_matrix_option($1,$2,$3,$4,true)', [taxonomyId,'IF','pathway','kemitraan']),
    /Opsi matriks Reguler tidak valid/,
  );
  await db.query('select public.admin_set_pmb_matrix_extra_option($1,$2,$3,$4,true)', [taxonomyId,'IF','admission_channel','partnership']);
  await db.query('select public.admin_set_pmb_matrix_extra_option($1,$2,$3,$4,true)', [taxonomyId,'IF','funding','kipk']);
  assert.equal((await db.query("select count(*)::int as count from public.pmb_matrix_extra_options where config_version_id=$1 and enabled and dimension in ('admission_channel','funding')", [taxonomyId])).rows[0].count, 2);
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
  const matrixVersion = await db.query('select public.admin_create_config_version($1) as id', ['Matriks Reguler uji']);
  const matrixId = matrixVersion.rows[0].id;
  for (const [dimension, key] of [['pathway','raport'],['pathway','utbk'],['learning_mode','offline'],['payment_mode','semester']]) {
    await db.query('select public.admin_set_regular_matrix_option($1,$2,$3,$4,true)', [matrixId,'IF',dimension,key]);
  }
  await assert.rejects(db.query('select public.admin_generate_regular_matrix_offers($1)', [matrixId]), /Aktifkan skema Non-RPL/);
  await db.query('select public.admin_set_pmb_matrix_extra_option($1,$2,$3,$4,true)', [matrixId,'IF','admission_scheme','non_rpl']);
  await db.query('select public.admin_set_pmb_matrix_extra_option($1,$2,$3,$4,true)', [matrixId,'IF','funding','self']);
  await assert.rejects(db.query('select public.admin_generate_regular_matrix_offers($1)', [matrixId]), /Aktifkan kelas Reguler/);
  await db.query('select public.admin_set_pmb_matrix_extra_option($1,$2,$3,$4,true)', [matrixId,'IF','class_type','regular']);
  await db.query('select public.admin_set_pmb_matrix_extra_option($1,$2,$3,$4,true)', [matrixId,'IF','rpl_variant','internal']);
  const rplRate = [{ program_id:'IF', registration_fee_idr:350000, student_fee_idr:1000000,
    spp_monthly_idr:1200000, anvulen_internal_per_sks_idr:25000,
    anvulen_external_per_sks_idr:50000, starts_on:null, ends_on:null, requirements:'Uji RPL' }];
  await db.query('select public.admin_save_pmb_rpl_tariffs($1,$2)', [matrixId,rplRate]);
  const flatRate = [{ program_id:'MTI', category:'s2', monthly_idr:2000000,
    assumed_months:18, estimated_total_idr:36000000, starts_on:null, ends_on:null, terms:'Uji S2' }];
  await db.query('select public.admin_save_pmb_flat_tariffs($1,$2)', [matrixId,flatRate]);
  assert.equal((await db.query('select count(*)::int as count from public.pmb_rpl_tariffs where config_version_id=$1', [matrixId])).rows[0].count, 1);
  await assert.rejects(db.query('select public.admin_generate_regular_matrix_offers($1)', [matrixId]), /Tarif atau kebijakan tagihan belum lengkap/);
  const matrixRow = [{ program_id:'IF', learning_mode:'offline', payment_mode:'semester',
    ipi_total_idr:15000000, spp_fixed_idr:2000000, spp_variable_per_sks_idr:200000,
    assumed_sks:18, registration_fee_idr:250000,
    starts_on:'2020-01-01', ends_on:'2099-12-31', terms:'Uji matriks' }];
  await db.query('select public.admin_save_regular_matrix_tariffs($1,$2)', [matrixId,matrixRow]);
  const calculated = await db.query('select first_installment_idr,first_semester_total_idr from public.regular_matrix_tariffs where config_version_id=$1', [matrixId]);
  assert.equal(Number(calculated.rows[0].first_installment_idr), 5750000);
  assert.equal(Number(calculated.rows[0].first_semester_total_idr), 13100000);
  const generated = await db.query('select public.admin_generate_regular_matrix_offers($1) as count', [matrixId]);
  assert.equal(generated.rows[0].count, 2);
  const generatedOffers = await db.query("select count(*)::int as count from public.offers where config_version_id=$1 and source='regular_matrix'", [matrixId]);
  assert.equal(generatedOffers.rows[0].count, 2);
  await db.query('select public.admin_set_regular_matrix_option($1,$2,$3,$4,false)', [matrixId,'IF','pathway','utbk']);
  await assert.rejects(db.query('select public.admin_publish_config_version($1)', [matrixId]), /Matriks Reguler berubah/);
  const regenerated = await db.query('select public.admin_generate_regular_matrix_offers($1) as count', [matrixId]);
  assert.equal(regenerated.rows[0].count, 1);
  const matrixOffer = await db.query("select id from public.offers where config_version_id=$1 and source='regular_matrix'", [matrixId]);
  assert.equal((await db.query('select public.quote_pmb_offer($1) as quote', [matrixOffer.rows[0].id])).rows[0].quote, null);
  await db.query('select public.admin_publish_config_version($1)', [matrixId]);
  assert.equal((await db.query('select public.quote_pmb_offer($1) as quote', [matrixOffer.rows[0].id])).rows[0].quote.first_semester_idr, 13100000);
  const publishedBreakdown = (await db.query('select public.quote_pmb_offer($1) as quote', [matrixOffer.rows[0].id])).rows[0].quote.breakdown;
  assert.equal(publishedBreakdown.reduce((total,item)=>total+item.amount_idr,0), 13100000);
  assert.equal(publishedBreakdown.filter(item=>item.charge_at==='first_installment').reduce((total,item)=>total+item.amount_idr,0), 5750000);
  const clonedMatrix = await db.query('select public.admin_clone_published_version($1) as id', ['Salinan matriks uji']);
  const cloneId = clonedMatrix.rows[0].id;
  assert.equal((await db.query('select count(*)::int as count from public.regular_matrix_options where config_version_id=$1', [cloneId])).rows[0].count, 4);
  assert.equal((await db.query('select count(*)::int as count from public.pmb_matrix_extra_options where config_version_id=$1', [cloneId])).rows[0].count, 4);
  assert.equal((await db.query('select count(*)::int as count from public.pmb_rpl_tariffs where config_version_id=$1', [cloneId])).rows[0].count, 1);
  assert.equal((await db.query('select count(*)::int as count from public.pmb_flat_tariffs where config_version_id=$1', [cloneId])).rows[0].count, 1);
  const unequalSchedule = [{percent:30,semester:1},{percent:20,semester:1},{percent:10,semester:2},{percent:40,semester:2}];
  await db.query('select public.admin_set_ipi_installment_schedule($1,$2)', [cloneId,unequalSchedule]);
  const future = await db.query('select first_installment_idr,first_semester_total_idr from public.regular_matrix_tariffs where config_version_id=$1', [cloneId]);
  assert.equal(Number(future.rows[0].first_installment_idr), 6500000);
  assert.equal(Number(future.rows[0].first_semester_total_idr), 13100000);
  await db.query('select public.admin_save_regular_matrix_tariffs($1,$2)', [cloneId,[{...matrixRow[0],first_bill_components:['ipi_first','spp_variable']}]]);
  const changedFirstBill = await db.query('select first_installment_idr,first_semester_total_idr from public.regular_matrix_tariffs where config_version_id=$1', [cloneId]);
  assert.equal(Number(changedFirstBill.rows[0].first_installment_idr), 8100000);
  assert.equal(Number(changedFirstBill.rows[0].first_semester_total_idr), 13100000);
  await assert.rejects(db.query('select public.admin_save_regular_matrix_tariffs($1,$2)', [cloneId,[{...matrixRow[0],first_bill_components:[]}]]), /Pilih komponen tagihan pertama/);
  assert.deepEqual((await db.query('select ipi_installments from public.config_versions where id=$1', [cloneId])).rows[0].ipi_installments,unequalSchedule);
  await assert.rejects(db.query('select public.admin_set_ipi_installment_schedule($1,$2)', [cloneId,[{percent:30,semester:1},{percent:60,semester:2}]]), /total persentase harus 100/);
  assert.equal((await db.query('select count(*)::int as count from public.offers where config_version_id=$1', [cloneId])).rows[0].count, 0);
  await assert.rejects(db.query('select public.admin_publish_config_version($1)', [cloneId]), /Versi belum memiliki skema aktif/);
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

  console.log('Skema, matriks Reguler, revisi draft, peran admin, kutipan, idempotensi, dan jatuh tempo: lulus.');
} finally {
  await db.close();
}
