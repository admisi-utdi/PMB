begin;
create table public.gelombang_pmb(
 id uuid primary key default gen_random_uuid(),konfigurasi_id uuid not null references public.konfigurasi_pmb(id),
 nama text not null check(length(trim(nama))>=3),mulai timestamptz not null,selesai timestamptz not null,
 aktif boolean not null default true,dibuat_pada timestamptz not null default now(),check(mulai<selesai),unique(konfigurasi_id,nama)
);
create index gelombang_pmb_aktif_idx on public.gelombang_pmb(konfigurasi_id,mulai,selesai) where aktif;
alter table public.gelombang_pmb enable row level security;
create policy baca_gelombang_pmb on public.gelombang_pmb for select to anon,authenticated using(public.admin_pmb() or (aktif and exists(select 1 from public.konfigurasi_pmb k where k.id=konfigurasi_id and k.status='terbit')));
revoke all on public.gelombang_pmb from public,anon,authenticated;
grant select on public.gelombang_pmb to anon,authenticated;
insert into public.gelombang_pmb(konfigurasi_id,nama,mulai,selesai)
select id,'Gelombang awal',(mulai::timestamp at time zone 'Asia/Jakarta'),((selesai+1)::timestamp at time zone 'Asia/Jakarta')
from public.konfigurasi_pmb where mulai is not null and selesai is not null;
create table public.tarif_gelombang_reguler(
 gelombang_id uuid not null references public.gelombang_pmb(id),kode_prodi text not null references public.program_studi(kode),
 biaya_daftar bigint check(biaya_daftar>=0),ipi bigint check(ipi>=0),spp_tetap bigint check(spp_tetap>=0),
 tarif_sks bigint check(tarif_sks>=0),spp_bulanan bigint check(spp_bulanan>=0),
 primary key(gelombang_id,kode_prodi)
);
alter table public.tarif_gelombang_reguler enable row level security;
create policy baca_tarif_gelombang on public.tarif_gelombang_reguler for select to anon,authenticated using(public.admin_pmb() or exists(select 1 from public.gelombang_pmb g join public.konfigurasi_pmb k on k.id=g.konfigurasi_id where g.id=gelombang_id and g.aktif and k.status='terbit'));
revoke all on public.tarif_gelombang_reguler from public,anon,authenticated;
grant select on public.tarif_gelombang_reguler to anon,authenticated;

create table public.paket_biaya_pmb(
 id uuid primary key default gen_random_uuid(),konfigurasi_id uuid not null references public.konfigurasi_pmb(id),
 gelombang_id uuid references public.gelombang_pmb(id),kode_prodi text not null references public.program_studi(kode),
 nama text not null check(length(trim(nama))>=3),kelompok text not null check(kelompok in ('rpl','karyawan','kerjasama','kip')),
 program text not null default '',hasil text not null default 'langsung' check(hasil in ('langsung','menunggu','lolos','tidak_lolos')),
 jalur text not null check(jalur in ('non_rpl','rpl')),kategori_rpl text check(kategori_rpl in ('internal','eksternal')),
 kelas text not null default 'reguler' check(kelas in ('reguler','karyawan')),
 cara_kuliah text not null default 'tatap_muka' check(cara_kuliah in ('tatap_muka','smart_learning','hybrid')),
 sumber_pembiayaan text not null default 'mandiri',pembayar text not null default 'calon' check(pembayar in ('calon','mitra','program')),
 biaya_daftar bigint not null default 0 check(biaya_daftar>=0),ipi bigint not null default 0 check(ipi>=0),
 kemahasiswaan bigint not null default 0 check(kemahasiswaan>=0),anvullen_per_sks bigint not null default 0 check(anvullen_per_sks>=0),
 biaya_berkala bigint not null default 0 check(biaya_berkala>=0),satuan_berkala text not null default 'bulan' check(satuan_berkala in ('bulan','semester','tahun')),
 ipi_saat_daftar boolean not null default false,tunggu_hasil boolean not null default false,
 syarat text not null default '',aktif boolean not null default true,dibuat_pada timestamptz not null default now(),
 check((jalur='rpl' and kategori_rpl is not null) or (jalur='non_rpl' and kategori_rpl is null)),
 check(kelompok<>'rpl' or ipi=0),
 check(not(tunggu_hasil and ipi_saat_daftar)),
 check(kelompok<>'kip' or hasil<>'lolos' or (biaya_daftar=0 and ipi=0 and kemahasiswaan=0 and anvullen_per_sks=0 and biaya_berkala=0))
);
create index paket_biaya_pmb_tersedia_idx on public.paket_biaya_pmb(konfigurasi_id,kode_prodi,aktif);
alter table public.paket_biaya_pmb enable row level security;
create policy baca_paket_biaya on public.paket_biaya_pmb for select to anon,authenticated using(public.admin_pmb() or (aktif and exists(select 1 from public.konfigurasi_pmb k where k.id=konfigurasi_id and k.status='terbit')));
revoke all on public.paket_biaya_pmb from public,anon,authenticated;
grant select on public.paket_biaya_pmb to anon,authenticated;

insert into public.paket_biaya_pmb(konfigurasi_id,kode_prodi,nama,kelompok,program,jalur,kategori_rpl,kelas,biaya_daftar,kemahasiswaan,anvullen_per_sks,biaya_berkala,satuan_berkala,syarat)
select k.id,p.kode,'RPL '||p.nama||' · '||c.kategori,'rpl','RPL','rpl',c.kode,'reguler',350000,1000000,c.tarif,1200000,'bulan','Jumlah SKS Anvullen ditetapkan setelah asesmen'
from public.konfigurasi_pmb k cross join public.program_studi p cross join (values('internal','Internal',25000::bigint),('eksternal','Eksternal',50000::bigint)) c(kode,kategori,tarif)
where k.status='rancangan';
insert into public.paket_biaya_pmb(konfigurasi_id,kode_prodi,nama,kelompok,program,jalur,kelas,biaya_daftar,kemahasiswaan,biaya_berkala,satuan_berkala)
select k.id,p.kode,p.nama||' · Karyawan','karyawan','Karyawan','non_rpl','karyawan',100000,1000000,1200000,'bulan'
from public.konfigurasi_pmb k join public.program_studi p on p.kode in ('IF','SI') where k.status='rancangan';

alter table public.pendaftaran add column gelombang_id uuid references public.gelombang_pmb(id);
alter table public.pendaftaran add column paket_biaya_id uuid references public.paket_biaya_pmb(id);
alter table public.pendaftaran add column hasil_pembiayaan text not null default 'langsung' check(hasil_pembiayaan in ('langsung','menunggu','lolos','tidak_lolos'));
alter table public.pendaftaran add column sks_anvullen integer check(sks_anvullen between 0 and 60);
alter table public.tagihan drop constraint tagihan_pendaftaran_id_jenis_key;
alter table public.tagihan drop constraint tagihan_jenis_check;
alter table public.tagihan add constraint tagihan_jenis_check check(jenis in ('pendaftaran','kuliah_pertama','ipi','berkala'));
alter table public.tagihan add column urutan integer not null default 1 check(urutan>=1);
alter table public.tagihan add column rincian jsonb not null default '[]'::jsonb;
alter table public.tagihan add column pembayar text not null default 'calon' check(pembayar in ('calon','mitra','program'));
alter table public.tagihan add column nomor_keuangan text;
alter table public.tagihan add column dikirim_keuangan_pada timestamptz;
create unique index tagihan_satu_per_siklus on public.tagihan(pendaftaran_id,jenis,urutan);

create function public.simpan_gelombang_pmb(p_id uuid,p_konfigurasi uuid,p_nama text,p_mulai timestamptz,p_selesai timestamptz,p_aktif boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 if not exists(select 1 from public.konfigurasi_pmb where id=p_konfigurasi and status='rancangan') then raise exception 'Gelombang hanya diubah pada rancangan'; end if;
 if p_mulai is null or p_selesai is null or p_mulai>=p_selesai then raise exception 'Tanggal gelombang tidak valid'; end if;
 if p_aktif and exists(select 1 from public.gelombang_pmb where konfigurasi_id=p_konfigurasi and aktif and id is distinct from p_id and mulai<p_selesai and selesai>p_mulai) then raise exception 'Gelombang aktif tidak boleh bertumpang tindih'; end if;
 if p_id is null then insert into public.gelombang_pmb(konfigurasi_id,nama,mulai,selesai,aktif) values(p_konfigurasi,trim(p_nama),p_mulai,p_selesai,p_aktif) returning id into v;
 else update public.gelombang_pmb set nama=trim(p_nama),mulai=p_mulai,selesai=p_selesai,aktif=p_aktif where id=p_id and konfigurasi_id=p_konfigurasi returning id into v;
 if v is null then raise exception 'Gelombang tidak ditemukan'; end if; end if;
 return v;
end $$;

create function public.simpan_paket_biaya_pmb(p_data jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;k uuid;g uuid;prodi text;kel text;ipi_n bigint;jal text;kat text;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 k:=(p_data->>'konfigurasi_id')::uuid;g:=nullif(p_data->>'gelombang_id','')::uuid;prodi:=p_data->>'kode_prodi';kel:=p_data->>'kelompok';jal:=p_data->>'jalur';kat:=nullif(p_data->>'kategori_rpl','');ipi_n:=(p_data->>'ipi')::bigint;
 if not exists(select 1 from public.konfigurasi_pmb where id=k and status='rancangan') then raise exception 'Paket hanya diubah pada rancangan'; end if;
 if g is not null and not exists(select 1 from public.gelombang_pmb where id=g and konfigurasi_id=k) then raise exception 'Gelombang paket tidak cocok'; end if;
 if kel='rpl' and (jal<>'rpl' or ipi_n<>0 or kat is null) then raise exception 'RPL harus tanpa IPI dan memilih kategori'; end if;
 if kel='karyawan' and (jal<>'non_rpl' or prodi not in ('IF','SI') or p_data->>'kelas'<>'karyawan') then raise exception 'Karyawan hanya untuk IF/SI Non-RPL'; end if;
 if (p_data->>'tunggu_hasil')::boolean and (p_data->>'ipi_saat_daftar')::boolean then raise exception 'IPI tidak ditagih sebelum hasil program ditetapkan'; end if;
 v:=nullif(p_data->>'id','')::uuid;
 if v is null then
  insert into public.paket_biaya_pmb(konfigurasi_id,gelombang_id,kode_prodi,nama,kelompok,program,hasil,jalur,kategori_rpl,kelas,cara_kuliah,sumber_pembiayaan,pembayar,biaya_daftar,ipi,kemahasiswaan,anvullen_per_sks,biaya_berkala,satuan_berkala,ipi_saat_daftar,tunggu_hasil,syarat,aktif)
  values(k,g,prodi,trim(p_data->>'nama'),kel,coalesce(p_data->>'program',''),p_data->>'hasil',jal,kat,p_data->>'kelas',p_data->>'cara_kuliah',p_data->>'sumber_pembiayaan',p_data->>'pembayar',(p_data->>'biaya_daftar')::bigint,ipi_n,(p_data->>'kemahasiswaan')::bigint,(p_data->>'anvullen_per_sks')::bigint,(p_data->>'biaya_berkala')::bigint,p_data->>'satuan_berkala',(p_data->>'ipi_saat_daftar')::boolean,(p_data->>'tunggu_hasil')::boolean,coalesce(p_data->>'syarat',''),(p_data->>'aktif')::boolean) returning id into v;
 else
  update public.paket_biaya_pmb set gelombang_id=g,nama=trim(p_data->>'nama'),program=coalesce(p_data->>'program',''),hasil=p_data->>'hasil',cara_kuliah=p_data->>'cara_kuliah',sumber_pembiayaan=p_data->>'sumber_pembiayaan',pembayar=p_data->>'pembayar',biaya_daftar=(p_data->>'biaya_daftar')::bigint,ipi=ipi_n,kemahasiswaan=(p_data->>'kemahasiswaan')::bigint,anvullen_per_sks=(p_data->>'anvullen_per_sks')::bigint,biaya_berkala=(p_data->>'biaya_berkala')::bigint,satuan_berkala=p_data->>'satuan_berkala',ipi_saat_daftar=(p_data->>'ipi_saat_daftar')::boolean,tunggu_hasil=(p_data->>'tunggu_hasil')::boolean,syarat=coalesce(p_data->>'syarat',''),aktif=(p_data->>'aktif')::boolean
  where id=v and konfigurasi_id=k and kode_prodi=prodi and kelompok=kel and jalur=jal and kategori_rpl is not distinct from kat and kelas=p_data->>'kelas';
  if not found then raise exception 'Paket tidak ditemukan atau jenisnya berubah'; end if;
 end if;
 return v;
end $$;

create function public.gelombang_aktif_pmb(p_konfigurasi uuid) returns uuid language sql stable security definer set search_path='' as $$
 select id from public.gelombang_pmb where konfigurasi_id=p_konfigurasi and aktif and now()>=mulai and now()<selesai order by mulai desc limit 1
$$;
create function public.simpan_tarif_gelombang_reguler(p_gelombang uuid,p_prodi text,p_tarif jsonb) returns void language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 select konfigurasi_id into k from public.gelombang_pmb where id=p_gelombang;
 if not exists(select 1 from public.konfigurasi_pmb where id=k and status='rancangan') then raise exception 'Tarif gelombang hanya diubah pada rancangan'; end if;
 if not exists(select 1 from public.pengaturan_prodi where konfigurasi_id=k and kode_prodi=p_prodi) then raise exception 'Prodi tidak tersedia'; end if;
 insert into public.tarif_gelombang_reguler(gelombang_id,kode_prodi,biaya_daftar,ipi,spp_tetap,tarif_sks,spp_bulanan)
 values(p_gelombang,p_prodi,(p_tarif->>'biaya_daftar')::bigint,(p_tarif->>'ipi')::bigint,(p_tarif->>'spp_tetap')::bigint,(p_tarif->>'tarif_sks')::bigint,(p_tarif->>'spp_bulanan')::bigint)
 on conflict(gelombang_id,kode_prodi) do update set biaya_daftar=excluded.biaya_daftar,ipi=excluded.ipi,spp_tetap=excluded.spp_tetap,tarif_sks=excluded.tarif_sks,spp_bulanan=excluded.spp_bulanan;
end $$;
create or replace function public.hitung_biaya_pmb(p_konfigurasi uuid,p_prodi text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.pengaturan_prodi%rowtype;o public.tarif_gelombang_reguler%rowtype;g uuid;j text;baris jsonb:='[]';jadwal jsonb:='[]';a record;n bigint;terbagi bigint:=0;potongan bigint:=0;bersih bigint:=0;awal bigint:=0;total bigint:=0;i int;
begin
 select * into r from public.pengaturan_prodi where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi;
 if not found or not exists(select 1 from public.konfigurasi_pmb where id=p_konfigurasi and (status='terbit' or public.admin_pmb())) then return null; end if;
 g:=public.gelombang_aktif_pmb(p_konfigurasi);
 if g is null and not public.admin_pmb() then return null; end if;
 if g is not null then
  select * into o from public.tarif_gelombang_reguler where gelombang_id=g and kode_prodi=p_prodi;
  if found then
   r.biaya_daftar:=coalesce(o.biaya_daftar,r.biaya_daftar);r.ipi:=coalesce(o.ipi,r.ipi);
   r.spp_tetap:=coalesce(o.spp_tetap,r.spp_tetap);r.tarif_sks:=coalesce(o.tarif_sks,r.tarif_sks);
   r.spp_bulanan:=coalesce(o.spp_bulanan,r.spp_bulanan);
  end if;
 end if;
 select jenjang into j from public.program_studi where kode=p_prodi;
 if j='S1' then
  potongan:=least(r.ipi,case r.potongan_jenis when 'persen' then round(r.ipi*r.potongan_nilai/100)::bigint when 'nominal' then r.potongan_nilai::bigint else 0 end);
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
 return jsonb_build_object('gelombang_id',g,'biaya_daftar',r.biaya_daftar,'tagihan_pertama',awal,'semester_1',total,'rincian',baris,'jadwal_ipi',jadwal,'ipi_awal',r.ipi,'potongan_ipi',potongan,'ipi_bersih',bersih,'potongan_keterangan',r.potongan_keterangan,'proyeksi_studi',case when j='S2' then r.spp_bulanan*r.lama_bulan else null end);
end $$;
create or replace function public.kirim_pendaftaran(p_konfigurasi uuid,p_prodi text,p_seleksi text,p_kuliah text,p_nama text,p_telepon text,p_sekolah text,p_harga jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;q jsonb;g uuid;
begin
 if not public.calon_pmb_aktif() then raise exception 'Masuk sebagai calon mahasiswa'; end if;
 if length(trim(p_nama))<3 or length(trim(p_telepon))<8 or length(trim(p_sekolah))<2 then raise exception 'Lengkapi biodata'; end if;
 perform 1 from public.konfigurasi_pmb where id=p_konfigurasi and status='terbit' and (now() at time zone 'Asia/Jakarta')::date between mulai and selesai for share;
 if not found then raise exception 'Periode pendaftaran tidak aktif'; end if;
 g:=public.gelombang_aktif_pmb(p_konfigurasi);
 if g is null then raise exception 'Belum ada gelombang aktif'; end if;
 perform 1 from public.pengaturan_prodi where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi and dibuka and p_seleksi=any(seleksi) and p_kuliah=any(cara_kuliah);
 if not found then raise exception 'Pilihan tidak tersedia'; end if;
 q:=public.hitung_biaya_pmb(p_konfigurasi,p_prodi);
 if q is distinct from p_harga then raise exception 'Biaya atau gelombang berubah. Muat ulang simulasi'; end if;
 v:=gen_random_uuid();
 insert into public.pendaftaran(id,pengguna_id,konfigurasi_id,kode_prodi,nomor,nama,telepon,asal_sekolah,dasar_seleksi,cara_kuliah,rincian_biaya,gelombang_id)
 values(v,auth.uid(),p_konfigurasi,p_prodi,'UTDI-'||upper(substr(replace(v::text,'-',''),1,12)),trim(p_nama),trim(p_telepon),trim(p_sekolah),p_seleksi,p_kuliah,q,g);
 insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian) values(v,'pendaftaran',(q->>'biaya_daftar')::bigint,now()+interval '7 days',jsonb_build_array(jsonb_build_object('kode','pendaftaran','nominal',(q->>'biaya_daftar')::bigint)));
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,petugas_id) values(v,'dikirim',auth.uid());
 return v;
end $$;
create function public.hitung_paket_biaya_pmb(p_paket uuid,p_sks integer default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s public.paket_biaya_pmb%rowtype;k public.konfigurasi_pmb%rowtype;ipi_n bigint;anv bigint;awal bigint;baris jsonb:='[]';gel uuid;
begin
 select * into s from public.paket_biaya_pmb where id=p_paket and aktif;
 if not found then return null; end if;
 select * into k from public.konfigurasi_pmb where id=s.konfigurasi_id and (status='terbit' or public.admin_pmb());
 if not found then return null; end if;
 gel:=public.gelombang_aktif_pmb(k.id);
 if not public.petugas_pmb() and (gel is null or (s.gelombang_id is not null and s.gelombang_id<>gel)) then return null; end if;
 if s.jalur='rpl' and p_sks is not null and p_sks not between 0 and 60 then raise exception 'SKS Anvullen di luar batas'; end if;
 ipi_n:=s.ipi;anv:=s.anvullen_per_sks*coalesce(p_sks,0);
 baris:=jsonb_build_array(jsonb_build_object('kode','ipi','nama','IPI sekali bayar','nominal',ipi_n),jsonb_build_object('kode','kemahasiswaan','nama','Kemahasiswaan sekali','nominal',s.kemahasiswaan),jsonb_build_object('kode','anvullen','nama','Anvullen '||coalesce(p_sks::text,'?')||' SKS × Rp'||s.anvullen_per_sks,'nominal',case when p_sks is null and s.jalur='rpl' then null else anv end),jsonb_build_object('kode','berkala_1','nama','Biaya kuliah per '||s.satuan_berkala,'nominal',s.biaya_berkala));
 awal:=ipi_n+s.kemahasiswaan+anv+s.biaya_berkala;
 return jsonb_build_object('paket_id',s.id,'gelombang_id',gel,'nama_paket',s.nama,'kelompok',s.kelompok,'program',s.program,'hasil',s.hasil,'jalur',s.jalur,'kategori_rpl',s.kategori_rpl,'kelas',s.kelas,'cara_kuliah',s.cara_kuliah,'pembayar',s.pembayar,'biaya_daftar',s.biaya_daftar,'ipi_awal',ipi_n,'ipi_bersih',ipi_n,'potongan_ipi',0,'kemahasiswaan',s.kemahasiswaan,'anvullen_per_sks',s.anvullen_per_sks,'sks_anvullen',p_sks,'biaya_berkala',s.biaya_berkala,'satuan_berkala',s.satuan_berkala,'tagihan_pertama',case when p_sks is null and s.jalur='rpl' then null else awal end,'rincian',baris,'menunggu_asesmen',s.jalur='rpl' and p_sks is null,'menunggu_hasil',s.tunggu_hasil);
end $$;

create function public.kirim_pendaftaran_paket(p_paket uuid,p_nama text,p_telepon text,p_sekolah text,p_harga jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare s public.paket_biaya_pmb%rowtype;v uuid;q jsonb;k public.konfigurasi_pmb%rowtype;
begin
 if not public.calon_pmb_aktif() then raise exception 'Hanya calon aktif'; end if;
 if length(trim(p_nama))<3 or length(trim(p_telepon))<8 or length(trim(p_sekolah))<2 then raise exception 'Lengkapi biodata'; end if;
 select * into s from public.paket_biaya_pmb where id=p_paket and aktif for share;
 if not found then raise exception 'Paket tidak tersedia'; end if;
 select * into k from public.konfigurasi_pmb where id=s.konfigurasi_id and status='terbit' and (now() at time zone 'Asia/Jakarta')::date between mulai and selesai for share;
 if not found then raise exception 'Periode tidak aktif'; end if;
 q:=public.hitung_paket_biaya_pmb(p_paket,null);
 if q is null or q is distinct from p_harga then raise exception 'Biaya atau gelombang berubah. Muat ulang'; end if;
 v:=gen_random_uuid();
 insert into public.pendaftaran(id,pengguna_id,konfigurasi_id,kode_prodi,nomor,nama,telepon,asal_sekolah,dasar_seleksi,cara_kuliah,rincian_biaya,gelombang_id,paket_biaya_id,hasil_pembiayaan)
 values(v,auth.uid(),s.konfigurasi_id,s.kode_prodi,'UTDI-'||upper(substr(replace(v::text,'-',''),1,12)),trim(p_nama),trim(p_telepon),trim(p_sekolah),case when s.jalur='rpl' then 'asesmen_rpl' else 'paket_khusus' end,s.cara_kuliah,q,(q->>'gelombang_id')::uuid,s.id,case when s.tunggu_hasil then 'menunggu' else s.hasil end);
 if s.biaya_daftar>0 and not s.tunggu_hasil then
  insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(v,'pendaftaran',s.biaya_daftar,now()+interval '7 days',jsonb_build_array(jsonb_build_object('kode','pendaftaran','nominal',s.biaya_daftar)),s.pembayar);
 end if;
 if s.ipi_saat_daftar and s.ipi>0 then
  insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(v,'ipi',s.ipi,now()+interval '7 days',jsonb_build_array(jsonb_build_object('kode','ipi','nominal',s.ipi)),s.pembayar);
 end if;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,petugas_id) values(v,'dikirim',auth.uid());
 return v;
end $$;

create function public.tetapkan_sks_anvullen(p_pendaftaran uuid,p_sks integer,p_catatan text) returns void language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype;s public.paket_biaya_pmb%rowtype;h jsonb;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 if p_sks not between 0 and 60 or length(trim(coalesce(p_catatan,'')))<5 then raise exception 'Isi SKS dan catatan asesmen'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran for update;
 select * into s from public.paket_biaya_pmb where id=p.paket_biaya_id;
 if not found or s.jalur<>'rpl' then raise exception 'Pendaftaran bukan RPL'; end if;
 if exists(select 1 from public.tagihan where pendaftaran_id=p.id and jenis='kuliah_pertama' and (status<>'belum_bayar' or nomor_keuangan is not null)) then raise exception 'Tagihan sudah dikirim atau diproses'; end if;
 h:=public.hitung_paket_biaya_pmb(s.id,p_sks);
 if h is null then raise exception 'Paket tidak aktif pada gelombang ini'; end if;
 update public.pendaftaran set sks_anvullen=p_sks,rincian_biaya=h where id=p.id;
 update public.tagihan set nominal=(h->>'tagihan_pertama')::bigint,rincian=h->'rincian' where pendaftaran_id=p.id and jenis='kuliah_pertama';
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'Asesmen Anvullen '||p_sks||' SKS: '||trim(p_catatan),auth.uid());
end $$;

create function public.terbitkan_tagihan_awal_paket(p_pendaftaran uuid) returns void language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype;s public.paket_biaya_pmb%rowtype;nominal bigint;rinc jsonb;ipi_tertagih bigint;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran for update;
 if p.status<>'diterima' or p.paket_biaya_id is null then raise exception 'Paket belum diterima'; end if;
 select * into s from public.paket_biaya_pmb where id=p.paket_biaya_id;
 if s.tunggu_hasil and p.hasil_pembiayaan='menunggu' then return; end if;
 if s.jalur='rpl' and p.sks_anvullen is null then raise exception 'Tetapkan SKS Anvullen lebih dulu'; end if;
 select coalesce(sum(t.nominal),0) into ipi_tertagih from public.tagihan t where t.pendaftaran_id=p.id and t.jenis='ipi';
 if ipi_tertagih>0 and s.ipi>0 and ipi_tertagih<>s.ipi then raise exception 'IPI paket hasil berbeda dari tagihan awal; perlu penyesuaian Keuangan'; end if;
 nominal:=coalesce((p.rincian_biaya->>'tagihan_pertama')::bigint,0)-least(s.ipi,ipi_tertagih);
 rinc:=case when ipi_tertagih>0 then (select coalesce(jsonb_agg(value),'[]'::jsonb) from jsonb_array_elements(p.rincian_biaya->'rincian') where value->>'kode'<>'ipi') else p.rincian_biaya->'rincian' end;
 if s.biaya_daftar>0 then insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(p.id,'pendaftaran',s.biaya_daftar,now()+interval '7 days',jsonb_build_array(jsonb_build_object('kode','pendaftaran','nominal',s.biaya_daftar)),s.pembayar) on conflict(pendaftaran_id,jenis,urutan) do nothing; end if;
 if nominal>0 then insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(p.id,'kuliah_pertama',nominal,coalesce(p.diterima_pada,now())+interval '30 days',rinc,s.pembayar) on conflict(pendaftaran_id,jenis,urutan) do nothing; end if;
end $$;

create function public.tetapkan_hasil_paket(p_pendaftaran uuid,p_hasil text,p_paket_tujuan uuid,p_catatan text) returns void language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype;asal public.paket_biaya_pmb%rowtype;tujuan public.paket_biaya_pmb%rowtype;h jsonb;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 if p_hasil not in ('lolos','tidak_lolos') or length(trim(coalesce(p_catatan,'')))<5 then raise exception 'Hasil dan catatan diperlukan'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran for update;
 if not found or p.hasil_pembiayaan<>'menunggu' then raise exception 'Pendaftaran tidak menunggu hasil'; end if;
 select * into asal from public.paket_biaya_pmb where id=p.paket_biaya_id;
 select * into tujuan from public.paket_biaya_pmb where id=p_paket_tujuan and aktif and konfigurasi_id=p.konfigurasi_id and kode_prodi=p.kode_prodi and program=asal.program and hasil=p_hasil;
 if not found then raise exception 'Paket hasil tidak cocok'; end if;
 if exists(select 1 from public.tagihan where pendaftaran_id=p.id and jenis='kuliah_pertama') then raise exception 'Tagihan kuliah sudah dibuat; perlu penyesuaian Keuangan'; end if;
 h:=public.hitung_paket_biaya_pmb(tujuan.id,p.sks_anvullen);
 if h is null then raise exception 'Paket hasil tidak aktif'; end if;
 update public.pendaftaran set paket_biaya_id=tujuan.id,hasil_pembiayaan=p_hasil,rincian_biaya=h where id=p.id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'Hasil '||asal.program||': '||p_hasil||'. '||trim(p_catatan),auth.uid());
 if p.status='diterima' then perform public.terbitkan_tagihan_awal_paket(p.id); end if;
end $$;

create function public.terbitkan_tagihan_berkala_paket(p_pendaftaran uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype;s public.paket_biaya_pmb%rowtype;urut int;v uuid;tempo timestamptz;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran for update;
 if not found or p.status<>'diterima' or p.paket_biaya_id is null then raise exception 'Pendaftaran belum diterima'; end if;
 select * into s from public.paket_biaya_pmb where id=p.paket_biaya_id;
 if p.hasil_pembiayaan='menunggu' or s.biaya_berkala=0 then raise exception 'Belum ada tagihan berkala untuk paket ini'; end if;
 if not exists(select 1 from public.tagihan where pendaftaran_id=p.id and jenis='kuliah_pertama') then raise exception 'Terbitkan tagihan pertama dahulu'; end if;
 select coalesce(max(urutan),1)+1 into urut from public.tagihan where pendaftaran_id=p.id and jenis='berkala';
 tempo:=p.diterima_pada+case s.satuan_berkala when 'bulan' then make_interval(months=>urut-1) when 'semester' then make_interval(months=>6*(urut-1)) else make_interval(years=>urut-1) end+interval '30 days';
 if tempo>now()+interval '35 days' then raise exception 'Periode tagihan berikutnya belum mendekati jatuh tempo'; end if;
 insert into public.tagihan(pendaftaran_id,jenis,urutan,nominal,jatuh_tempo,rincian,pembayar)
 values(p.id,'berkala',urut,s.biaya_berkala,tempo,jsonb_build_array(jsonb_build_object('kode','berkala_'||urut,'nama','Biaya kuliah periode '||urut,'nominal',s.biaya_berkala)),s.pembayar) returning id into v;
 return v;
end $$;

create unique index nomor_tagihan_keuangan_unik on public.tagihan(nomor_keuangan) where nomor_keuangan is not null;
create function public.jaga_tagihan_terkirim() returns trigger language plpgsql set search_path='' as $$
begin
 if old.nomor_keuangan is not null and (new.nominal is distinct from old.nominal or new.rincian is distinct from old.rincian or new.jatuh_tempo is distinct from old.jatuh_tempo) then raise exception 'Tagihan sudah memiliki nomor Keuangan; perlu penyesuaian resmi'; end if;
 return new;
end $$;
create trigger jaga_tagihan_terkirim before update on public.tagihan for each row execute function public.jaga_tagihan_terkirim();
create function public.catat_nomor_tagihan_keuangan(p_tagihan uuid,p_nomor text) returns void language plpgsql security definer set search_path='' as $$
declare t public.tagihan%rowtype;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 if length(trim(coalesce(p_nomor,'')))<3 then raise exception 'Isi nomor tagihan Keuangan'; end if;
 select * into t from public.tagihan where id=p_tagihan for update;
 if not found then raise exception 'Tagihan PMB tidak ditemukan'; end if;
 if t.nomor_keuangan is not null then raise exception 'Nomor Keuangan sudah tercatat'; end if;
 update public.tagihan set nomor_keuangan=trim(p_nomor),dikirim_keuangan_pada=now() where id=t.id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) select p.id,p.status,'Referensi tagihan Keuangan dicatat: '||trim(p_nomor),auth.uid() from public.pendaftaran p where p.id=t.pendaftaran_id;
end $$;

create or replace function public.proses_pendaftaran(p_id uuid,p_status text,p_catatan text) returns void language plpgsql security definer set search_path='' as $$
declare r public.pendaftaran%rowtype;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 select * into r from public.pendaftaran where id=p_id for update;
 if not found or r.status in ('diterima','ditolak') or p_status not in ('diperiksa','diterima','ditolak') then raise exception 'Perubahan status tidak valid'; end if;
 if p_status='diterima' and r.paket_biaya_id is null and coalesce(jsonb_array_length(r.rincian_biaya->'jadwal_ipi'),0)>0 and r.seleksi_terverifikasi is null then raise exception 'Verifikasi dasar potongan SPA sebelum menerima pendaftar'; end if;
 if p_status='diterima' and r.paket_biaya_id is not null and (r.rincian_biaya->>'menunggu_asesmen')::boolean then raise exception 'Tetapkan SKS Anvullen sebelum menerima pendaftar'; end if;
 update public.pendaftaran set status=p_status,diterima_pada=case when p_status='diterima' then now() end where id=p_id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p_id,p_status,coalesce(p_catatan,''),auth.uid());
 if p_status='diterima' then
  if r.paket_biaya_id is null then insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo) values(p_id,'kuliah_pertama',(r.rincian_biaya->>'tagihan_pertama')::bigint,now()+interval '30 days');
  else perform public.terbitkan_tagihan_awal_paket(p_id); end if;
 end if;
end $$;

create function public.salin_gelombang_paket() returns trigger language plpgsql security definer set search_path='' as $$
declare sumber uuid;
begin
 select id into sumber from public.konfigurasi_pmb where status='terbit' order by terbit_pada desc limit 1;
 if sumber is not null then
  insert into public.gelombang_pmb(konfigurasi_id,nama,mulai,selesai,aktif) select new.id,nama,mulai,selesai,aktif from public.gelombang_pmb where konfigurasi_id=sumber;
  insert into public.tarif_gelombang_reguler(gelombang_id,kode_prodi,biaya_daftar,ipi,spp_tetap,tarif_sks,spp_bulanan)
  select ng.id,t.kode_prodi,t.biaya_daftar,t.ipi,t.spp_tetap,t.tarif_sks,t.spp_bulanan from public.tarif_gelombang_reguler t join public.gelombang_pmb og on og.id=t.gelombang_id join public.gelombang_pmb ng on ng.konfigurasi_id=new.id and ng.nama=og.nama where og.konfigurasi_id=sumber;
  insert into public.paket_biaya_pmb(konfigurasi_id,gelombang_id,kode_prodi,nama,kelompok,program,hasil,jalur,kategori_rpl,kelas,cara_kuliah,sumber_pembiayaan,pembayar,biaya_daftar,ipi,kemahasiswaan,anvullen_per_sks,biaya_berkala,satuan_berkala,ipi_saat_daftar,tunggu_hasil,syarat,aktif)
  select new.id,(select ng.id from public.gelombang_pmb ng join public.gelombang_pmb og on og.nama=ng.nama and og.konfigurasi_id=sumber where og.id=p.gelombang_id and ng.konfigurasi_id=new.id limit 1),kode_prodi,nama,kelompok,program,hasil,jalur,kategori_rpl,kelas,cara_kuliah,sumber_pembiayaan,pembayar,biaya_daftar,ipi,kemahasiswaan,anvullen_per_sks,biaya_berkala,satuan_berkala,ipi_saat_daftar,tunggu_hasil,syarat,aktif from public.paket_biaya_pmb p where konfigurasi_id=sumber;
 end if;
 return new;
end $$;
create trigger salin_gelombang_paket_setelah_rancangan after insert on public.konfigurasi_pmb for each row execute function public.salin_gelombang_paket();

revoke all on function public.simpan_gelombang_pmb(uuid,uuid,text,timestamptz,timestamptz,boolean),public.simpan_tarif_gelombang_reguler(uuid,text,jsonb),public.simpan_paket_biaya_pmb(jsonb),public.gelombang_aktif_pmb(uuid),public.hitung_paket_biaya_pmb(uuid,integer),public.kirim_pendaftaran_paket(uuid,text,text,text,jsonb),public.tetapkan_sks_anvullen(uuid,integer,text),public.terbitkan_tagihan_awal_paket(uuid),public.tetapkan_hasil_paket(uuid,text,uuid,text),public.terbitkan_tagihan_berkala_paket(uuid),public.catat_nomor_tagihan_keuangan(uuid,text) from public,anon,authenticated;
grant execute on function public.simpan_gelombang_pmb(uuid,uuid,text,timestamptz,timestamptz,boolean),public.simpan_tarif_gelombang_reguler(uuid,text,jsonb),public.simpan_paket_biaya_pmb(jsonb),public.kirim_pendaftaran_paket(uuid,text,text,text,jsonb),public.tetapkan_sks_anvullen(uuid,integer,text),public.terbitkan_tagihan_awal_paket(uuid),public.tetapkan_hasil_paket(uuid,text,uuid,text),public.terbitkan_tagihan_berkala_paket(uuid),public.catat_nomor_tagihan_keuangan(uuid,text) to authenticated;
grant execute on function public.gelombang_aktif_pmb(uuid),public.hitung_paket_biaya_pmb(uuid,integer) to anon,authenticated;
commit;

