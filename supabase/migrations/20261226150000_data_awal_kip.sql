-- Data tambahan KIP dikumpulkan bersama pendaftaran tahap 2.
create table public.data_kip_pendaftaran (
  pendaftaran_id uuid primary key references public.pendaftaran(id) on delete cascade,
  kode_prodi_2 text not null references public.program_studi(kode),
  nisn text not null check (nisn ~ '^[0-9]{10}$'),
  jenis_kelamin text not null check (jenis_kelamin in ('L','P')),
  telepon_calon text not null,
  telepon_orang_tua text not null,
  whatsapp_orang_tua text not null,
  nomor_kk text not null check (nomor_kk ~ '^[0-9]{16}$'),
  nama_ibu_kandung text not null,
  rt text not null,
  rw text not null,
  dusun text not null,
  nilai_rapor_4 numeric(5,2) not null check (nilai_rapor_4 between 0 and 100),
  nilai_rapor_5 numeric(5,2) not null check (nilai_rapor_5 between 0 and 100),
  nilai_rapor_6 numeric(5,2) check (nilai_rapor_6 between 0 and 100),
  prestasi_khusus text not null default '',
  dibuat_pada timestamptz not null default now()
);
alter table public.data_kip_pendaftaran enable row level security;
revoke all on public.data_kip_pendaftaran from public, anon, authenticated;
grant select on public.data_kip_pendaftaran to authenticated;
create policy baca_data_kip_pendaftaran on public.data_kip_pendaftaran
for select to authenticated using (
  exists (select 1 from public.pendaftaran p where p.id=pendaftaran_id
    and ((p.pengguna_id=(select auth.uid()) and public.calon_pmb_aktif()) or public.petugas_pmb()))
);

-- Foto dan bukti Desil mengikuti pengaturan berkas Admin, termasuk pada versi tayang saat ini.
insert into public.persyaratan_pmb
  (konfigurasi_id,jenis,nama,keterangan,jenjang,jalur,kelompok,format_berkas,wajib,urutan)
select k.id,r.jenis,r.nama,r.keterangan,'S1','non_rpl','kip',r.format_berkas,true,r.urutan
from public.konfigurasi_pmb k
cross join (values
  ('pas_foto','Pas foto calon','Foto wajah terbaru, jelas, dan berlatar polos.',array['image/jpeg','image/png']::text[],25),
  ('foto_rumah','Foto rumah tampak depan','Unggah foto bagian depan rumah tempat tinggal.',array['image/jpeg','image/png']::text[],35)
) as r(jenis,nama,keterangan,format_berkas,urutan)
where k.status in ('terbit','rancangan')
  and not exists (select 1 from public.persyaratan_pmb x where x.konfigurasi_id=k.id and x.jenis=r.jenis and x.kelompok='kip');

create function public.kirim_pendaftaran_kip(p_data jsonb,p_harga jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_id uuid;
  v_paket public.paket_biaya_pmb%rowtype;
  v_prodi_2 text:=trim(coalesce(p_data->>'kode_prodi_2',''));
  v_nisn text:=trim(coalesce(p_data->>'nisn',''));
  v_kk text:=trim(coalesce(p_data->>'nomor_kk',''));
  v_kelamin text:=trim(coalesce(p_data->>'jenis_kelamin',''));
  v_rapor_4 numeric;
  v_rapor_5 numeric;
  v_rapor_6 numeric;
begin
  if not public.calon_pmb_aktif() then raise exception 'Masuk sebagai calon mahasiswa aktif'; end if;
  select * into v_paket from public.paket_biaya_pmb
    where id=nullif(p_data->>'paket_biaya_id','')::uuid
      and konfigurasi_id=nullif(p_data->>'konfigurasi_id','')::uuid
      and kode_prodi=p_data->>'kode_prodi' and kelompok='kip' and hasil='menunggu' and aktif;
  if not found then raise exception 'Paket KIP tidak tersedia untuk Prodi 1'; end if;
  if v_prodi_2='' or v_prodi_2=v_paket.kode_prodi or not exists (
    select 1 from public.paket_biaya_pmb p where p.konfigurasi_id=v_paket.konfigurasi_id
      and p.kode_prodi=v_prodi_2 and p.kelompok='kip' and p.hasil='menunggu' and p.aktif
      and (p.gelombang_id is null or p.gelombang_id=v_paket.gelombang_id)
  ) then raise exception 'Pilih Prodi 2 KIP yang berbeda dan tersedia'; end if;
  if v_nisn !~ '^[0-9]{10}$' or v_kk !~ '^[0-9]{16}$' or
    p_data->>'jenis_identitas'<>'nik' or v_kelamin not in ('L','P') then
    raise exception 'Periksa NISN, nomor KK, NIK, dan jenis kelamin'; end if;
  if length(trim(coalesce(p_data->>'npsn','')))=0 or length(trim(coalesce(p_data->>'nama_ibu_kandung','')))<3 or
    length(trim(coalesce(p_data->>'rt','')))=0 or length(trim(coalesce(p_data->>'rw','')))=0 or
    length(trim(coalesce(p_data->>'dusun','')))=0 or
    length(trim(coalesce(p_data->>'telepon_calon','')))<8 or
    length(trim(coalesce(p_data->>'telepon_orang_tua','')))<8 or
    length(trim(coalesce(p_data->>'whatsapp_orang_tua','')))<8 then
    raise exception 'Lengkapi data alamat, keluarga, dan kontak KIP'; end if;
  if coalesce(p_data->>'nilai_rapor_4','') !~ '^[0-9]{1,3}([.][0-9]{1,2})?$' or
    coalesce(p_data->>'nilai_rapor_5','') !~ '^[0-9]{1,3}([.][0-9]{1,2})?$' or
    (nullif(p_data->>'nilai_rapor_6','') is not null and p_data->>'nilai_rapor_6' !~ '^[0-9]{1,3}([.][0-9]{1,2})?$') then
    raise exception 'Nilai rata-rata rapor harus angka 0 sampai 100'; end if;
  v_rapor_4:=(p_data->>'nilai_rapor_4')::numeric;
  v_rapor_5:=(p_data->>'nilai_rapor_5')::numeric;
  v_rapor_6:=nullif(p_data->>'nilai_rapor_6','')::numeric;
  if v_rapor_4>100 or v_rapor_5>100 or v_rapor_6>100 then raise exception 'Nilai rata-rata rapor maksimal 100'; end if;
  v_id:=public.kirim_pendaftaran_tahap2(p_data,p_harga);
  insert into public.data_kip_pendaftaran
    (pendaftaran_id,kode_prodi_2,nisn,jenis_kelamin,telepon_calon,telepon_orang_tua,whatsapp_orang_tua,
     nomor_kk,nama_ibu_kandung,rt,rw,dusun,nilai_rapor_4,nilai_rapor_5,nilai_rapor_6,prestasi_khusus)
  values (v_id,v_prodi_2,v_nisn,v_kelamin,trim(p_data->>'telepon_calon'),trim(p_data->>'telepon_orang_tua'),
    trim(p_data->>'whatsapp_orang_tua'),v_kk,trim(p_data->>'nama_ibu_kandung'),trim(p_data->>'rt'),
    trim(p_data->>'rw'),trim(p_data->>'dusun'),v_rapor_4,v_rapor_5,v_rapor_6,
    left(trim(coalesce(p_data->>'prestasi_khusus','')),1000));
  return v_id;
end $$;
revoke all on function public.kirim_pendaftaran_kip(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.kirim_pendaftaran_kip(jsonb,jsonb) to authenticated;

-- Semua jalur penulisan pendaftaran KIP harus membawa data tambahan dalam transaksi yang sama.
create function public.wajib_data_kip_pendaftaran() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists (select 1 from public.paket_biaya_pmb b where b.id=new.paket_biaya_id and b.kelompok='kip')
     and not exists (select 1 from public.data_kip_pendaftaran d where d.pendaftaran_id=new.id) then
    raise exception 'Data tambahan KIP Kuliah belum lengkap';
  end if;
  return new;
end $$;
revoke all on function public.wajib_data_kip_pendaftaran() from public,anon,authenticated;
create constraint trigger wajib_data_kip_setelah_daftar
after insert on public.pendaftaran deferrable initially deferred
for each row execute function public.wajib_data_kip_pendaftaran();

