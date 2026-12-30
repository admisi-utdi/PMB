-- Penetapan oleh Admin adalah verifikasi manual. Nominal tagihan tetap
-- kewajiban bersih calon. Voucher tidak menjadi uang masuk atau saldo tunai.
alter table public.tagihan drop constraint tagihan_metode_pelunasan_check,
 add constraint tagihan_metode_pelunasan_check check (
  metode_pelunasan in ('manual','va','pengalihan') or
  (metode_pelunasan='voucher_kip' and jenis='kuliah_pertama' and urutan=1
   and nominal=0 and pembayar='program' and status='lunas'
   and (rincian @> '[{"kode":"kip","persen_voucher":100}]'::jsonb) is true)
 );

-- Pisahkan rumus tarif 20261228150000 dari pemeriksaan akses. Migrasi berjalan
-- tanpa sesi Admin dan perlu membaca versi yang telah diarsipkan. Fungsi
-- baru hanya dapat dipakai internal. Pengecekan pemanggil lama tetap berlaku.
CREATE FUNCTION pmb_private.rincian_tarif_gelombang(p_konfigurasi uuid, p_prodi text, p_gelombang uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY INVOKER
 SET search_path TO ''
AS $function$
declare r public.pengaturan_prodi%rowtype;o public.tarif_gelombang_reguler%rowtype;
 g uuid;gel_nama text;gel_persen numeric:=0;j text;baris jsonb:='[]';jadwal jsonb:='[]';
 a record;n bigint;terbagi bigint:=0;potongan bigint:=0;bersih bigint:=0;awal bigint:=0;total bigint:=0;i int;
 sumber text:='tidak_ada';nama_potongan text:='Tanpa potongan';keterangan text:='';
begin
 select * into r from public.pengaturan_prodi where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi;
 if not found then return null; end if;
 g:=p_gelombang;
 if g is not null then
  select nama,potongan_ipi_persen into gel_nama,gel_persen from public.gelombang_pmb where id=g;
  select * into o from public.tarif_gelombang_reguler where gelombang_id=g and kode_prodi=p_prodi;
  if found then
   r.biaya_daftar:=coalesce(o.biaya_daftar,r.biaya_daftar);r.ipi:=coalesce(o.ipi,r.ipi);
   r.spp_tetap:=coalesce(o.spp_tetap,r.spp_tetap);r.tarif_sks:=coalesce(o.tarif_sks,r.tarif_sks);
   r.spp_bulanan:=coalesce(o.spp_bulanan,r.spp_bulanan);
  end if;
 end if;
 if r.ipi>0 then r.kemahasiswaan:=0; end if;
 select jenjang into j from public.program_studi where kode=p_prodi;
 if j='S1' then
  if r.potongan_jenis='tidak_ada' then
   potongan:=least(r.ipi,round(r.ipi*coalesce(gel_persen,0)/100)::bigint);
   if potongan>0 then
    sumber:='gelombang';nama_potongan:='Potongan '||gel_nama||' ('||gel_persen||'%)';
    keterangan:='Berlaku saat formulir dikirim pada '||gel_nama;
   end if;
  else
   potongan:=least(r.ipi,case r.potongan_jenis when 'persen' then round(r.ipi*r.potongan_nilai/100)::bigint when 'nominal' then r.potongan_nilai::bigint else 0 end);
   sumber:='prodi';nama_potongan:='Potongan khusus prodi '||p_prodi;
   keterangan:=r.potongan_keterangan;
  end if;
  bersih:=r.ipi-potongan;
  for a in select value,ordinality from jsonb_array_elements(r.angsuran_ipi) with ordinality loop
   n:=case when a.ordinality=jsonb_array_length(r.angsuran_ipi) then bersih-terbagi else round(bersih*(a.value->>'persen')::numeric/100)::bigint end;
   terbagi:=terbagi+n;
   jadwal:=jadwal||jsonb_build_array(jsonb_build_object('urut',a.ordinality,'persen',(a.value->>'persen')::numeric,'semester',(a.value->>'semester')::int,'nominal',n,'pertama',('ipi_'||a.ordinality)=any(r.tagihan_pertama)));
   if (a.value->>'semester')::int=1 then baris:=baris||jsonb_build_array(jsonb_build_object('kode','ipi_'||a.ordinality,'nama','IPI angsuran '||a.ordinality||' ('||(a.value->>'persen')||'%)','nominal',n,'pertama',('ipi_'||a.ordinality)=any(r.tagihan_pertama))); end if;
  end loop;
  baris:=baris||jsonb_build_array(jsonb_build_object('kode','spp_tetap','nama','SPP tetap','nominal',r.spp_tetap,'pertama','spp_tetap'=any(r.tagihan_pertama)),jsonb_build_object('kode','spp_variabel','nama','SPP variabel: '||r.sks_semester_1||' SKS × Rp'||r.tarif_sks,'nominal',r.tarif_sks*r.sks_semester_1,'pertama','spp_variabel'=any(r.tagihan_pertama)));
 else
  for i in 1..r.bulan_semester_1 loop baris:=baris||jsonb_build_array(jsonb_build_object('kode','bulan_'||i,'nama','SPP '||(array['Agustus','September','Oktober','November','Desember','Januari','Februari','Maret','April','Mei','Juni','Juli'])[((i-1)%12)+1],'nominal',r.spp_bulanan,'pertama',i<=3)); end loop;
 end if;
 if r.kemahasiswaan>0 then
  baris:=baris||jsonb_build_array(jsonb_build_object('kode','kemahasiswaan','nama','Dana kemahasiswaan','nominal',r.kemahasiswaan,'pertama',j='S2' or bersih=0 or 'ipi_1'=any(r.tagihan_pertama)));
 end if;
 select sum((value->>'nominal')::bigint),coalesce(sum((value->>'nominal')::bigint) filter(where (value->>'pertama')::boolean),0) into total,awal from jsonb_array_elements(baris);
 return jsonb_build_object(
  'kemahasiswaan',r.kemahasiswaan,'gelombang_id',g,'gelombang_nama',gel_nama,'gelombang_potongan_persen',coalesce(gel_persen,0),
  'pembayaran_bulanan',j='S2','biaya_daftar',r.biaya_daftar,'tagihan_pertama',awal,'semester_1',total,'rincian',baris,
  'jadwal_ipi',jadwal,'ipi_awal',r.ipi,'potongan_ipi',potongan,'potongan_umum_asli',potongan,
  'ipi_bersih',bersih,'potongan_sumber',sumber,'nama_potongan_umum',nama_potongan,
  'potongan_keterangan',keterangan,
  'proyeksi_studi',case when j='S2' then r.spp_bulanan*r.lama_bulan else null end
 );
end $function$
;
revoke all on function pmb_private.rincian_tarif_gelombang(uuid,text,uuid) from public,anon,authenticated;

create or replace function pmb_private.hitung_biaya_gelombang(p_konfigurasi uuid,p_prodi text,p_gelombang uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.konfigurasi_pmb where id=p_konfigurasi and (status='terbit' or public.admin_pmb())) then return null; end if;
 if p_gelombang is null and not public.admin_pmb() then return null; end if;
 return pmb_private.rincian_tarif_gelombang(p_konfigurasi,p_prodi,p_gelombang);
end $$;

-- Gunakan prodi akhir dan gelombang asli, termasuk jika Admin menetapkan
-- pilihan kedua. Bekukan acuan agar revisi tarif tidak mengubah riwayat.
create function pmb_private.rincian_voucher_kip(p_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
   'kode','kip','nama','Voucher KIP Kuliah (100%)','nominal',0,
   'persen_voucher',100,'nominal_voucher',h.tarif->'tagihan_pertama',
   'kode_prodi',p.kode_prodi,'gelombang_id',p.gelombang_id,
   'konfigurasi_id',p.konfigurasi_id,'gelombang',h.tarif->'gelombang_nama',
   'verifikasi','penetapan_admin','ditetapkan_pada',s.ditetapkan_pada
 )
 from public.pendaftaran p
 join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=p.id
 join public.gelombang_pmb g on g.id=p.gelombang_id and g.konfigurasi_id=p.konfigurasi_id
 cross join lateral (select pmb_private.rincian_tarif_gelombang(p.konfigurasi_id,p.kode_prodi,p.gelombang_id) tarif) h
 where p.id=p_id and p.hasil_pembiayaan='lolos' and p.mundur_pada is null and p.status<>'ditolak'
   and s.ditetapkan_pada is not null and s.mundur_pada is null and s.prodi_dicalonkan=p.kode_prodi
   and (h.tarif->>'tagihan_pertama')::bigint>0
$$;
revoke all on function pmb_private.rincian_voucher_kip(uuid) from public,anon,authenticated;

-- AFTER INSERT hanya berjalan untuk tagihan yang benar-benar baru.
-- Terima di PMB menjalankan ulang persiapan registrasi dengan ON CONFLICT DO NOTHING.
create function pmb_private.catat_voucher_kip() returns trigger
language plpgsql security invoker set search_path='' as $$
declare nilai jsonb;
begin
 if auth.uid() is null or public.admin_pmb() is not true then
  raise exception 'Hanya Admin aktif dapat memverifikasi voucher KIP';
 end if;
 nilai:=pmb_private.rincian_voucher_kip(new.pendaftaran_id);
 if nilai is null then
  raise exception 'Periksa tarif registrasi pertama prodi penetapan dan gelombang pendaftaran. Nominal voucher KIP belum tersedia.';
 end if;
 update public.tagihan set metode_pelunasan='voucher_kip',rincian=jsonb_build_array(nilai),
  divalidasi_pada=(nilai->>'ditetapkan_pada')::timestamptz where id=new.id;
 return new;
end $$;
revoke all on function pmb_private.catat_voucher_kip() from public,anon,authenticated;
create trigger catat_voucher_kip after insert on public.tagihan for each row
 when (new.aktif and new.jenis='kuliah_pertama' and new.urutan=1 and new.pembayar='program'
   and new.nominal=0 and new.status='lunas' and new.rincian @> '[{"kode":"kip"}]'::jsonb)
 execute function pmb_private.catat_voucher_kip();

-- Lengkapi metadata tagihan lama yang sudah diverifikasi melalui penetapan.
-- Jangan mengubah status, nominal, atau menerbitkan ulang surat untuk penerima lama.
with sumber as materialized (
 select t.id,pmb_private.rincian_voucher_kip(t.pendaftaran_id) nilai
 from public.tagihan t
 where t.aktif and t.jenis='kuliah_pertama' and t.urutan=1 and t.nominal=0
   and t.status='lunas' and t.pembayar='program' and t.metode_pelunasan is null
   and t.nomor_keuangan is null and t.dikirim_keuangan_pada is null
   and t.rincian @> '[{"kode":"kip"}]'::jsonb
)
update public.tagihan t set metode_pelunasan='voucher_kip',
 rincian=jsonb_set(t.rincian,'{0}',(t.rincian->0)||s.nilai),
 divalidasi_pada=coalesce(t.divalidasi_pada,(s.nilai->>'ditetapkan_pada')::timestamptz)
from sumber s where t.id=s.id and s.nilai is not null and t.rincian->0->>'kode'='kip';
