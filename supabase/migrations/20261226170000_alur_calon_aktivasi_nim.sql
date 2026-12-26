-- Tagihan resmi hanya terlihat oleh calon yang sudah diterima.
drop policy if exists baca_tagihan on public.tagihan;
create policy baca_tagihan on public.tagihan for select to authenticated using (
 public.petugas_pmb() or exists (
  select 1 from public.pendaftaran p where p.id=pendaftaran_id
   and p.pengguna_id=(select auth.uid()) and public.calon_pmb_aktif() and p.status='diterima'
 )
);

-- Biaya daftar dan IPI yang disiapkan sejak pengiriman baru jatuh tempo
-- sesudah keputusan diterima, sehingga calon tidak mendapat tenggat yang kedaluwarsa.
create function public.mulai_tenggat_tagihan_setelah_diterima_pmb()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='diterima' and old.status is distinct from new.status then
  update public.tagihan set jatuh_tempo=greatest(jatuh_tempo,now()+interval '7 days')
   where pendaftaran_id=new.id and jenis in ('pendaftaran','ipi') and status='belum_bayar';
 end if;
 return new;
end $$;
create trigger mulai_tenggat_tagihan_setelah_diterima_pmb
 after update of status on public.pendaftaran for each row
 execute function public.mulai_tenggat_tagihan_setelah_diterima_pmb();
revoke all on function public.mulai_tenggat_tagihan_setelah_diterima_pmb() from public,anon,authenticated;

alter table public.penerbitan_nim_pmb add column if not exists diaktivasi_pada timestamptz;
drop policy if exists baca_penerbitan_nim_pmb on public.penerbitan_nim_pmb;
create policy baca_penerbitan_nim_pmb on public.penerbitan_nim_pmb
 for select to authenticated using (
  public.petugas_pmb() or (diaktivasi_pada is not null and exists (
   select 1 from public.pendaftaran p where p.id=pendaftaran_id
    and p.pengguna_id=(select auth.uid()) and public.calon_pmb_aktif()
  ))
 );

-- Status penerbitan boleh dilihat calon tanpa membocorkan nomor NIM.
create or replace function public.status_nim_pmb(p_pendaftaran uuid)
returns table(terbit boolean,aktif boolean,ada_pdf boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.petugas_pmb() and not exists (
  select 1 from public.pendaftaran p where p.id=p_pendaftaran
   and p.pengguna_id=auth.uid() and public.calon_pmb_aktif()
 ) then raise exception 'Pendaftaran tidak tersedia'; end if;
 return query select n.pendaftaran_id is not null,n.diaktivasi_pada is not null,n.id_drive is not null
 from (select 1) x left join public.penerbitan_nim_pmb n on n.pendaftaran_id=p_pendaftaran;
end $$;
revoke all on function public.status_nim_pmb(uuid) from public,anon;
grant execute on function public.status_nim_pmb(uuid) to authenticated;

create or replace function public.aktivasi_nim_pmb(p_pendaftaran uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_nim public.penerbitan_nim_pmb%rowtype;v_data public.registrasi_lanjutan%rowtype;
begin
 if not public.calon_pmb_aktif() or not exists (
  select 1 from public.pendaftaran where id=p_pendaftaran and pengguna_id=auth.uid() and status='diterima'
 ) then raise exception 'Pendaftaran belum dapat diaktivasi'; end if;
 select * into v_nim from public.penerbitan_nim_pmb where pendaftaran_id=p_pendaftaran for update;
 if not found or v_nim.id_drive is null then raise exception 'Bukti NIM belum diterbitkan petugas'; end if;
 if exists(select 1 from public.tagihan where pendaftaran_id=p_pendaftaran and jenis='kuliah_pertama'
  and pembayar='calon' and nominal>0 and status<>'lunas') then
  raise exception 'Pembayaran awal belum dikonfirmasi Keuangan'; end if;
 select * into v_data from public.registrasi_lanjutan where pendaftaran_id=p_pendaftaran;
 if not found or length(trim(v_data.nama_ayah))<2 or length(trim(v_data.nama_ibu))<2
  or length(trim(v_data.jenis_pendidikan))<2 or length(trim(v_data.nama_institusi))<2
  or length(trim(v_data.jurusan_atau_prodi))<2 then
  raise exception 'Lengkapi data orang tua dan riwayat pendidikan dahulu'; end if;
 update public.penerbitan_nim_pmb set diaktivasi_pada=coalesce(diaktivasi_pada,now())
  where pendaftaran_id=p_pendaftaran;
end $$;
revoke all on function public.aktivasi_nim_pmb(uuid) from public,anon;
grant execute on function public.aktivasi_nim_pmb(uuid) to authenticated;

-- Data tahap akhir baru dibuka setelah petugas menerbitkan NIM.
alter function public.simpan_registrasi_lanjutan(uuid,jsonb)
 rename to simpan_registrasi_lanjutan_sebelum_penerbitan_nim;
revoke all on function public.simpan_registrasi_lanjutan_sebelum_penerbitan_nim(uuid,jsonb)
 from public,anon,authenticated;
create function public.simpan_registrasi_lanjutan(p_pendaftaran uuid,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists (select 1 from public.penerbitan_nim_pmb where pendaftaran_id=p_pendaftaran and id_drive is not null) then
  raise exception 'Data registrasi dibuka setelah petugas menerbitkan NIM'; end if;
 perform public.simpan_registrasi_lanjutan_sebelum_penerbitan_nim(p_pendaftaran,p_data);
end $$;
revoke all on function public.simpan_registrasi_lanjutan(uuid,jsonb) from public,anon;
grant execute on function public.simpan_registrasi_lanjutan(uuid,jsonb) to authenticated;
