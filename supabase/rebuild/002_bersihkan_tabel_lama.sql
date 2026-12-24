-- Jalankan setelah aplikasi versi 2 aktif dan berhasil membuka admin.
-- Salinan data lama disimpan di schema privat, lalu tabel aplikasi lama di public dihapus.
-- Tidak menghapus akun Auth, Storage, atau tabel versi 2.
begin;
do $$ begin
 if to_regclass('public.pengguna') is null or to_regclass('public.pendaftaran') is null
 then raise exception 'Skema baru belum tersedia'; end if;
 if not exists(select 1 from public.pengguna where peran='admin')
 then raise exception 'Admin baru belum tersedia'; end if;
end $$;
create schema arsip_pmb_sebelum_v2;
revoke all on schema arsip_pmb_sebelum_v2 from public,anon,authenticated;
do $$ declare nama text; begin
 foreach nama in array array['application_status_events','applications','config_versions','invoices','offer_fee_components','offers','pathways','payment_events','pmb_flat_tariff_references','pmb_flat_tariffs','pmb_matrix_extra_options','pmb_rpl_tariff_references','pmb_rpl_tariffs','profiles','programs','regular_matrix_options','regular_matrix_tariffs','regular_tariff_references','waves'] loop
  if to_regclass('public.'||nama) is not null then
   execute format('create table arsip_pmb_sebelum_v2.%I as table public.%I',nama,nama);
   execute format('revoke all on arsip_pmb_sebelum_v2.%I from public,anon,authenticated',nama);
  end if;
 end loop;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
do $$ declare r record; begin
 for r in select p.oid::regprocedure as identitas from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=any(array['accept_pmb_application','admin_clone_published_version','admin_create_config_version','admin_create_offer','admin_create_regular_offers_bulk','admin_delete_draft_offer','admin_generate_regular_matrix_offers','admin_publish_config_version','admin_save_pmb_flat_tariffs','admin_save_pmb_rpl_tariffs','admin_save_regular_matrix_tariffs','admin_set_ipi_installment_schedule','admin_set_pmb_matrix_extra_option','admin_set_regular_installment_policy','admin_set_regular_matrix_option','create_applicant_profile','guard_regular_matrix_publish','is_pmb_admin','is_pmb_staff','pmb_first_bill_amount','pmb_ipi_semester_amount','pmb_legacy_ipi_installments','pmb_regular_fee_breakdown','quote_pmb_offer','review_pmb_application','submit_pmb_application']) loop
  execute 'drop function if exists '||r.identitas||' cascade';
 end loop;
end $$;
do $$ declare nama text; begin
 foreach nama in array array['application_status_events','applications','config_versions','invoices','offer_fee_components','offers','pathways','payment_events','pmb_flat_tariff_references','pmb_flat_tariffs','pmb_matrix_extra_options','pmb_rpl_tariff_references','pmb_rpl_tariffs','profiles','programs','regular_matrix_options','regular_matrix_tariffs','regular_tariff_references','waves'] loop
  execute format('drop table if exists public.%I cascade',nama);
 end loop;
end $$;
commit;
