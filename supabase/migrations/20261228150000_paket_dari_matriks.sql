-- Matriks adalah sumber identitas paket. Tidak mengubah data rancangan/terbit.
alter table public.paket_biaya_pmb drop constraint paket_biaya_pmb_kelompok_check;
alter table public.paket_biaya_pmb add constraint paket_biaya_pmb_kelompok_check check(kelompok in ('rpl','karyawan','kerjasama','kip','mandiri'));
alter table public.paket_biaya_pmb drop constraint paket_biaya_pmb_satuan_berkala_check;
alter table public.paket_biaya_pmb add constraint paket_biaya_pmb_satuan_berkala_check check(satuan_berkala in ('bulan','semester','tahun','sekali'));
CREATE OR REPLACE FUNCTION pmb_private.simpan_paket_biaya_matriks_internal(p_data jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid;k uuid;g uuid;prodi text;kel text;ipi_n bigint;jal text;kat text;v_jenjang text;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 k:=(p_data->>'konfigurasi_id')::uuid;g:=nullif(p_data->>'gelombang_id','')::uuid;prodi:=p_data->>'kode_prodi';kel:=p_data->>'kelompok';jal:=p_data->>'jalur';kat:=nullif(p_data->>'kategori_rpl','');ipi_n:=(p_data->>'ipi')::bigint;
 if not exists(select 1 from public.konfigurasi_pmb where id=k and status='rancangan') then raise exception 'Paket hanya diubah pada rancangan'; end if;
 if g is not null and not exists(select 1 from public.gelombang_pmb where id=g and konfigurasi_id=k) then raise exception 'Gelombang paket tidak cocok'; end if;
 select ps.jenjang into v_jenjang from public.program_studi ps where ps.kode=prodi;
 if v_jenjang is null then raise exception 'Program studi tidak dikenal'; end if;
 if jal='rpl' and (ipi_n<>0 or kat is null) then raise exception 'RPL harus tanpa IPI dan memilih asal pendidikan'; end if;
 if v_jenjang='S2' and p_data->>'kelas'<>'reguler' then raise exception 'S2 tidak menggunakan pilihan kelas'; end if;
 if (p_data->>'kelas'='karyawan' or v_jenjang='S2') and ipi_n<>0 then raise exception 'SPP bulanan tidak memakai IPI'; end if;
 if ipi_n>0 then p_data:=jsonb_set(p_data,'{kemahasiswaan}','0'::jsonb); end if;
 if (p_data->>'tunggu_hasil')::boolean and (p_data->>'ipi_saat_daftar')::boolean then raise exception 'IPI tidak ditagih sebelum hasil program ditetapkan'; end if;
 v:=nullif(p_data->>'id','')::uuid;
 if v is null then
  insert into public.paket_biaya_pmb(konfigurasi_id,gelombang_id,kode_prodi,nama,kelompok,program,hasil,jalur,kategori_rpl,kelas,cara_kuliah,sumber_pembiayaan,pembayar,biaya_daftar,ipi,kemahasiswaan,anvullen_per_sks,biaya_berkala,satuan_berkala,bulan_awal,ipi_saat_daftar,tunggu_hasil,syarat,aktif)
  values(k,g,prodi,trim(p_data->>'nama'),kel,coalesce(p_data->>'program',''),p_data->>'hasil',jal,kat,p_data->>'kelas',p_data->>'cara_kuliah',p_data->>'sumber_pembiayaan',p_data->>'pembayar',(p_data->>'biaya_daftar')::bigint,ipi_n,(p_data->>'kemahasiswaan')::bigint,(p_data->>'anvullen_per_sks')::bigint,(p_data->>'biaya_berkala')::bigint,p_data->>'satuan_berkala',coalesce((p_data->>'bulan_awal')::integer,3),(p_data->>'ipi_saat_daftar')::boolean,(p_data->>'tunggu_hasil')::boolean,coalesce(p_data->>'syarat',''),(p_data->>'aktif')::boolean) returning id into v;
 else
  update public.paket_biaya_pmb set gelombang_id=g,nama=trim(p_data->>'nama'),program=coalesce(p_data->>'program',''),hasil=p_data->>'hasil',kelas=p_data->>'kelas',cara_kuliah=p_data->>'cara_kuliah',sumber_pembiayaan=p_data->>'sumber_pembiayaan',pembayar=p_data->>'pembayar',biaya_daftar=(p_data->>'biaya_daftar')::bigint,ipi=ipi_n,kemahasiswaan=(p_data->>'kemahasiswaan')::bigint,anvullen_per_sks=(p_data->>'anvullen_per_sks')::bigint,biaya_berkala=(p_data->>'biaya_berkala')::bigint,satuan_berkala=p_data->>'satuan_berkala',bulan_awal=coalesce((p_data->>'bulan_awal')::integer,3),ipi_saat_daftar=(p_data->>'ipi_saat_daftar')::boolean,tunggu_hasil=(p_data->>'tunggu_hasil')::boolean,syarat=coalesce(p_data->>'syarat',''),aktif=(p_data->>'aktif')::boolean
  where id=v and konfigurasi_id=k and kode_prodi=prodi and kelompok=kel and jalur=jal and kategori_rpl is not distinct from kat;
  if not found then raise exception 'Paket tidak ditemukan atau jenisnya berubah'; end if;
 end if;
 return v;
end $function$
;
revoke all on function pmb_private.simpan_paket_biaya_matriks_internal(jsonb) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.matriks_pilihan_pmb(p_gelombang uuid)
 RETURNS TABLE(kode text, jalur text, kelas text, dana text, asal text, bayar text, paket_id uuid, kunci text, buka boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 with g as (select * from public.gelombang_pmb where id=p_gelombang),
 pilihan as (
   select pp.kode_prodi, 'non_rpl'::text jalur, case when ps.jenjang='S2' then '-' else 'reguler' end kelas,
     'mandiri'::text dana, '-'::text asal, b.bayar, null::uuid paket_id
   from g join public.pengaturan_prodi pp on pp.konfigurasi_id=g.konfigurasi_id and pp.dibuka
   join public.program_studi ps on ps.kode=pp.kode_prodi
   join public.konfigurasi_pmb k on k.id=g.konfigurasi_id
   cross join lateral unnest(case when ps.jenjang='S2' then array['bulanan','semesteran','lunas']
                                 else array['semesteran'] end) b(bayar)
   where ps.jenjang='S2' or k.semester_masuk<>'genap'
   union all
   select p.kode_prodi, p.jalur, case when ps.jenjang='S2' then '-' else p.kelas end,
     case p.kelompok when 'kip' then 'kip' when 'kerjasama' then 'kerjasama' else 'mandiri' end,
     coalesce(p.kategori_rpl,'-'), case when p.kelompok='kip' then 'hasil'
       when p.satuan_berkala='bulan' then 'bulanan' when p.satuan_berkala='sekali' then 'lunas' when p.satuan_berkala='tahun' then 'tahunan' else 'semesteran' end, p.id
   from g join public.paket_biaya_pmb p on p.konfigurasi_id=g.konfigurasi_id and (p.gelombang_id is null or p.gelombang_id=g.id)
   join public.program_studi ps on ps.kode=p.kode_prodi
   where p.aktif and (p.hasil='menunggu' or (p.kelompok<>'kip' and p.hasil='langsung'))
 ), keyed as (select p.*,concat_ws('|',p.kode_prodi,p.jalur,p.kelas,p.dana,p.asal,p.bayar) k from pilihan p)
 select a.*,not (a.k=any(g.kombinasi_tutup)) from keyed a cross join g
$function$
;
CREATE OR REPLACE FUNCTION public.hitung_paket_biaya_pmb(p_paket uuid, p_sks integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.paket_biaya_pmb%rowtype;k public.konfigurasi_pmb%rowtype;ipi_n bigint;anv bigint;awal bigint;baris jsonb:='[]';gel uuid;v_bulan integer;
begin
 select * into s from public.paket_biaya_pmb where id=p_paket and aktif;
 if not found then return null; end if;
 select * into k from public.konfigurasi_pmb where id=s.konfigurasi_id and (status='terbit' or public.admin_pmb());
 if not found then return null; end if;
 if exists(select 1 from public.program_studi ps where ps.kode=s.kode_prodi and ps.jenjang='S1')
    and s.jalur='rpl' and s.ipi<>0 then return null; end if;
 if s.kelas='karyawan' and s.ipi<>0 then return null; end if;
 if exists(select 1 from public.program_studi ps where ps.kode=s.kode_prodi and ps.jenjang='S2')
    and s.ipi<>0 then return null; end if;
 gel:=public.gelombang_aktif_pmb(k.id);
 if not public.petugas_pmb() and (gel is null or (s.gelombang_id is not null and s.gelombang_id<>gel)) then return null; end if;
 if s.jalur='rpl' and p_sks is not null and p_sks not between 0 and 60 then raise exception 'SKS Anvullen di luar batas'; end if;
 if s.ipi>0 then s.kemahasiswaan:=0; end if;
 ipi_n:=s.ipi;anv:=s.anvullen_per_sks*coalesce(p_sks,0);
 baris:=jsonb_build_array(jsonb_build_object('kode','ipi','nama','IPI sekali bayar','nominal',ipi_n),jsonb_build_object('kode','kemahasiswaan','nama','Dana kemahasiswaan','nominal',s.kemahasiswaan),jsonb_build_object('kode','anvullen','nama','Anvullen '||coalesce(p_sks::text,'?')||' SKS × Rp'||s.anvullen_per_sks,'nominal',case when p_sks is null and s.jalur='rpl' then null else anv end),jsonb_build_object('kode','berkala_1','nama',case when s.satuan_berkala='bulan' then 'SPP Agustus' when s.satuan_berkala='sekali' then 'SPP sekaligus sampai lulus' else 'SPP per '||s.satuan_berkala end,'nominal',s.biaya_berkala));
 if s.satuan_berkala='bulan' and s.biaya_berkala>0 then
  for v_bulan in 2..s.bulan_awal loop
   baris:=baris||jsonb_build_array(jsonb_build_object('kode','berkala_'||v_bulan,'nama','SPP '||(array['Agustus','September','Oktober','November','Desember','Januari','Februari','Maret','April','Mei','Juni','Juli'])[((v_bulan-1)%12)+1],'nominal',s.biaya_berkala));
  end loop;
 end if;
 if s.kemahasiswaan=0 then select jsonb_agg(a order by n) into baris from jsonb_array_elements(baris) with ordinality t(a,n) where a->>'kode'<>'kemahasiswaan'; end if;
 awal:=ipi_n+s.kemahasiswaan+anv+s.biaya_berkala*(case when s.satuan_berkala='bulan' then s.bulan_awal else 1 end);
 return jsonb_build_object('paket_id',s.id,'gelombang_id',gel,'nama_paket',s.nama,'kelompok',s.kelompok,'program',s.program,'hasil',s.hasil,'jalur',s.jalur,'kategori_rpl',s.kategori_rpl,'kelas',s.kelas,'cara_kuliah',s.cara_kuliah,'pembayar',s.pembayar,'biaya_daftar',s.biaya_daftar,'ipi_awal',ipi_n,'ipi_bersih',ipi_n,'potongan_ipi',0,'kemahasiswaan',s.kemahasiswaan,'anvullen_per_sks',s.anvullen_per_sks,'sks_anvullen',p_sks,'biaya_berkala',s.biaya_berkala,'satuan_berkala',s.satuan_berkala,'bulan_awal',s.bulan_awal,'tagihan_pertama',case when p_sks is null and s.jalur='rpl' then null else awal end,'rincian',baris,'menunggu_asesmen',s.jalur='rpl' and p_sks is null,'menunggu_hasil',s.tunggu_hasil);
end $function$
;
CREATE OR REPLACE FUNCTION public.terbitkan_tagihan_berkala_paket(p_pendaftaran uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.pendaftaran%rowtype;s public.paket_biaya_pmb%rowtype;k public.konfigurasi_pmb%rowtype;urut int;v uuid;tempo timestamptz;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran for update;
 if p.rincian_biaya ? 'individual' then raise exception 'Gunakan tagihan periode skema individual'; end if;
 if not found or p.status<>'diterima' or p.paket_biaya_id is null then raise exception 'Pendaftaran belum diterima'; end if;
 select * into s from public.paket_biaya_pmb where id=p.paket_biaya_id;
 if s.satuan_berkala='sekali' then raise exception 'Paket Sekaligus tidak memiliki tagihan SPP berkala'; end if;
 if p.hasil_pembiayaan='menunggu' or s.biaya_berkala=0 then raise exception 'Belum ada tagihan berkala untuk paket ini'; end if;
 if not exists(select 1 from public.tagihan where pendaftaran_id=p.id and jenis='kuliah_pertama') then raise exception 'Terbitkan tagihan pertama dahulu'; end if;
 select * into k from public.konfigurasi_pmb where id=p.konfigurasi_id;
 select greatest(coalesce(max(urutan),1),case when s.satuan_berkala='bulan' then coalesce((p.rincian_biaya->>'bulan_awal')::integer,s.bulan_awal) else 1 end)+1 into urut from public.tagihan where pendaftaran_id=p.id and jenis='berkala';
 tempo:=case when s.satuan_berkala='bulan' then (make_timestamptz(extract(year from k.selesai)::int,8,1,0,0,0,'Asia/Jakarta')+make_interval(months=>urut)) - interval '1 second' else p.diterima_pada+case s.satuan_berkala when 'semester' then make_interval(months=>6*(urut-1)) else make_interval(years=>urut-1) end+interval '30 days' end;
 if tempo>now()+interval '35 days' then raise exception 'Periode tagihan berikutnya belum mendekati jatuh tempo'; end if;
 insert into public.tagihan(pendaftaran_id,jenis,urutan,nominal,jatuh_tempo,rincian,pembayar)
 values(p.id,'berkala',urut,s.biaya_berkala,tempo,jsonb_build_array(jsonb_build_object('kode','berkala_'||urut,'nama',case when s.satuan_berkala='bulan' then 'SPP '||(array['Agustus','September','Oktober','November','Desember','Januari','Februari','Maret','April','Mei','Juni','Juli'])[((urut-1)%12)+1] else 'SPP periode '||urut end,'nominal',s.biaya_berkala)),s.pembayar) returning id into v;
 return v;
end $function$
;
CREATE OR REPLACE FUNCTION pmb_private.hitung_biaya_gelombang(p_konfigurasi uuid, p_prodi text, p_gelombang uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.pengaturan_prodi%rowtype;o public.tarif_gelombang_reguler%rowtype;
 g uuid;gel_nama text;gel_persen numeric:=0;j text;baris jsonb:='[]';jadwal jsonb:='[]';
 a record;n bigint;terbagi bigint:=0;potongan bigint:=0;bersih bigint:=0;awal bigint:=0;total bigint:=0;i int;
 sumber text:='tidak_ada';nama_potongan text:='Tanpa potongan';keterangan text:='';
begin
 select * into r from public.pengaturan_prodi where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi;
 if not found or not exists(select 1 from public.konfigurasi_pmb where id=p_konfigurasi and (status='terbit' or public.admin_pmb())) then return null; end if;
 g:=p_gelombang;
 if g is null and not public.admin_pmb() then return null; end if;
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
CREATE OR REPLACE FUNCTION pmb_private.kirim_pendaftaran_paket(p_calon uuid, p_admin uuid, p_paket uuid, p_nama text, p_telepon text, p_sekolah text, p_harga jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.paket_biaya_pmb%rowtype;v uuid;q jsonb;k public.konfigurasi_pmb%rowtype;
begin
 if not pmb_private.calon_aktif(p_calon) then raise exception 'Hanya calon aktif'; end if;
 if length(trim(p_nama))<3 or length(trim(p_telepon))<8 or length(trim(p_sekolah))<2 then raise exception 'Lengkapi biodata'; end if;
 select * into s from public.paket_biaya_pmb where id=p_paket and aktif for share;
 if not found then raise exception 'Paket tidak tersedia'; end if;
 select * into k from public.konfigurasi_pmb where id=s.konfigurasi_id and status='terbit' and (now() at time zone 'Asia/Jakarta')::date between mulai and selesai for share;
 if not found then raise exception 'Periode tidak aktif'; end if;
 q:=public.hitung_paket_biaya_pmb(p_paket,null);
 if q is null or q is distinct from p_harga then raise exception 'Biaya atau gelombang berubah. Muat ulang'; end if;
 v:=gen_random_uuid();
 insert into public.pendaftaran(id,pengguna_id,konfigurasi_id,kode_prodi,nomor,nama,telepon,asal_sekolah,dasar_seleksi,cara_kuliah,rincian_biaya,gelombang_id,paket_biaya_id,hasil_pembiayaan)
 values(v,p_calon,s.konfigurasi_id,s.kode_prodi,'UTDI-'||upper(substr(replace(v::text,'-',''),1,12)),trim(p_nama),trim(p_telepon),trim(p_sekolah),case when s.jalur='rpl' then 'asesmen_rpl' else 'paket_khusus' end,s.cara_kuliah,q,(q->>'gelombang_id')::uuid,s.id,case when s.tunggu_hasil then 'menunggu' else s.hasil end);
 if s.biaya_daftar>0 and not s.tunggu_hasil then
  insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(v,'pendaftaran',s.biaya_daftar,now()+interval '7 days',jsonb_build_array(jsonb_build_object('kode','pendaftaran','nominal',s.biaya_daftar)),s.pembayar);
 end if;
 if s.ipi>0 then s.kemahasiswaan:=0; end if;
 if s.ipi_saat_daftar and s.ipi>0 then
  insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(v,'ipi',s.ipi+s.kemahasiswaan,now()+interval '7 days',jsonb_build_array(jsonb_build_object('kode','ipi','nama','IPI','nominal',s.ipi)) ||
   case when s.kemahasiswaan>0 then jsonb_build_array(jsonb_build_object('kode','kemahasiswaan','nama','Dana kemahasiswaan','nominal',s.kemahasiswaan)) else '[]'::jsonb end,s.pembayar);
 end if;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,petugas_id) values(v,'dikirim',coalesce(p_admin,p_calon));
 return v;
end $function$
;

create or replace function pmb_private.kunci_paket_matriks(p jsonb, jenjang text) returns text
language sql immutable set search_path='' as $$
 select concat_ws('|',p->>'kode_prodi',p->>'jalur',case when jenjang='S2' then '-' else p->>'kelas' end,
 case p->>'kelompok' when 'kip' then 'kip' when 'kerjasama' then 'kerjasama' else 'mandiri' end,
 coalesce(nullif(p->>'kategori_rpl',''),'-'),
 case when p->>'kelompok'='kip' then 'hasil' else case p->>'satuan_berkala'
 when 'bulan' then 'bulanan' when 'semester' then 'semesteran' when 'sekali' then 'lunas' when 'tahun' then 'tahunan' end end)
$$;
revoke all on function pmb_private.kunci_paket_matriks(jsonb,text) from public,anon,authenticated;

create or replace function public.simpan_paket_biaya_pmb(p_data jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare k uuid;g uuid;v uuid;j text;key text;w public.gelombang_pmb%rowtype;old public.paket_biaya_pmb%rowtype;dupe uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 k:=(p_data->>'konfigurasi_id')::uuid;g:=nullif(p_data->>'gelombang_id','')::uuid;
 -- Serialize package creation with draft publication and other package saves.
 perform 1 from public.konfigurasi_pmb where id=k and status='rancangan' for update;
 if not found then raise exception 'Paket hanya diubah pada rancangan'; end if;
 select jenjang into j from public.program_studi where kode=p_data->>'kode_prodi';
 if j is null then raise exception 'Program studi tidak dikenal'; end if;
 key:=pmb_private.kunci_paket_matriks(p_data,j);
 v:=nullif(p_data->>'id','')::uuid;
 if v is not null then
  select * into old from public.paket_biaya_pmb where id=v and konfigurasi_id=k for update;
  if not found then raise exception 'Paket tidak ditemukan'; end if;
  if key is distinct from pmb_private.kunci_paket_matriks(to_jsonb(old),j)
     or g is distinct from old.gelombang_id or p_data->>'hasil' is distinct from old.hasil then
   raise exception 'Identitas paket mengikuti Matriks. Pilih kombinasi lain di Matriks.'; end if;
  if p_data ? 'sebelum' and (to_jsonb(old)-'dibuat_pada') is distinct from ((p_data->'sebelum')-'dibuat_pada') then
   raise exception 'Paket telah berubah oleh petugas lain. Muat ulang sebelum menyimpan.'; end if;
 else
  if g is null or p_data->>'kunci_matriks' is distinct from key then
   raise exception 'Pilih kombinasi dari Matriks untuk melengkapi biaya.'; end if;
  select * into w from public.gelombang_pmb where id=g and konfigurasi_id=k for update;
  if not found or key=any(w.kombinasi_tutup) or
    (not key=any(w.kombinasi_diminta) and not exists(select 1 from public.matriks_pilihan_pmb(g) m where m.kunci=key and m.buka)) then
   raise exception 'Kombinasi belum dicentang atau sudah ditutup di Matriks. Simpan Matriks terlebih dahulu.'; end if;
  if exists(select 1 from public.matriks_pilihan_pmb(g) m where m.kunci=key and m.paket_id is null) then
   raise exception 'Kombinasi ini memakai Tarif Prodi. Ubah biaya pada Tarif Prodi agar tidak ganda.'; end if;
  select p.id into dupe from public.paket_biaya_pmb p
   where p.konfigurasi_id=k and (p.gelombang_id is null or p.gelombang_id=g)
    and p.hasil=p_data->>'hasil' and pmb_private.kunci_paket_matriks(to_jsonb(p),j)=key
   order by p.aktif desc, p.gelombang_id nulls last,p.id limit 1;
  if dupe is not null then raise exception 'Paket untuk kombinasi ini sudah tersedia. Muat ulang lalu Edit biaya.'; end if;
 end if;
 if p_data->>'kelompok'<>'kip' and p_data->>'hasil'<>'langsung' then
  raise exception 'Paket Matriks non-KIP langsung berlaku'; end if;
 return pmb_private.simpan_paket_biaya_matriks_internal(p_data);
end $$;
revoke all on function public.simpan_paket_biaya_pmb(jsonb) from public,anon;
grant execute on function public.simpan_paket_biaya_pmb(jsonb) to authenticated;
notify pgrst, 'reload schema';

