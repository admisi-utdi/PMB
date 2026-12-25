alter table public.pendaftaran
 add column cara_bayar_s2 text check (cara_bayar_s2 is null or cara_bayar_s2 in ('bulanan','lunas')),
 add column klaim_biaya_s2 text check (klaim_biaya_s2 is null or klaim_biaya_s2 in ('umum','alumni','alumni_terbaik')),
 add column kategori_biaya_s2 text check (kategori_biaya_s2 is null or kategori_biaya_s2 in ('umum','alumni','alumni_terbaik')),
 add column verifikasi_biaya_s2 boolean;

create table public.keputusan_biaya_s2 (
 id uuid primary key default gen_random_uuid(),
 pendaftaran_id uuid not null references public.pendaftaran(id),
 kategori text not null,
 cara_bayar text not null,
 catatan text not null,
 petugas_id uuid not null,
 diputuskan_pada timestamptz not null default now()
);
alter table public.keputusan_biaya_s2 enable row level security;
grant select on public.keputusan_biaya_s2 to authenticated;
create policy baca_keputusan_biaya_s2 on public.keputusan_biaya_s2 for select to authenticated using (public.petugas_pmb());

create or replace function public.kirim_pendaftaran_tahap2(p_data jsonb,p_harga jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;v_jenis text:=p_data->>'jenis_identitas';v_nomor text:=upper(trim(coalesce(p_data->>'nomor_identitas','')));
 v_tanggal date;v_p public.pendaftaran%rowtype;v_klaim text;v_cara text;v_kutipan jsonb;
begin
 if not public.calon_pmb_aktif() then raise exception 'Masuk sebagai calon mahasiswa aktif'; end if;
 if p_data is null or jsonb_typeof(p_data)<>'object' then raise exception 'Data pribadi belum lengkap'; end if;
 if v_jenis is null or v_jenis not in ('nik','paspor') or
  (v_jenis='nik' and v_nomor !~ '^[0-9]{16}$') or (v_jenis='paspor' and v_nomor !~ '^[A-Z0-9]{5,20}$') then
  raise exception 'NIK harus 16 angka atau nomor paspor 5–20 karakter'; end if;
 v_tanggal:=nullif(p_data->>'tanggal_lahir','')::date;
 if length(trim(coalesce(p_data->>'tempat_lahir',''))) < 2 or v_tanggal is null or
  v_tanggal < date '1900-01-01' or v_tanggal > current_date or
  length(trim(coalesce(p_data->>'agama',''))) < 2 or
  length(trim(coalesce(p_data->>'alamat_tinggal',''))) < 8 or
  length(trim(coalesce(p_data->>'desa_kelurahan_tinggal',''))) < 2 or
  length(trim(coalesce(p_data->>'kecamatan_tinggal',''))) < 2 or
  length(trim(coalesce(p_data->>'kabupaten_tinggal',''))) < 2 or
  length(trim(coalesce(p_data->>'provinsi_tinggal',''))) < 2 then
  raise exception 'Lengkapi tempat dan tanggal lahir, agama, serta alamat tinggal'; end if;
 v:=public.kirim_pendaftaran_dinamis(p_data,p_harga);
 update public.data_awal_pendaftaran set
  jenis_identitas=v_jenis,nomor_identitas=v_nomor,tempat_lahir=trim(p_data->>'tempat_lahir'),tanggal_lahir=v_tanggal,
  agama=trim(p_data->>'agama'),alamat_tinggal=trim(p_data->>'alamat_tinggal'),
  desa_kelurahan_tinggal=trim(p_data->>'desa_kelurahan_tinggal'),kecamatan_tinggal=trim(p_data->>'kecamatan_tinggal'),
  kabupaten_tinggal=trim(p_data->>'kabupaten_tinggal'),provinsi_tinggal=trim(p_data->>'provinsi_tinggal')
 where pendaftaran_id=v;
 select * into v_p from public.pendaftaran where id=v;
 if v_p.paket_biaya_id is null and exists(select 1 from public.program_studi where kode=v_p.kode_prodi and jenjang='S2') then
  v_cara:=p_data->>'cara_bayar_s2';v_klaim:=p_data->>'klaim_biaya_s2';
  if v_cara is null or v_klaim is null or v_cara not in ('bulanan','lunas') or v_klaim not in ('umum','alumni','alumni_terbaik') then
   raise exception 'Pilih cara bayar dan kategori biaya S2'; end if;
  v_kutipan:=public.hitung_biaya_s2(v_p.konfigurasi_id,v_p.kode_prodi,v_cara,'umum');
  update public.pendaftaran set cara_bayar_s2=v_cara,klaim_biaya_s2=v_klaim,kategori_biaya_s2='umum',
   verifikasi_biaya_s2=(v_klaim='umum'),alumni_utdi=(v_klaim<>'umum'),rincian_biaya=v_kutipan where id=v;
 end if;
 return v;
end $$;

create function public.tetapkan_kategori_biaya_s2(p_pendaftaran uuid,p_kategori text,p_cara_bayar text,p_catatan text)
returns void language plpgsql security definer set search_path='' as $$
declare v_p public.pendaftaran%rowtype;v_kutipan jsonb;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 if p_kategori not in ('umum','alumni','alumni_terbaik') or p_cara_bayar not in ('bulanan','lunas') or length(trim(coalesce(p_catatan,'')))<5 then
  raise exception 'Isi kategori, cara bayar, dan alasan keputusan'; end if;
 select * into v_p from public.pendaftaran where id=p_pendaftaran for update;
 if not found or v_p.status in ('diterima','ditolak') or v_p.paket_biaya_id is not null or
  not exists(select 1 from public.program_studi where kode=v_p.kode_prodi and jenjang='S2') then
  raise exception 'Pendaftaran S2 tidak dapat diubah'; end if;
 v_kutipan:=public.hitung_biaya_s2(v_p.konfigurasi_id,v_p.kode_prodi,p_cara_bayar,p_kategori);
 if v_kutipan is null then raise exception 'Aturan biaya S2 tidak tersedia'; end if;
 update public.pendaftaran set kategori_biaya_s2=p_kategori,cara_bayar_s2=p_cara_bayar,
  verifikasi_biaya_s2=true,alumni_terverifikasi=(p_kategori<>'umum'),rincian_biaya=v_kutipan where id=p_pendaftaran;
 insert into public.keputusan_biaya_s2(pendaftaran_id,kategori,cara_bayar,catatan,petugas_id)
 values(p_pendaftaran,p_kategori,p_cara_bayar,trim(p_catatan),auth.uid());
end $$;
revoke all on function public.tetapkan_kategori_biaya_s2(uuid,text,text,text) from public,anon;
grant execute on function public.tetapkan_kategori_biaya_s2(uuid,text,text,text) to authenticated;

create or replace function public.proses_pendaftaran(p_id uuid,p_status text,p_catatan text)
returns void language plpgsql security definer set search_path='' as $$
declare r public.pendaftaran%rowtype;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 select * into r from public.pendaftaran where id=p_id for update;
 if not found or r.status in ('diterima','ditolak') or p_status not in ('diperiksa','diterima','ditolak') then raise exception 'Perubahan status tidak valid'; end if;
 if p_status='diterima' and r.paket_biaya_id is null and coalesce(jsonb_array_length(r.rincian_biaya->'jadwal_ipi'),0)>0 and r.seleksi_terverifikasi is null then
  raise exception 'Verifikasi dasar potongan SPA sebelum menerima pendaftar'; end if;
 if p_status='diterima' and r.cara_bayar_s2 is not null and r.verifikasi_biaya_s2 is distinct from true then
  raise exception 'Verifikasi kategori biaya S2 sebelum menerima pendaftar'; end if;
 if p_status='diterima' and r.paket_biaya_id is not null and (r.rincian_biaya->>'menunggu_asesmen')::boolean then
  raise exception 'Tetapkan SKS Anvullen sebelum menerima pendaftar'; end if;
 update public.pendaftaran set status=p_status,diterima_pada=case when p_status='diterima' then now() end where id=p_id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p_id,p_status,coalesce(p_catatan,''),auth.uid());
 if p_status='diterima' then
  if r.paket_biaya_id is null then
   insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian)
   values(p_id,'kuliah_pertama',(r.rincian_biaya->>'tagihan_pertama')::bigint,
    public.batas_tagihan_pertama_pmb(r.konfigurasi_id,now(),(r.rincian_biaya->>'pembayaran_bulanan')::boolean),
    coalesce(r.rincian_biaya->'rincian','[]'::jsonb));
  else perform public.terbitkan_tagihan_awal_paket(p_id); end if;
 end if;
end $$;
