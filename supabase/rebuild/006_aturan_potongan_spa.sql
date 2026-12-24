begin;
create table public.aturan_potongan_spa(
 id uuid primary key default gen_random_uuid(), konfigurasi_id uuid not null references public.konfigurasi_pmb(id),
 kode_prodi text not null references public.program_studi(kode), nama text not null check(length(trim(nama))>=3),
 dasar text not null check(dasar in ('seleksi','alumni')), kode_seleksi text,
 jenis text not null check(jenis in ('persen','nominal')), nilai numeric(16,2) not null check(nilai>0),
 syarat text not null default '', mulai date, selesai date, aktif boolean not null default true,
 dibuat_pada timestamptz not null default now(),
 check((dasar='alumni' and kode_seleksi is null) or (dasar='seleksi' and kode_seleksi in ('rapor','utbk','tka','prestasi','tes'))),
 check((jenis='persen' and nilai<=100) or (jenis='nominal' and trunc(nilai)=nilai)),
 check(mulai is null or selesai is null or mulai<=selesai)
);
create unique index satu_aturan_per_dasar on public.aturan_potongan_spa(konfigurasi_id,kode_prodi,dasar,coalesce(kode_seleksi,''));
alter table public.aturan_potongan_spa enable row level security;
create policy baca_aturan_spa on public.aturan_potongan_spa for select to anon,authenticated using(public.admin_pmb() or (aktif and exists(select 1 from public.konfigurasi_pmb k where k.id=konfigurasi_id and k.status='terbit')));
revoke all on public.aturan_potongan_spa from public,anon,authenticated;
grant select on public.aturan_potongan_spa to anon,authenticated;

alter table public.pendaftaran add column alumni_utdi boolean not null default false;
alter table public.pendaftaran add column identitas_alumni text not null default '';
alter table public.pendaftaran add column seleksi_terverifikasi boolean;
alter table public.pendaftaran add column alumni_terverifikasi boolean;
alter table public.riwayat_potongan_ipi add column aturan_id uuid references public.aturan_potongan_spa(id);
create table public.riwayat_verifikasi_spa(
 id uuid primary key default gen_random_uuid(),pendaftaran_id uuid not null references public.pendaftaran(id),
 petugas_id uuid not null references public.pengguna(id),seleksi_layak boolean not null,alumni_layak boolean not null,
 catatan text not null,aturan_rekomendasi uuid references public.aturan_potongan_spa(id),waktu timestamptz not null default now()
);
alter table public.riwayat_verifikasi_spa enable row level security;
create policy baca_verifikasi_spa on public.riwayat_verifikasi_spa for select to authenticated using(public.petugas_pmb());
revoke all on public.riwayat_verifikasi_spa from public,anon,authenticated;
grant select on public.riwayat_verifikasi_spa to authenticated;

create function public.simpan_aturan_potongan_spa(p_id uuid,p_konfigurasi uuid,p_prodi text,p_nama text,p_dasar text,p_seleksi text,p_jenis text,p_nilai numeric,p_syarat text,p_mulai date,p_selesai date,p_aktif boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 if not exists(select 1 from public.konfigurasi_pmb where id=p_konfigurasi and status='rancangan') then raise exception 'Pilih rancangan PMB untuk mengubah aturan'; end if;
 if p_id is null then
  insert into public.aturan_potongan_spa(konfigurasi_id,kode_prodi,nama,dasar,kode_seleksi,jenis,nilai,syarat,mulai,selesai,aktif)
  values(p_konfigurasi,p_prodi,trim(p_nama),p_dasar,case when p_dasar='alumni' then null else p_seleksi end,p_jenis,p_nilai,coalesce(p_syarat,''),p_mulai,p_selesai,p_aktif) returning id into v;
 else
  update public.aturan_potongan_spa set nama=trim(p_nama),jenis=p_jenis,nilai=p_nilai,syarat=coalesce(p_syarat,''),mulai=p_mulai,selesai=p_selesai,aktif=p_aktif
  where id=p_id and konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi and dasar=p_dasar and kode_seleksi is not distinct from case when p_dasar='alumni' then null else p_seleksi end returning id into v;
  if not found then raise exception 'Aturan tidak ditemukan'; end if;
 end if;
 return v;
end $$;
create function public.salin_aturan_potongan_spa() returns trigger language plpgsql security definer set search_path='' as $$
declare sumber uuid;
begin
 select id into sumber from public.konfigurasi_pmb where status='terbit' order by terbit_pada desc limit 1;
 if sumber is not null then
  insert into public.aturan_potongan_spa(konfigurasi_id,kode_prodi,nama,dasar,kode_seleksi,jenis,nilai,syarat,mulai,selesai,aktif)
  select new.id,kode_prodi,nama,dasar,kode_seleksi,jenis,nilai,syarat,mulai,selesai,aktif from public.aturan_potongan_spa where konfigurasi_id=sumber;
 end if;
 return new;
end $$;
create trigger salin_aturan_spa_setelah_rancangan after insert on public.konfigurasi_pmb for each row execute function public.salin_aturan_potongan_spa();

create function public.hitung_ulang_potongan_spa(p_harga jsonb,p_nominal bigint,p_nama text,p_sumber text) returns jsonb language plpgsql immutable set search_path='' as $$
declare ipi bigint;umum bigint;bersih bigint;baris jsonb:='[]';jadwal jsonb:='[]';item jsonb;nominal bigint;terbagi bigint:=0;total bigint:=0;awal bigint:=0;urut int;jumlah int;
begin
 ipi:=(p_harga->>'ipi_awal')::bigint;
 if ipi is null or jsonb_array_length(p_harga->'jadwal_ipi')=0 then raise exception 'Tidak ada IPI pada pendaftaran ini'; end if;
 if p_nominal<0 or p_nominal>ipi then raise exception 'Potongan di luar nilai IPI'; end if;
 umum:=coalesce((p_harga->>'potongan_umum_asli')::bigint,(p_harga->>'potongan_umum')::bigint,(p_harga->>'potongan_ipi')::bigint,0);
 bersih:=ipi-p_nominal;jumlah:=jsonb_array_length(p_harga->'jadwal_ipi');
 for item in select value from jsonb_array_elements(p_harga->'jadwal_ipi') loop
  urut:=(item->>'urut')::int;
  nominal:=case when urut=jumlah then bersih-terbagi else round(bersih*(item->>'persen')::numeric/100)::bigint end;
  terbagi:=terbagi+nominal;
  jadwal:=jadwal||jsonb_build_array(item||jsonb_build_object('nominal',nominal));
 end loop;
 for item in select value from jsonb_array_elements(p_harga->'rincian') loop
  if left(item->>'kode',4)='ipi_' then
   select (value->>'nominal')::bigint into nominal from jsonb_array_elements(jadwal) where value->>'urut'=substring(item->>'kode' from 5);
   item:=item||jsonb_build_object('nominal',nominal);
  else nominal:=(item->>'nominal')::bigint; end if;
  total:=total+nominal;
  if (item->>'pertama')::boolean then awal:=awal+nominal; end if;
  baris:=baris||jsonb_build_array(item);
 end loop;
 return (p_harga-'nama_potongan_khusus'-'potongan_keterangan_khusus'-'estimasi_potongan')||jsonb_build_object(
  'potongan_umum_asli',umum,'potongan_umum',case when p_sumber='umum' then umum else 0 end,
  'potongan_khusus',case when p_sumber='umum' then 0 else p_nominal end,'potongan_ipi',p_nominal,'ipi_bersih',bersih,
  'jadwal_ipi',jadwal,'rincian',baris,'tagihan_pertama',awal,'semester_1',total,
  'jenis_potongan_terpilih',p_sumber
 )||case when p_sumber='umum' then '{}'::jsonb else jsonb_build_object('nama_potongan_khusus',p_nama) end;
end $$;

create or replace function public.pratinjau_potongan_ipi(p_pendaftaran uuid,p_skema uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.pendaftaran%rowtype;s public.skema_potongan_ipi%rowtype;ipi bigint;nominal bigint;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran;
 if not found or p.status='ditolak' then raise exception 'Pendaftaran tidak tersedia'; end if;
 if p.rincian_biaya ? 'skema_khusus' or coalesce(jsonb_array_length(p.rincian_biaya->'jadwal_ipi'),0)=0 then raise exception 'Pendaftaran ini tidak memakai angsuran IPI'; end if;
 select * into s from public.skema_potongan_ipi where id=p_skema and aktif;
 if not found then raise exception 'Skema potongan tidak aktif'; end if;
 ipi:=(p.rincian_biaya->>'ipi_awal')::bigint;
 nominal:=case when s.jenis='persen' then round(ipi*s.nilai/100)::bigint else s.nilai::bigint end;
 return (public.hitung_ulang_potongan_spa(p.rincian_biaya,nominal,s.nama,'khusus')-'aturan_terpilih_id')||jsonb_build_object('aturan_terpilih_id',null,'potongan_keterangan_khusus',s.keterangan,'keputusan_admin',true,'status_potongan','terverifikasi');
end $$;

create function public.simulasi_potongan_spa(p_konfigurasi uuid,p_prodi text,p_seleksi text,p_alumni boolean) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare harga jsonb;ipi bigint;umum bigint;pilihan public.aturan_potongan_spa%rowtype;nominal bigint;opsi jsonb:='[]';r record;rekomendasi bigint;hasil jsonb;
begin
 harga:=public.hitung_biaya_pmb(p_konfigurasi,p_prodi);
 if harga is null then return null; end if;
 if coalesce(jsonb_array_length(harga->'jadwal_ipi'),0)=0 then return jsonb_build_object('harga',harga,'opsi','[]'::jsonb); end if;
 ipi:=(harga->>'ipi_awal')::bigint;umum:=(harga->>'potongan_ipi')::bigint;rekomendasi:=umum;
 opsi:=jsonb_build_array(jsonb_build_object('id',null,'nama','Potongan umum','nominal',umum,'dasar','umum'));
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

create function public.kirim_pendaftaran_dengan_klaim(p_konfigurasi uuid,p_prodi text,p_seleksi text,p_kuliah text,p_nama text,p_telepon text,p_sekolah text,p_harga jsonb,p_alumni boolean,p_identitas_alumni text) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;sim jsonb;estimasi jsonb;
begin
 if coalesce(p_alumni,false) and length(trim(coalesce(p_identitas_alumni,'')))<3 then raise exception 'Isi NIM atau identitas alumni UTDI'; end if;
 sim:=public.simulasi_potongan_spa(p_konfigurasi,p_prodi,p_seleksi,p_alumni);
 v:=public.kirim_pendaftaran(p_konfigurasi,p_prodi,p_seleksi,p_kuliah,p_nama,p_telepon,p_sekolah,p_harga);
 if (sim->>'menunggu_verifikasi')::boolean then estimasi:=jsonb_build_object('nama',sim->'harga'->'nama_potongan_khusus','potongan_ipi',sim->'harga'->'potongan_ipi','tagihan_pertama',sim->'harga'->'tagihan_pertama','semester_1',sim->'harga'->'semester_1'); end if;
 update public.pendaftaran set alumni_utdi=coalesce(p_alumni,false),identitas_alumni=case when p_alumni then trim(p_identitas_alumni) else '' end,
 rincian_biaya=rincian_biaya||jsonb_build_object('status_potongan','menunggu_verifikasi','estimasi_potongan',estimasi) where id=v;
 return v;
end $$;

create function public.verifikasi_dasar_spa(p_pendaftaran uuid,p_seleksi_layak boolean,p_alumni_layak boolean,p_catatan text) returns void language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype;h jsonb;ipi bigint;terbaik bigint;r record;pilihan uuid;nama text;t public.tagihan%rowtype;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 if p_seleksi_layak is null or p_alumni_layak is null or length(trim(coalesce(p_catatan,'')))<5 then raise exception 'Lengkapi hasil dan catatan verifikasi'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran for update;
 if not found or p.status='ditolak' then raise exception 'Pendaftaran tidak tersedia'; end if;
 if p_alumni_layak and not p.alumni_utdi then raise exception 'Calon tidak mengajukan klaim alumni'; end if;
 select * into t from public.tagihan where pendaftaran_id=p.id and jenis='kuliah_pertama' for update;
 if found and t.status<>'belum_bayar' then raise exception 'Tagihan kuliah pertama sudah diproses; perlu rekonsiliasi'; end if;
 h:=p.rincian_biaya;
 if h ? 'skema_khusus' or coalesce(jsonb_array_length(h->'jadwal_ipi'),0)=0 then raise exception 'Pendaftaran ini tidak memakai IPI'; end if;
 ipi:=(h->>'ipi_awal')::bigint;terbaik:=coalesce((h->>'potongan_umum_asli')::bigint,(h->>'potongan_umum')::bigint,(h->>'potongan_ipi')::bigint,0);
 for r in select a.*,least(ipi,case when a.jenis='persen' then round(ipi*a.nilai/100)::bigint else a.nilai::bigint end) as nominal_hitung
  from public.aturan_potongan_spa a where a.konfigurasi_id=p.konfigurasi_id and a.kode_prodi=p.kode_prodi and a.aktif
  and (a.mulai is null or (p.dikirim_pada at time zone 'Asia/Jakarta')::date>=a.mulai) and (a.selesai is null or (p.dikirim_pada at time zone 'Asia/Jakarta')::date<=a.selesai)
  and ((a.dasar='seleksi' and a.kode_seleksi=p.dasar_seleksi and p_seleksi_layak) or (a.dasar='alumni' and p.alumni_utdi and p_alumni_layak))
  order by nominal_hitung desc,a.dibuat_pada,a.id loop
  if r.nominal_hitung>terbaik then terbaik:=r.nominal_hitung;pilihan:=r.id;nama:=r.nama; end if;
 end loop;
 update public.pendaftaran set seleksi_terverifikasi=p_seleksi_layak,alumni_terverifikasi=p_alumni_layak where id=p.id;
 insert into public.riwayat_verifikasi_spa(pendaftaran_id,petugas_id,seleksi_layak,alumni_layak,catatan,aturan_rekomendasi) values(p.id,auth.uid(),p_seleksi_layak,p_alumni_layak,trim(p_catatan),pilihan);
 if coalesce(h->>'jenis_potongan_terpilih','')='khusus' or coalesce((h->>'keputusan_admin')::boolean,false) then
  update public.pendaftaran set rincian_biaya=rincian_biaya||jsonb_build_object('rekomendasi_aturan_id',pilihan,'status_potongan','terverifikasi') where id=p.id;
 else
  h:=public.hitung_ulang_potongan_spa(h,terbaik,nama,case when pilihan is null then 'umum' else 'aturan' end)||jsonb_build_object('rekomendasi_aturan_id',pilihan,'aturan_terpilih_id',pilihan,'status_potongan','terverifikasi');
  update public.pendaftaran set rincian_biaya=h where id=p.id;
  if t.id is not null then update public.tagihan set nominal=(h->>'tagihan_pertama')::bigint where id=t.id; end if;
 end if;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'Verifikasi dasar potongan SPA: '||trim(p_catatan),auth.uid());
end $$;

create function public.pratinjau_aturan_spa(p_pendaftaran uuid,p_aturan uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.pendaftaran%rowtype;a public.aturan_potongan_spa%rowtype;h jsonb;ipi bigint;nominal bigint;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran;
 if not found or p.status='ditolak' then raise exception 'Pendaftaran tidak tersedia'; end if;
 if p.seleksi_terverifikasi is null then raise exception 'Operator belum memverifikasi dasar potongan'; end if;
 h:=p.rincian_biaya;ipi:=(h->>'ipi_awal')::bigint;
 if p_aturan is null then
  nominal:=coalesce((h->>'potongan_umum_asli')::bigint,(h->>'potongan_umum')::bigint,(h->>'potongan_ipi')::bigint,0);
  return public.hitung_ulang_potongan_spa(h,nominal,null,'umum')||jsonb_build_object('aturan_terpilih_id',null,'status_potongan','terverifikasi','keputusan_admin',true);
 end if;
 select * into a from public.aturan_potongan_spa where id=p_aturan and konfigurasi_id=p.konfigurasi_id and kode_prodi=p.kode_prodi and aktif;
 if not found or not ((a.dasar='seleksi' and a.kode_seleksi=p.dasar_seleksi and p.seleksi_terverifikasi) or (a.dasar='alumni' and p.alumni_utdi and p.alumni_terverifikasi)) then raise exception 'Aturan tidak berlaku atau belum terverifikasi untuk calon ini'; end if;
 if (a.mulai is not null and (p.dikirim_pada at time zone 'Asia/Jakarta')::date<a.mulai) or (a.selesai is not null and (p.dikirim_pada at time zone 'Asia/Jakarta')::date>a.selesai) then raise exception 'Aturan di luar masa berlaku'; end if;
 nominal:=least(ipi,case when a.jenis='persen' then round(ipi*a.nilai/100)::bigint else a.nilai::bigint end);
 return public.hitung_ulang_potongan_spa(h,nominal,a.nama,'aturan')||jsonb_build_object('aturan_terpilih_id',a.id,'status_potongan','terverifikasi','keputusan_admin',true);
end $$;
create function public.tetapkan_aturan_spa(p_pendaftaran uuid,p_aturan uuid,p_alasan text,p_pratinjau jsonb) returns void language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype;baru jsonb;t public.tagihan%rowtype;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 if length(trim(coalesce(p_alasan,'')))<5 then raise exception 'Isi alasan perubahan keputusan'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran for update;
 if not found then raise exception 'Pendaftaran tidak ditemukan'; end if;
 select * into t from public.tagihan where pendaftaran_id=p.id and jenis='kuliah_pertama' for update;
 if found and t.status<>'belum_bayar' then raise exception 'Tagihan sedang diproses atau sudah dibayar; perlu rekonsiliasi'; end if;
 baru:=public.pratinjau_aturan_spa(p_pendaftaran,p_aturan);
 if baru is distinct from p_pratinjau then raise exception 'Pratinjau berubah. Muat ulang'; end if;
 insert into public.riwayat_potongan_ipi(pendaftaran_id,skema_id,aturan_id,sebelum,sesudah,alasan,admin_id) values(p.id,null,p_aturan,p.rincian_biaya,baru,trim(p_alasan),auth.uid());
 update public.pendaftaran set rincian_biaya=baru where id=p.id;
 if t.id is not null then update public.tagihan set nominal=(baru->>'tagihan_pertama')::bigint where id=t.id; end if;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'Keputusan potongan SPA admin: '||trim(p_alasan),auth.uid());
end $$;

create or replace function public.proses_pendaftaran(p_id uuid,p_status text,p_catatan text) returns void language plpgsql security definer set search_path='' as $$
declare r public.pendaftaran%rowtype;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 select * into r from public.pendaftaran where id=p_id for update;
 if not found or r.status in ('diterima','ditolak') or p_status not in ('diperiksa','diterima','ditolak') then raise exception 'Perubahan status tidak valid'; end if;
 if p_status='diterima' and coalesce(jsonb_array_length(r.rincian_biaya->'jadwal_ipi'),0)>0 and r.seleksi_terverifikasi is null then raise exception 'Verifikasi dasar potongan SPA sebelum menerima pendaftar'; end if;
 update public.pendaftaran set status=p_status,diterima_pada=case when p_status='diterima' then now() end where id=p_id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p_id,p_status,coalesce(p_catatan,''),auth.uid());
 if p_status='diterima' then insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo) values(p_id,'kuliah_pertama',(r.rincian_biaya->>'tagihan_pertama')::bigint,now()+interval '30 days'); end if;
end $$;

revoke all on function public.simpan_aturan_potongan_spa(uuid,uuid,text,text,text,text,text,numeric,text,date,date,boolean),public.hitung_ulang_potongan_spa(jsonb,bigint,text,text),public.simulasi_potongan_spa(uuid,text,text,boolean),public.kirim_pendaftaran_dengan_klaim(uuid,text,text,text,text,text,text,jsonb,boolean,text),public.verifikasi_dasar_spa(uuid,boolean,boolean,text),public.pratinjau_aturan_spa(uuid,uuid),public.tetapkan_aturan_spa(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.simpan_aturan_potongan_spa(uuid,uuid,text,text,text,text,text,numeric,text,date,date,boolean),public.kirim_pendaftaran_dengan_klaim(uuid,text,text,text,text,text,text,jsonb,boolean,text),public.verifikasi_dasar_spa(uuid,boolean,boolean,text),public.pratinjau_aturan_spa(uuid,uuid),public.tetapkan_aturan_spa(uuid,uuid,text,jsonb) to authenticated;
grant execute on function public.simulasi_potongan_spa(uuid,text,text,boolean) to anon,authenticated;
commit;
