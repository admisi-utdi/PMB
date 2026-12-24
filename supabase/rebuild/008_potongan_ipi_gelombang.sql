begin;

alter table public.gelombang_pmb
 add column potongan_ipi_persen numeric(5,2) not null default 0
 check(potongan_ipi_persen between 0 and 100);

drop function public.simpan_gelombang_pmb(uuid,uuid,text,timestamptz,timestamptz,boolean);
create function public.simpan_gelombang_pmb(
 p_id uuid,p_konfigurasi uuid,p_nama text,p_mulai timestamptz,p_selesai timestamptz,
 p_aktif boolean,p_potongan_ipi_persen numeric
) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 if not exists(select 1 from public.konfigurasi_pmb where id=p_konfigurasi and status='rancangan') then raise exception 'Gelombang hanya diubah pada rancangan'; end if;
 if p_mulai is null or p_selesai is null or p_mulai>=p_selesai then raise exception 'Tanggal gelombang tidak valid'; end if;
 if p_potongan_ipi_persen is null or p_potongan_ipi_persen<0 or p_potongan_ipi_persen>100 then raise exception 'Potongan IPI harus 0–100 persen'; end if;
 if p_aktif and exists(select 1 from public.gelombang_pmb where konfigurasi_id=p_konfigurasi and aktif and id is distinct from p_id and mulai<p_selesai and selesai>p_mulai) then raise exception 'Gelombang aktif tidak boleh bertumpang tindih'; end if;
 if p_id is null then
  insert into public.gelombang_pmb(konfigurasi_id,nama,mulai,selesai,aktif,potongan_ipi_persen)
  values(p_konfigurasi,trim(p_nama),p_mulai,p_selesai,p_aktif,p_potongan_ipi_persen) returning id into v;
 else
  update public.gelombang_pmb set nama=trim(p_nama),mulai=p_mulai,selesai=p_selesai,aktif=p_aktif,potongan_ipi_persen=p_potongan_ipi_persen
  where id=p_id and konfigurasi_id=p_konfigurasi returning id into v;
  if v is null then raise exception 'Gelombang tidak ditemukan'; end if;
 end if;
 return v;
end $$;
revoke all on function public.simpan_gelombang_pmb(uuid,uuid,text,timestamptz,timestamptz,boolean,numeric) from public,anon,authenticated;
grant execute on function public.simpan_gelombang_pmb(uuid,uuid,text,timestamptz,timestamptz,boolean,numeric) to authenticated;

create or replace function public.hitung_biaya_pmb(p_konfigurasi uuid,p_prodi text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r public.pengaturan_prodi%rowtype;o public.tarif_gelombang_reguler%rowtype;
 g uuid;gel_nama text;gel_persen numeric:=0;j text;baris jsonb:='[]';jadwal jsonb:='[]';
 a record;n bigint;terbagi bigint:=0;potongan bigint:=0;bersih bigint:=0;awal bigint:=0;total bigint:=0;i int;
 sumber text:='tidak_ada';nama_potongan text:='Tanpa potongan';keterangan text:='';
begin
 select * into r from public.pengaturan_prodi where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi;
 if not found or not exists(select 1 from public.konfigurasi_pmb where id=p_konfigurasi and (status='terbit' or public.admin_pmb())) then return null; end if;
 g:=public.gelombang_aktif_pmb(p_konfigurasi);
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
  for i in 1..r.bulan_semester_1 loop baris:=baris||jsonb_build_array(jsonb_build_object('kode','bulan_'||i,'nama','SPP bulan '||i,'nominal',r.spp_bulanan,'pertama',i=1)); end loop;
 end if;
 select sum((value->>'nominal')::bigint),coalesce(sum((value->>'nominal')::bigint) filter(where (value->>'pertama')::boolean),0) into total,awal from jsonb_array_elements(baris);
 return jsonb_build_object(
  'gelombang_id',g,'gelombang_nama',gel_nama,'gelombang_potongan_persen',coalesce(gel_persen,0),
  'biaya_daftar',r.biaya_daftar,'tagihan_pertama',awal,'semester_1',total,'rincian',baris,
  'jadwal_ipi',jadwal,'ipi_awal',r.ipi,'potongan_ipi',potongan,'potongan_umum_asli',potongan,
  'ipi_bersih',bersih,'potongan_sumber',sumber,'nama_potongan_umum',nama_potongan,
  'potongan_keterangan',keterangan,
  'proyeksi_studi',case when j='S2' then r.spp_bulanan*r.lama_bulan else null end
 );
end $$;

create or replace function public.simulasi_potongan_spa(p_konfigurasi uuid,p_prodi text,p_seleksi text,p_alumni boolean)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare harga jsonb;ipi bigint;umum bigint;pilihan public.aturan_potongan_spa%rowtype;
 opsi jsonb:='[]';r record;rekomendasi bigint;hasil jsonb;
begin
 harga:=public.hitung_biaya_pmb(p_konfigurasi,p_prodi);
 if harga is null then return null; end if;
 if coalesce(jsonb_array_length(harga->'jadwal_ipi'),0)=0 then return jsonb_build_object('harga',harga,'opsi','[]'::jsonb); end if;
 ipi:=(harga->>'ipi_awal')::bigint;umum:=(harga->>'potongan_ipi')::bigint;rekomendasi:=umum;
 opsi:=jsonb_build_array(jsonb_build_object('id',null,'nama',coalesce(harga->>'nama_potongan_umum','Potongan umum'),'nominal',umum,'dasar','umum'));
 for r in select a.*,least(ipi,case when a.jenis='persen' then round(ipi*a.nilai/100)::bigint else a.nilai::bigint end) as nominal_hitung
  from public.aturan_potongan_spa a where a.konfigurasi_id=p_konfigurasi and a.kode_prodi=p_prodi and a.aktif
  and (a.mulai is null or (now() at time zone 'Asia/Jakarta')::date>=a.mulai) and (a.selesai is null or (now() at time zone 'Asia/Jakarta')::date<=a.selesai)
  and ((a.dasar='seleksi' and a.kode_seleksi=p_seleksi) or (a.dasar='alumni' and coalesce(p_alumni,false)))
  order by nominal_hitung desc,a.dibuat_pada,a.id loop
  opsi:=opsi||jsonb_build_array(jsonb_build_object('id',r.id,'nama',r.nama,'nominal',r.nominal_hitung,'dasar',r.dasar,'syarat',r.syarat));
  if r.nominal_hitung>rekomendasi then pilihan:=r;rekomendasi:=r.nominal_hitung; end if;
 end loop;
 hasil:=case when pilihan.id is null then harga else public.hitung_ulang_potongan_spa(harga,rekomendasi,pilihan.nama,'aturan') end;
 return jsonb_build_object('harga',hasil,'opsi',opsi,'rekomendasi_id',pilihan.id,'menunggu_verifikasi',pilihan.id is not null);
end $$;

create or replace function public.salin_gelombang_paket() returns trigger language plpgsql security definer set search_path='' as $$
declare sumber uuid;
begin
 select id into sumber from public.konfigurasi_pmb where status='terbit' order by terbit_pada desc limit 1;
 if sumber is not null then
  insert into public.gelombang_pmb(konfigurasi_id,nama,mulai,selesai,aktif,potongan_ipi_persen)
  select new.id,nama,mulai,selesai,aktif,potongan_ipi_persen from public.gelombang_pmb where konfigurasi_id=sumber;
  insert into public.tarif_gelombang_reguler(gelombang_id,kode_prodi,biaya_daftar,ipi,spp_tetap,tarif_sks,spp_bulanan)
  select ng.id,t.kode_prodi,t.biaya_daftar,t.ipi,t.spp_tetap,t.tarif_sks,t.spp_bulanan
  from public.tarif_gelombang_reguler t join public.gelombang_pmb og on og.id=t.gelombang_id
  join public.gelombang_pmb ng on ng.konfigurasi_id=new.id and ng.nama=og.nama where og.konfigurasi_id=sumber;
  insert into public.paket_biaya_pmb(konfigurasi_id,gelombang_id,kode_prodi,nama,kelompok,program,hasil,jalur,kategori_rpl,kelas,cara_kuliah,sumber_pembiayaan,pembayar,biaya_daftar,ipi,kemahasiswaan,anvullen_per_sks,biaya_berkala,satuan_berkala,ipi_saat_daftar,tunggu_hasil,syarat,aktif)
  select new.id,(select ng.id from public.gelombang_pmb ng join public.gelombang_pmb og on og.nama=ng.nama and og.konfigurasi_id=sumber where og.id=p.gelombang_id and ng.konfigurasi_id=new.id limit 1),
  kode_prodi,nama,kelompok,program,hasil,jalur,kategori_rpl,kelas,cara_kuliah,sumber_pembiayaan,pembayar,biaya_daftar,ipi,kemahasiswaan,anvullen_per_sks,biaya_berkala,satuan_berkala,ipi_saat_daftar,tunggu_hasil,syarat,aktif
  from public.paket_biaya_pmb p where konfigurasi_id=sumber;
 end if;
 return new;
end $$;

commit;

