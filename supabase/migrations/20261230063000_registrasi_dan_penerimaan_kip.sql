-- Penetapan beasiswa melunasi registrasi Rp0. Penerimaan PMB tetap keputusan Admin.
create function pmb_private.siapkan_registrasi_kip(p_id uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare
 p public.pendaftaran%rowtype;
 s pmb_private.kip_seleksi_pmb%rowtype;
 asal public.paket_biaya_pmb%rowtype;
 tujuan uuid;
begin
 if auth.uid() is null or public.admin_pmb() is not true then
  raise exception 'Hanya Admin aktif dapat memproses penerima KIP' using errcode='42501';
 end if;
 select * into p from public.pendaftaran where id=p_id for update;
 if not found or p.mundur_pada is not null or p.status not in ('dikirim','diperiksa')
  or p.hasil_pembiayaan not in ('menunggu','lolos') or p.rincian_biaya ?| array['verifikasi_tarif_kip','individual']
  or exists(select 1 from public.penerbitan_nim_pmb where pendaftaran_id=p_id)
  then raise exception 'Pendaftaran sudah ditutup atau pembiayaan berubah. Muat ulang data KIP.'; end if;
 select * into s from pmb_private.kip_seleksi_pmb where pendaftaran_id=p_id for update;
 if not found or s.ditetapkan_pada is null or s.mundur_pada is not null or s.prodi_dicalonkan is distinct from p.kode_prodi
  or not exists(select 1 from public.data_kip_pendaftaran where pendaftaran_id=p_id)
  then raise exception 'Penetapan KIP belum sah atau prodi PMB berbeda.'; end if;
 select * into asal from public.paket_biaya_pmb where id=p.paket_biaya_id and konfigurasi_id=p.konfigurasi_id
  and kelompok='kip' and hasil=p.hasil_pembiayaan;
 if not found then raise exception 'Periksa paket KIP pendaftaran.'; end if;
 if exists(select 1 from public.tagihan_aktif_pmb t where t.pendaftaran_id=p_id and
   (t.jenis='ipi' and t.nominal>0 or t.jenis='kuliah_pertama' and
    (t.nominal<>0 or t.status<>'lunas' or t.pembayar<>'program' or t.urutan<>1 or t.nomor_keuangan is not null)))
  then raise exception 'Ada tagihan registrasi lain. Hubungi Keuangan sebelum melanjutkan.'; end if;

 if p.hasil_pembiayaan='menunggu' then
  -- Gunakan versi dan sumber tarif saat mendaftar, termasuk jika pilihan kedua ditetapkan.
  select b.id into tujuan from public.paket_biaya_pmb b
   where b.aktif and b.konfigurasi_id=p.konfigurasi_id and b.kode_prodi=asal.kode_prodi
    and b.kelompok='kip' and b.program=asal.program and b.hasil='lolos' and b.pembayar='program'
    and b.kelas=asal.kelas and b.jalur=asal.jalur and b.cara_kuliah=asal.cara_kuliah
    and (b.gelombang_id is null or b.gelombang_id=p.gelombang_id)
   order by (b.gelombang_id is not null) desc,b.id limit 1 for share;
  if tujuan is null then raise exception 'Paket KIP Lolos yang ditanggung program belum tersedia untuk prodi ini.'; end if;
  perform public.tetapkan_hasil_paket(p_id,'lolos',tujuan,'Sesuai penetapan penerima KIP. Registrasi Rp0 lunas ditanggung program.');
  select * into strict p from public.pendaftaran where id=p_id;
 end if;
 if (p.rincian_biaya->>'tagihan_pertama')::bigint is distinct from 0
  or not exists(select 1 from public.paket_biaya_pmb b where b.id=p.paket_biaya_id and b.pembayar='program'
   and b.hasil='lolos' and b.kelompok='kip' and b.biaya_daftar=0)
  then raise exception 'Periksa paket KIP Lolos. Registrasi harus Rp0 dan biaya daftar mengikuti pendaftaran awal.'; end if;
 insert into public.tagihan(pendaftaran_id,jenis,nominal,status,pembayar,jatuh_tempo,rincian)
 values(p_id,'kuliah_pertama',0,'lunas','program',s.ditetapkan_pada,
  jsonb_build_array(jsonb_build_object('kode','kip','nama','Registrasi ditanggung KIP Kuliah','nominal',0)))
 on conflict(pendaftaran_id,jenis,urutan) where aktif do nothing;
end $$;

create function pmb_private.registrasi_setelah_penetapan_kip() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 perform pmb_private.siapkan_registrasi_kip(new.pendaftaran_id);
 return new;
end $$;
revoke all on function pmb_private.siapkan_registrasi_kip(uuid),
 pmb_private.registrasi_setelah_penetapan_kip() from public,anon,authenticated;
create trigger registrasi_setelah_penetapan_kip after update of ditetapkan_pada on pmb_private.kip_seleksi_pmb
 for each row when(old.ditetapkan_pada is null and new.ditetapkan_pada is not null)
 execute function pmb_private.registrasi_setelah_penetapan_kip();

-- Pengaman juga berlaku jika petugas masuk lewat detail pendaftaran biasa.
create or replace function pmb_private.jaga_urutan_penerimaan_kip() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.data_kip_pendaftaran d where d.pendaftaran_id=new.id) then return new; end if;
 if new.hasil_pembiayaan='menunggu' then
  raise exception 'Selesaikan keputusan pembiayaan KIP sebelum menetapkan DITERIMA.';
 end if;
 if new.hasil_pembiayaan='lolos' and not exists(
  select 1 from pmb_private.kip_seleksi_pmb s where s.pendaftaran_id=new.id
   and s.ditetapkan_pada is not null and s.mundur_pada is null and s.prodi_dicalonkan=new.kode_prodi
 ) then raise exception 'Periksa penetapan dan program studi penerima di Kelola KIP.'; end if;
 if new.status='diterima' and old.status is distinct from new.status then
  if public.admin_pmb() is not true or auth.uid() is null then raise exception 'Penerimaan KIP hanya untuk Admin aktif' using errcode='42501'; end if;
  if new.mundur_pada is not null or not exists(select 1 from public.tagihan_aktif_pmb t where t.pendaftaran_id=new.id
   and t.jenis='kuliah_pertama' and t.urutan=1 and t.nominal=0 and t.pembayar='program' and t.status='lunas')
   then raise exception 'Lanjutkan penerimaan melalui Kelola KIP untuk memeriksa registrasi Rp0.'; end if;
 end if;
 return new;
end $$;

create function pmb_private.terima_kip_pmb(p_id uuid,p_revisi uuid,p_prodi text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.admin_pmb() is not true then
  raise exception 'Penerimaan KIP hanya untuk Admin aktif' using errcode='42501';
 end if;
 perform 1 from public.pendaftaran where id=p_id for update;
 perform 1 from pmb_private.kip_seleksi_pmb where pendaftaran_id=p_id and revisi=p_revisi
  and prodi_dicalonkan=p_prodi and ditetapkan_pada is not null and mundur_pada is null for update;
 if not found then raise exception 'Penetapan KIP berubah atau belum selesai. Muat ulang data calon.'; end if;
 -- Penetapan lama dilengkapi hanya saat dikonfirmasi Admin, tanpa mengulang seleksi.
 perform pmb_private.siapkan_registrasi_kip(p_id);
 perform public.proses_pendaftaran(p_id,'diterima','Diterima melalui Kelola KIP. Registrasi Rp0 ditanggung KIP Kuliah.');
end $$;
create function public.terima_kip_pmb(p_id uuid,p_revisi uuid,p_prodi text)
returns void language sql security invoker set search_path=''
return pmb_private.terima_kip_pmb(p_id,p_revisi,p_prodi);
revoke all on function pmb_private.terima_kip_pmb(uuid,uuid,text),public.terima_kip_pmb(uuid,uuid,text) from public,anon;
grant execute on function pmb_private.terima_kip_pmb(uuid,uuid,text),public.terima_kip_pmb(uuid,uuid,text) to authenticated;

-- Tambahkan status pada dua hasil baca Admin tanpa kueri terpisah per baris.
do $migrasi$
declare def text;
begin
 def:=pg_get_functiondef('pmb_private.daftar_prodi_kip(integer,text,integer,integer,text)'::regprocedure);
 if position('select c.id,c.nomor,coalesce(c.nama,k.nama)' in def)=0 then raise exception 'Definisi tabel KIP berubah'; end if;
 execute replace(def,'select c.id,c.nomor,coalesce(c.nama,k.nama)',
  'select c.id,c.status status_pmb,c.hasil_pembiayaan,c.nomor,coalesce(c.nama,k.nama)');
 def:=pg_get_functiondef('pmb_private.rekap_pencalonan_kip_pmb(integer)'::regprocedure);
 if position($asal$'id',c.id,$asal$ in def)=0 then raise exception 'Definisi rekap KIP berubah'; end if;
 execute replace(def,$asal$'id',c.id,$asal$,$baru$'id',c.id,'status_pmb',c.status,'hasil_pembiayaan',c.hasil_pembiayaan,
   'revisi',s.revisi,'nim',(select n.nim from public.penerbitan_nim_pmb n where n.pendaftaran_id=c.id and n.status_nim='berlaku'),$baru$);
end $migrasi$;
notify pgrst,'reload schema';
