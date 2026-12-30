-- Sesudah penetapan, kuota mengikuti prodi final dan tagihan ditanggung KIP.
-- Koreksi umum hanya boleh menyentuh biodata. Proses penetapan sendiri
-- masih perlu mengganti paket menunggu ke lolos, termasuk untuk data lama.
create function pmb_private.jaga_koreksi_penetapan_kip() returns trigger
language plpgsql security invoker set search_path='' as $$
declare c record; k pmb_private.kip_portal_pmb%rowtype;
begin
 if not exists(select 1 from pmb_private.kip_seleksi_pmb s
   where s.pendaftaran_id=old.id and s.ditetapkan_pada is not null) then
  return new;
 end if;
 if (new.kode_prodi,new.konfigurasi_id,new.gelombang_id,new.cara_kuliah,new.dasar_seleksi,new.sks_anvullen)
    is distinct from
    (old.kode_prodi,old.konfigurasi_id,old.gelombang_id,old.cara_kuliah,old.dasar_seleksi,old.sks_anvullen)
    or ((new.paket_biaya_id,new.rincian_biaya,new.hasil_pembiayaan)
     is distinct from (old.paket_biaya_id,old.rincian_biaya,old.hasil_pembiayaan)
     and not (old.hasil_pembiayaan='menunggu' and new.hasil_pembiayaan='lolos'
       and (new.rincian_biaya->>'tagihan_pertama')::bigint is not distinct from 0
       and exists(select 1 from public.paket_biaya_pmb b where b.id=new.paket_biaya_id
         and b.kelompok='kip' and b.pembayar='program' and b.hasil='lolos'))) then
  raise exception 'Prodi, paket, dan biaya penerima KIP terkunci setelah penetapan. Koreksi umum hanya untuk biodata.';
 end if;
 if new.status='diterima' and old.status is distinct from new.status then
  -- Satu pemeriksaan untuk RPC Kelola KIP dan keputusan dari detail PMB.
  -- Pilihan asli tetap berurutan meskipun penetapan memakai pilihan kedua.
  select a.tahun,a.nik,coalesce(d.kode_prodi_1,a.kode_prodi) awal,a.kode_prodi_2 kedua
   into strict c from pmb_private.kip_calon_terdaftar a
   join public.data_kip_pendaftaran d on d.pendaftaran_id=a.id where a.id=old.id;
  select * into k from pmb_private.kip_portal_pmb where (tahun,nik)=(c.tahun,c.nik) for share;
  if not found or (select count(*) from pmb_private.kip_calon_terdaftar x
     where (x.tahun,x.nik)=(c.tahun,c.nik) and x.mundur_pada is null)<>1
    or pmb_private.status_prodi_kip(c.awal,c.kedua,pmb_private.kode_web_kip(k.prodi_1),
      pmb_private.kode_web_kip(k.prodi_2),k.tinjau_prodi)<>'cocok'
    or new.kode_prodi not in (c.awal,c.kedua) then
   raise exception 'Tinjau ulang NIK dan pilihan prodi Web KIP di Kelola KIP sebelum menerima calon di PMB.';
  end if;
 end if;
 return new;
end $$;
revoke all on function pmb_private.jaga_koreksi_penetapan_kip() from public,anon,authenticated;
create trigger jaga_koreksi_penetapan_kip
 before update of status,kode_prodi,konfigurasi_id,gelombang_id,cara_kuliah,dasar_seleksi,
  sks_anvullen,paket_biaya_id,rincian_biaya,hasil_pembiayaan on public.pendaftaran
 for each row when (old.hasil_pembiayaan in ('menunggu','lolos'))
 execute function pmb_private.jaga_koreksi_penetapan_kip();

-- Admin dapat memeriksa impor terbaru sebelum penerimaan PMB. Hanya urutan
-- dan pilihan cadangan yang boleh berubah, prodi penetapan tetap sama.
create function pmb_private.tinjau_penetapan_kip(p_id uuid,p_revisi uuid,p_nomor_kip text,
 p_pmb text[],p_web text[],p_tujuan text)
returns void language plpgsql security definer set search_path='' as $$
declare c record; k pmb_private.kip_portal_pmb%rowtype; awal text; w1 text; w2 text;
begin
 if auth.uid() is null or public.admin_pmb() is not true then
  raise exception 'Tinjauan penetapan KIP hanya untuk Admin aktif' using errcode='42501';
 end if;
 perform 1 from public.pendaftaran p where p.id=p_id and p.mundur_pada is null
  and p.status in ('dikirim','diperiksa') and p.hasil_pembiayaan in ('menunggu','lolos')
  and not (p.rincian_biaya ? 'verifikasi_tarif_kip') and p.kode_prodi=p_tujuan for update;
 if not found or exists(select 1 from public.penerbitan_nim_pmb where pendaftaran_id=p_id) then
  raise exception 'Prodi final berbeda atau pendaftaran sudah ditutup untuk tinjauan penetapan KIP.';
 end if;
 select * into strict c from pmb_private.kip_calon_terdaftar where id=p_id;
 perform pg_advisory_xact_lock(183405,c.tahun);
 select * into k from pmb_private.kip_portal_pmb where (tahun,nik)=(c.tahun,c.nik) for update;
 if not found or k.nomor_kip is distinct from p_nomor_kip or
   (select count(*) from pmb_private.kip_calon_terdaftar x
    where (x.tahun,x.nik)=(c.tahun,c.nik) and x.mundur_pada is null)<>1 then
  raise exception 'Cocokkan satu NIK dengan Web KIP untuk tahun yang sama.';
 end if;
 perform 1 from pmb_private.kip_seleksi_pmb where pendaftaran_id=p_id and revisi=p_revisi
  and ditetapkan_pada is not null and mundur_pada is null and prodi_dicalonkan=p_tujuan for update;
 if not found then raise exception 'Penetapan KIP berubah. Muat ulang data calon.'; end if;
 select coalesce(kode_prodi_1,c.kode_prodi) into strict awal
  from public.data_kip_pendaftaran where pendaftaran_id=p_id for update;
 w1:=pmb_private.kode_web_kip(k.prodi_1);
 w2:=pmb_private.kode_web_kip(k.prodi_2);
 if p_web is distinct from array[w1,w2] or p_pmb is distinct from array[awal,c.kode_prodi_2] then
  raise exception 'Data prodi berubah. Muat ulang dan periksa kembali.';
 end if;
 if pmb_private.status_prodi_kip(awal,c.kode_prodi_2,w1,w2,k.tinjau_prodi)<>'berbeda'
   or p_tujuan not in (w1,w2) then
  raise exception 'Periksa dua pilihan Web KIP. Prodi penetapan harus tetap tercantum.';
 end if;
 update public.data_kip_pendaftaran set kode_prodi_1=w1,kode_prodi_2=w2 where pendaftaran_id=p_id;
 update pmb_private.kip_portal_pmb set tinjau_prodi=false where (tahun,nik)=(c.tahun,c.nik);
 update pmb_private.kip_seleksi_pmb set revisi=gen_random_uuid() where pendaftaran_id=p_id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,petugas_id,catatan)
 values(p_id,c.status,auth.uid(),format('Tinjauan Admin setelah penetapan KIP. Pilihan %s dan %s menjadi %s dan %s. Prodi penetapan tetap %s.',
  awal,c.kode_prodi_2,w1,w2,p_tujuan));
end $$;
create function public.tinjau_penetapan_kip_pmb(p_id uuid,p_revisi uuid,p_nomor_kip text,
 p_pmb text[],p_web text[],p_tujuan text)
returns void language sql security invoker set search_path=''
return pmb_private.tinjau_penetapan_kip(p_id,p_revisi,p_nomor_kip,p_pmb,p_web,p_tujuan);
revoke all on function pmb_private.tinjau_penetapan_kip(uuid,uuid,text,text[],text[],text),
 public.tinjau_penetapan_kip_pmb(uuid,uuid,text,text[],text[],text) from public,anon;
grant execute on function pmb_private.tinjau_penetapan_kip(uuid,uuid,text,text[],text[],text),
 public.tinjau_penetapan_kip_pmb(uuid,uuid,text,text[],text[],text) to authenticated;
notify pgrst,'reload schema';
