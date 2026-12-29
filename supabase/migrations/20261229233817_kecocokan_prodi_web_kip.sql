-- Sumber prodi adalah dua pilihan berurutan di Web KIP. Pilihan pertama
-- disimpan terpisah ketika prodi akhir mahasiswa adalah pilihan kedua.
alter table public.data_kip_pendaftaran add column kode_prodi_1 text references public.program_studi(kode);
alter table pmb_private.kip_portal_pmb add column tinjau_prodi boolean not null default false;

create function pmb_private.kode_web_kip(teks text) returns text
language sql stable strict set search_path='' as $$
 with input as (select regexp_replace(lower(teks),'[^a-z0-9]','','g') label),
 daftar as (
  select kode,lower(kode) k,regexp_replace(lower(nama),'[^a-z0-9]','','g') n
  from public.program_studi where jenjang='S1'
 )
 select case when count(*)=1 then min(kode) end
 from daftar,input where label<>'' and label in (k,n,'s1'||k,'s1'||n,n||'s1',k||'s1')
$$;

-- Perubahan ejaan dan Desil tidak memerlukan konfirmasi baru.
create function pmb_private.tandai_perubahan_prodi_kip() returns trigger
language plpgsql set search_path='' as $$
begin
 if (new.prodi_1,new.prodi_2) is distinct from (old.prodi_1,old.prodi_2)
    and ((old.prodi_1 is not null and pmb_private.kode_web_kip(old.prodi_1) is distinct from pmb_private.kode_web_kip(new.prodi_1))
      or (old.prodi_2 is not null and pmb_private.kode_web_kip(old.prodi_2) is distinct from pmb_private.kode_web_kip(new.prodi_2))) then
  new.tinjau_prodi:=true;
 end if;
 return new;
end $$;
create trigger tinjau_perubahan_prodi before update of prodi_1,prodi_2 on pmb_private.kip_portal_pmb
 for each row execute function pmb_private.tandai_perubahan_prodi_kip();

create function pmb_private.status_prodi_kip(pmb1 text,pmb2 text,web1 text,web2 text,tinjau boolean)
returns text language sql immutable set search_path='' as $$
 select case when web1 is null or web2 is null or web1=web2 then 'periksa'
  when tinjau or (pmb1,pmb2) is distinct from (web1,web2) then 'berbeda'
  else 'cocok' end
$$;
revoke all on function pmb_private.kode_web_kip(text),pmb_private.tandai_perubahan_prodi_kip(),
 pmb_private.status_prodi_kip(text,text,text,text,boolean) from public,anon,authenticated;

-- Kedua halaman dibaca dari satu snapshot, dengan urutan dan paginasi masing-masing.
create function pmb_private.daftar_prodi_kip(p_tahun integer,p_cari text,p_offset_pmb integer,p_offset_impor integer,p_filter text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare hasil jsonb;
begin
 if auth.uid() is null or public.admin_pmb() is not true then raise exception 'Pencocokan KIP hanya untuk Admin aktif'; end if;
 with calon as (
  select c.*,count(*) over w jumlah,count(*) filter(where c.mundur_pada is null) over w aktif
  from pmb_private.kip_calon_terdaftar c where c.tahun=p_tahun
  window w as (partition by c.nik)
 ), portal as materialized (
  select k.*,pmb_private.kode_web_kip(prodi_1) web1,pmb_private.kode_web_kip(prodi_2) web2
  from pmb_private.kip_portal_pmb k where tahun=p_tahun
 ), pasangan as (
  select c.id,c.nomor,coalesce(c.nama,k.nama) nama,coalesce(c.nik,k.nik) nik,
   coalesce(d.kode_prodi_1,c.kode_prodi) kode_prodi,c.kode_prodi_2,
   k.web1,k.web2,k.tinjau_prodi,
   case when k.nik is null or c.id is null then 'belum'
    else pmb_private.status_prodi_kip(coalesce(d.kode_prodi_1,c.kode_prodi),c.kode_prodi_2,k.web1,k.web2,k.tinjau_prodi) end status_prodi,
   k.nomor_kip,k.desil,k.kartu_kip,k.prodi_1,k.prodi_2,n.nim,
   c.mundur_pada is not null pmb_mundur,
   c.hasil_pembiayaan='menunggu' and not (p.rincian_biaya ? 'verifikasi_tarif_kip') and c.status in ('dikirim','diperiksa') bisa_dicalonkan,
   case when c.id is null and exists(select 1 from calon d where d.nik=k.nik) then 'periksa'
    when c.id is null then 'belum_pmb' when k.nik is not null then 'cocok'
    when c.aktif>1 and exists(select 1 from portal d where d.nik=c.nik) then 'periksa'
    else 'belum' end status_portal
  from calon c full join portal k on c.nik=k.nik and
   (c.jumlah=1 or (c.aktif=1 and c.mundur_pada is null))
  left join public.data_kip_pendaftaran d on d.pendaftaran_id=c.id
  left join public.pendaftaran p on p.id=c.id
  left join public.penerbitan_nim_pmb n on n.pendaftaran_id=c.id and n.status_nim='berlaku'
  where strpos(lower(concat_ws(' ',c.nomor,c.nama,k.nama,c.nik,k.nik,k.nomor_kip,k.kartu_kip,n.nim)),
    lower(left(trim(coalesce(p_cari,'')),100)))>0
 ), halaman as (
  (select * from pasangan where id is not null and (p_filter='semua' or status_prodi=p_filter) order by nomor desc,id limit 16 offset greatest(0,p_offset_pmb))
  union all
  (select * from pasangan where id is null order by nama nulls last,nik limit 16 offset greatest(0,p_offset_impor))
 ), baris as (
  select h.*,coalesce(s.jenis_kip,a.jenis_kip) jenis_kip,coalesce(s.nilai_tpa,a.nilai_tpa) nilai_tpa,
   coalesce(s.jadwal_wawancara,a.jadwal_wawancara) jadwal_wawancara,
   coalesce(s.hasil_wawancara,a.hasil_wawancara,'belum') hasil_wawancara,coalesce(s.catatan,a.catatan) catatan,
   coalesce(s.revisi,a.revisi) revisi,s.prodi_dicalonkan,s.dicalonkan_pada,s.ditetapkan_pada,s.mundur_pada,
   case when s.dicalonkan_pada is not null and s.ditetapkan_pada is null then pmb_private.berkas_kip_siap(h.id) else false end berkas_siap
  from halaman h left join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=h.id
  left join pmb_private.kip_penilaian_portal a on (a.tahun,a.nik)=(p_tahun,h.nik) and h.id is null
 )
 select jsonb_build_object(
  'pmb',coalesce(jsonb_agg(to_jsonb(b) order by nomor desc,id) filter(where id is not null),'[]'::jsonb),
  'impor',coalesce(jsonb_agg(to_jsonb(b) order by nama nulls last,nik) filter(where id is null),'[]'::jsonb))
 into hasil from baris b;
 return hasil;
end $$;

-- Signature lama tetap berjalan selama peluncuran aplikasi.
create or replace function public.daftar_pencocokan_kip_pmb(p_tahun integer,p_cari text default '',
 p_offset_pmb integer default 0,p_offset_impor integer default 0)
returns jsonb language sql stable security invoker set search_path=''
return pmb_private.daftar_prodi_kip(p_tahun,p_cari,p_offset_pmb,p_offset_impor,'semua');
create function public.daftar_pencocokan_kip_pmb(p_tahun integer,p_cari text,p_offset_pmb integer,p_offset_impor integer,p_filter text)
returns jsonb language sql stable security invoker set search_path=''
return pmb_private.daftar_prodi_kip(p_tahun,p_cari,p_offset_pmb,p_offset_impor,p_filter);
revoke all on function pmb_private.daftar_prodi_kip(integer,text,integer,integer,text),
 public.daftar_pencocokan_kip_pmb(integer,text,integer,integer,text) from public,anon;
grant execute on function pmb_private.daftar_prodi_kip(integer,text,integer,integer,text),
 public.daftar_pencocokan_kip_pmb(integer,text,integer,integer,text) to authenticated;

-- Hanya memperbarui referensi paket. Tidak menghitung ulang nominal dan tidak
-- mengubah tagihan. Jika paket prodi tujuan belum dibuka, gunakan tarif KIP asal.
create function pmb_private.pindah_prodi_kip(p_id uuid,p_kode text)
returns void language plpgsql set search_path='' as $$
declare p public.pendaftaran%rowtype; asal public.paket_biaya_pmb%rowtype; tujuan public.paket_biaya_pmb%rowtype;
begin
 select * into strict p from public.pendaftaran where id=p_id for update;
 if p.kode_prodi=p_kode then return; end if;
 select * into asal from public.paket_biaya_pmb where id=p.paket_biaya_id and kelompok='kip'
  and hasil='menunggu' and konfigurasi_id=p.konfigurasi_id;
 if not found then raise exception 'Periksa paket asal KIP calon sebelum mengubah prodi'; end if;
 select * into tujuan from public.paket_biaya_pmb b where b.konfigurasi_id=p.konfigurasi_id
  and b.kode_prodi=p_kode and b.kelompok='kip' and b.program=asal.program and b.hasil='menunggu'
  and b.kelas=asal.kelas and b.jalur=asal.jalur and b.cara_kuliah=asal.cara_kuliah and b.aktif
  and (b.gelombang_id is null or b.gelombang_id=p.gelombang_id)
  order by (b.gelombang_id is not null) desc,b.id limit 1;
 if not found then tujuan:=asal; end if;
 update public.pendaftaran set kode_prodi=p_kode,paket_biaya_id=tujuan.id,
  rincian_biaya=rincian_biaya||jsonb_build_object('paket_id',tujuan.id,'nama_paket',tujuan.nama,
   'prodi_tarif_kip',tujuan.kode_prodi) where id=p_id;
end $$;

-- Berlaku juga untuk RPC versi lama. Memeriksa ulang tepat saat pencalonan
-- maupun penetapan, bukan saat menyimpan nilai atau catatan biasa.
create function pmb_private.jaga_pilihan_web_kip() returns trigger
language plpgsql set search_path='' as $$
declare c record; k pmb_private.kip_portal_pmb%rowtype;
begin
 if new.dicalonkan_pada is null then return new; end if;
 if tg_op='UPDATE' and (new.dicalonkan_pada,new.ditetapkan_pada,new.prodi_dicalonkan)
  is not distinct from (old.dicalonkan_pada,old.ditetapkan_pada,old.prodi_dicalonkan) then return new; end if;
 select * into strict c from pmb_private.kip_calon_terdaftar where id=new.pendaftaran_id;
 select * into k from pmb_private.kip_portal_pmb where tahun=c.tahun and nik=c.nik for share;
 if not found or pmb_private.status_prodi_kip(c.kode_prodi,c.kode_prodi_2,
   pmb_private.kode_web_kip(k.prodi_1),pmb_private.kode_web_kip(k.prodi_2),k.tinjau_prodi)<>'cocok'
  or new.prodi_dicalonkan is null or new.prodi_dicalonkan not in (c.kode_prodi,c.kode_prodi_2)
  or exists(select 1 from public.pendaftaran p where p.id=c.id and p.rincian_biaya ? 'verifikasi_tarif_kip')
  then raise exception 'Periksa dan sesuaikan kedua pilihan prodi dengan Web KIP terlebih dahulu'; end if;
 if new.ditetapkan_pada is not null and new.prodi_dicalonkan<>c.kode_prodi then
  update public.data_kip_pendaftaran set kode_prodi_1=c.kode_prodi where pendaftaran_id=c.id;
  perform pmb_private.pindah_prodi_kip(c.id,new.prodi_dicalonkan);
  insert into public.riwayat_pendaftaran(pendaftaran_id,status,petugas_id,catatan)
   values(c.id,c.status,auth.uid(),format('Prodi akhir sesuai penetapan KIP. %s → %s (pilihan kedua).',c.kode_prodi,new.prodi_dicalonkan));
 end if;
 return new;
end $$;
revoke all on function pmb_private.pindah_prodi_kip(uuid,text),pmb_private.jaga_pilihan_web_kip() from public,anon,authenticated;
create trigger jaga_pilihan_web_kip before insert or update of dicalonkan_pada,ditetapkan_pada,prodi_dicalonkan
 on pmb_private.kip_seleksi_pmb for each row execute function pmb_private.jaga_pilihan_web_kip();

create function pmb_private.sesuaikan_prodi_kip(p_id uuid,p_revisi uuid,p_nomor_kip text,p_pmb text[],p_web text[],p_tujuan text)
returns void language plpgsql security definer set search_path='' as $$
declare c record; k pmb_private.kip_portal_pmb%rowtype; s pmb_private.kip_seleksi_pmb%rowtype;
 w1 text; w2 text; keadaan text;
begin
 if auth.uid() is null or public.admin_pmb() is not true then raise exception 'Hanya Admin aktif dapat menyesuaikan prodi KIP'; end if;
 perform 1 from public.pendaftaran p where p.id=p_id and p.mundur_pada is null and p.status in ('dikirim','diperiksa')
  and p.hasil_pembiayaan='menunggu' and not (p.rincian_biaya ? 'verifikasi_tarif_kip') for update;
 if not found or exists(select 1 from public.penerbitan_nim_pmb where pendaftaran_id=p_id and status_nim='berlaku')
  then raise exception 'Pendaftaran sudah ditutup untuk koreksi prodi KIP'; end if;
 select * into c from pmb_private.kip_calon_terdaftar where id=p_id;
 if not found or c.nik is null then raise exception 'Data PMB untuk KIP tidak ditemukan'; end if;
 perform pg_advisory_xact_lock(183405,c.tahun);
 select * into k from pmb_private.kip_portal_pmb where tahun=c.tahun and nik=c.nik for update;
 if not found or k.nomor_kip is distinct from p_nomor_kip or
    (select count(*) from pmb_private.kip_calon_terdaftar x where (x.tahun,x.nik)=(c.tahun,c.nik) and x.mundur_pada is null)<>1
  then raise exception 'Cocokkan satu NIK dengan Web KIP untuk tahun yang sama'; end if;
 select * into s from pmb_private.kip_seleksi_pmb where pendaftaran_id=p_id for update;
 if s.ditetapkan_pada is not null or s.mundur_pada is not null then raise exception 'Pencalonan telah ditutup'; end if;
 w1:=pmb_private.kode_web_kip(k.prodi_1); w2:=pmb_private.kode_web_kip(k.prodi_2);
 if s.revisi is distinct from p_revisi or p_web is distinct from array[w1,w2]
   or p_pmb is distinct from array[c.kode_prodi,c.kode_prodi_2] then
  raise exception 'Data prodi atau seleksi berubah. Muat ulang dan periksa kembali'; end if;
 keadaan:=pmb_private.status_prodi_kip(c.kode_prodi,c.kode_prodi_2,w1,w2,k.tinjau_prodi);
 if keadaan='periksa' then raise exception 'Dua pilihan prodi Web KIP harus dikenali dan berbeda'; end if;
 if keadaan='cocok' then raise exception 'Pilihan prodi sudah sesuai'; end if;
 if s.dicalonkan_pada is not null then
  if p_tujuan is null or p_tujuan not in (w1,w2) then raise exception 'Tinjau kembali prodi pencalonan sesuai Web KIP'; end if;
 elsif p_tujuan is not null then raise exception 'Lakukan pencalonan melalui penilaian KIP'; end if;
 perform pmb_private.pindah_prodi_kip(p_id,w1);
 update public.data_kip_pendaftaran set kode_prodi_2=w2 where pendaftaran_id=p_id;
 update pmb_private.kip_portal_pmb set tinjau_prodi=false where tahun=c.tahun and nik=c.nik;
 update pmb_private.kip_seleksi_pmb set revisi=gen_random_uuid(),prodi_dicalonkan=p_tujuan where pendaftaran_id=p_id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,petugas_id,catatan)
 values(p_id,c.status,auth.uid(),format('Penyesuaian prodi dengan Web KIP. Pilihan 1 %s → %s, pilihan 2 %s → %s.',
  c.kode_prodi,w1,c.kode_prodi_2,w2)||case when p_tujuan is null then ''
   else format(' Tinjauan pencalonan %s → %s.',s.prodi_dicalonkan,p_tujuan) end);
end $$;
create function public.sesuaikan_prodi_kip_pmb(p_id uuid,p_revisi uuid,p_nomor_kip text,p_pmb text[],p_web text[],p_tujuan text)
returns void language sql security invoker set search_path=''
return pmb_private.sesuaikan_prodi_kip(p_id,p_revisi,p_nomor_kip,p_pmb,p_web,p_tujuan);
revoke all on function pmb_private.sesuaikan_prodi_kip(uuid,uuid,text,text[],text[],text),
 public.sesuaikan_prodi_kip_pmb(uuid,uuid,text,text[],text[],text) from public,anon;
grant execute on function pmb_private.sesuaikan_prodi_kip(uuid,uuid,text,text[],text[],text),
 public.sesuaikan_prodi_kip_pmb(uuid,uuid,text,text[],text[],text) to authenticated;

-- Membatasi paket hasil pada sumber tarif yang dipilih server saat koreksi.
-- Paket lain dan Mandiri normal tetap memakai prodi pendaftaran.
CREATE OR REPLACE FUNCTION public.tetapkan_hasil_paket(p_pendaftaran uuid, p_hasil text, p_paket_tujuan uuid, p_catatan text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.pendaftaran%rowtype;asal public.paket_biaya_pmb%rowtype;tujuan public.paket_biaya_pmb%rowtype;h jsonb;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 if p_hasil not in ('lolos','tidak_lolos') or length(trim(coalesce(p_catatan,'')))<5 then raise exception 'Hasil dan catatan diperlukan'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran for update;
 if not found or p.hasil_pembiayaan<>'menunggu' then raise exception 'Pendaftaran tidak menunggu hasil'; end if;
 select * into asal from public.paket_biaya_pmb where id=p.paket_biaya_id;
 if p.mundur_pada is not null or p.status='ditolak' or p.rincian_biaya ? 'verifikasi_tarif_kip' then raise exception 'Keputusan awal sudah ditutup'; end if;
 if asal.kelompok='kip' and p_hasil='tidak_lolos' then
  if exists (select 1 from public.tagihan_aktif_pmb where pendaftaran_id=p.id and jenis='kuliah_pertama') then raise exception 'Periksa tagihan yang sudah terbit'; end if;
  update public.pendaftaran set rincian_biaya=rincian_biaya||jsonb_build_object('verifikasi_tarif_kip','menunggu') where id=p.id;
  insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'KIP tidak lolos. Menunggu verifikasi tarif oleh admin. '||trim(p_catatan),auth.uid());
  return;
 end if;
 select * into tujuan from public.paket_biaya_pmb where id=p_paket_tujuan and aktif and konfigurasi_id=p.konfigurasi_id and kode_prodi=case when asal.kelompok='kip' and p.rincian_biaya->>'prodi_tarif_kip'=asal.kode_prodi
  then asal.kode_prodi else p.kode_prodi end and program=asal.program and hasil=p_hasil and kelompok=asal.kelompok and kelas=asal.kelas and (gelombang_id is null or gelombang_id=p.gelombang_id);
 if not found then raise exception 'Paket hasil tidak cocok'; end if;
 if exists(select 1 from public.tagihan_aktif_pmb where pendaftaran_id=p.id and jenis='kuliah_pertama') then raise exception 'Tagihan kuliah sudah dibuat; perlu penyesuaian Keuangan'; end if;
 h:=public.hitung_paket_biaya_pmb(tujuan.id,p.sks_anvullen);
 if h is null then raise exception 'Paket hasil tidak aktif'; end if;
 if asal.kelompok='kip' then h:=h||jsonb_build_object('biaya_daftar',p.rincian_biaya->'biaya_daftar'); end if;
 update public.pendaftaran set paket_biaya_id=tujuan.id,hasil_pembiayaan=p_hasil,rincian_biaya=h where id=p.id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'Hasil '||asal.program||': '||p_hasil||'. '||trim(p_catatan),auth.uid());
 if p.status='diterima' then perform public.terbitkan_tagihan_awal_paket(p.id); end if;
end $function$;

create or replace function public.verifikasi_tarif_kip(p_pendaftaran uuid,p_tarif text,p_catatan text) returns void
language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype; asal public.paket_biaya_pmb%rowtype; tujuan uuid; harga jsonb; nominal bigint;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin dapat menetapkan tarif setelah hasil KIP'; end if;
 if p_tarif is null or p_tarif not in ('subsidi','normal') or length(trim(coalesce(p_catatan,'')))<5 then raise exception 'Pilih tarif dan isi catatan verifikasi'; end if;
 select * into strict p from public.pendaftaran where id=p_pendaftaran for update;
 select * into strict asal from public.paket_biaya_pmb where id=p.paket_biaya_id and kelompok='kip';
 if p.mundur_pada is not null or p.hasil_pembiayaan<>'menunggu' or p.rincian_biaya->>'verifikasi_tarif_kip' is distinct from 'menunggu' or p.status not in ('dikirim','diperiksa','diterima') then raise exception 'Tidak ada verifikasi tarif KIP yang menunggu'; end if;
 if exists(select 1 from public.tagihan_aktif_pmb where pendaftaran_id=p.id and jenis in ('kuliah_pertama','ipi')) then raise exception 'Tagihan sudah terbit. Perlu penyesuaian Keuangan.'; end if;
 if p_tarif='subsidi' then
  select id into tujuan from public.paket_biaya_pmb s where s.konfigurasi_id=p.konfigurasi_id and s.kode_prodi=case when p.rincian_biaya->>'prodi_tarif_kip'=asal.kode_prodi
   then asal.kode_prodi else p.kode_prodi end and s.program=asal.program and s.kelompok='kip' and s.kelas=asal.kelas and s.aktif and s.hasil='tidak_lolos' and s.biaya_berkala=500000 and s.satuan_berkala='bulan' and s.pembayar='calon' and (s.gelombang_id is null or s.gelombang_id=p.gelombang_id)
  order by (s.gelombang_id is not null) desc,s.id fetch first 1 row only;
  if tujuan is null then raise exception 'Belum tersedia paket subsidi aktif Rp500.000 per bulan untuk prodi dan gelombang ini'; end if;
  harga:=public.hitung_paket_biaya_pmb(tujuan,p.sks_anvullen);
 else
  if asal.kelas<>'reguler' or asal.jalur<>'non_rpl' or not exists(select 1 from public.program_studi where kode=p.kode_prodi and jenjang='S1') then raise exception 'Tarif dasar Mandiri hanya tersedia untuk S1 Non-RPL pagi'; end if;
  harga:=pmb_private.hitung_biaya_gelombang(p.konfigurasi_id,p.kode_prodi,p.gelombang_id);
 end if;
 if harga is null or harga->>'tagihan_pertama' is null then raise exception 'Tarif tidak tersedia untuk prodi dan gelombang pendaftaran'; end if;
 harga:=harga||jsonb_build_object('gelombang_id',p.gelombang_id,'verifikasi_tarif_kip',p_tarif,'biaya_daftar',p.rincian_biaya->'biaya_daftar');
 update public.pendaftaran set paket_biaya_id=tujuan,hasil_pembiayaan='tidak_lolos',rincian_biaya=harga where id=p.id;
 update public.data_awal_pendaftaran set pembiayaan_diminati='Mandiri' where pendaftaran_id=p.id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'Tarif setelah verifikasi KIP: '||case p_tarif when 'subsidi' then 'Rp500.000/bulan' else 'Mandiri normal' end||'. '||trim(p_catatan),auth.uid());
 if p.status='diterima' then
  if tujuan is not null then perform public.terbitkan_tagihan_awal_paket(p.id);
  else
   nominal:=(harga->>'tagihan_pertama')::bigint;
   if nominal>0 then insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian) values(p.id,'kuliah_pertama',nominal,public.batas_tagihan_pertama_pmb(p.konfigurasi_id,p.diterima_pada,false),harga->'rincian'); end if;
  end if;
 end if;
end $$;

notify pgrst,'reload schema';
