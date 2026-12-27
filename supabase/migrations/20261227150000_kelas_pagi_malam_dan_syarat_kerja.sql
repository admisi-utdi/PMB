-- Kelas menyatakan waktu belajar, sedangkan surat kerja tetap wajib untuk kelas malam.
comment on column public.paket_biaya_pmb.kelas is
 'Untuk S1: reguler = kuliah pagi, karyawan = kuliah malam dengan surat keterangan kerja wajib. Jalur RPL, asal pendidikan, dan pembayaran diatur terpisah. S2 menyimpan reguler sebagai nilai teknis tanpa pilihan kelas.';
comment on column public.paket_biaya_pmb.jalur is
 'Jalur akademik RPL atau non-RPL; independen dari kelas pagi/malam.';

alter table public.persyaratan_pmb add column if not exists kelas text
  check (kelas is null or kelas in ('reguler','karyawan'));
comment on column public.persyaratan_pmb.kelas is
 'Batas kelas S1. NULL berlaku bagi kedua kelas; karyawan berarti jadwal malam.';

-- Aturan lama sudah wajib, tetapi hanya terkait kelompok Non-RPL Karyawan.
update public.persyaratan_pmb r
set kelas='karyawan',
    keterangan='Wajib untuk kelas Karyawan (kuliah malam), baik RPL maupun Non-RPL.'
from public.konfigurasi_pmb k
where k.id=r.konfigurasi_id and k.status in ('terbit','rancangan')
  and r.jenis='surat_kerja' and r.jenjang='S1' and r.kelompok='karyawan';

-- Aturan setara untuk RPL S1 kelas malam, tanpa membebani RPL kelas pagi.
insert into public.persyaratan_pmb
 (konfigurasi_id,jenis,nama,keterangan,jenjang,jalur,kelompok,dasar_seleksi,
  kode_prodi,paket_id,klaim_s2,format_berkas,wajib,aktif,urutan,kelas)
select k.id,'surat_kerja','Surat keterangan kerja',
 'Wajib untuk kelas Karyawan (kuliah malam), baik RPL maupun Non-RPL.',
 'S1','rpl','rpl',null,null,null,null,array['application/pdf'],true,true,30,'karyawan'
from public.konfigurasi_pmb k
where k.status in ('terbit','rancangan')
  and exists(select 1 from public.paket_biaya_pmb p join public.program_studi ps on ps.kode=p.kode_prodi
             where p.konfigurasi_id=k.id and p.jalur='rpl' and p.kelas='karyawan' and ps.jenjang='S1')
  and not exists(select 1 from public.persyaratan_pmb r where r.konfigurasi_id=k.id
                 and r.jenis='surat_kerja' and r.jalur='rpl' and r.kelas='karyawan');

create or replace function public.persyaratan_untuk_pilihan(p_konfigurasi uuid,p_prodi text,p_paket uuid,p_seleksi text)
returns setof public.persyaratan_pmb language sql stable set search_path='' as $$
select r.* from public.persyaratan_pmb r
join public.program_studi ps on ps.kode=p_prodi
left join public.paket_biaya_pmb p on p.id=p_paket and p.konfigurasi_id=p_konfigurasi and p.kode_prodi=p_prodi and p.aktif
where r.konfigurasi_id=p_konfigurasi and r.aktif
 and (r.jenjang is null or r.jenjang=ps.jenjang)
 and (r.jalur is null or r.jalur=coalesce(p.jalur,'non_rpl'))
 and (r.kelompok is null or r.kelompok=coalesce(p.kelompok,'reguler'))
 and (r.kelas is null or (ps.jenjang='S1' and r.kelas=coalesce(p.kelas,'reguler')))
 and (r.dasar_seleksi is null or r.dasar_seleksi=p_seleksi)
 and (r.kode_prodi is null or r.kode_prodi=p_prodi)
 and (r.paket_id is null or r.paket_id=p_paket)
order by r.urutan,r.nama;
$$;

create or replace function public.persyaratan_untuk_pilihan_klaim(p_konfigurasi uuid,p_prodi text,p_paket uuid,p_seleksi text,p_klaim_s2 text)
returns setof public.persyaratan_pmb language sql stable set search_path='' as $$
select r.* from public.persyaratan_pmb r
join public.program_studi ps on ps.kode=p_prodi
left join public.paket_biaya_pmb p on p.id=p_paket and p.konfigurasi_id=p_konfigurasi and p.kode_prodi=p_prodi and p.aktif
where r.konfigurasi_id=p_konfigurasi and r.aktif
 and (r.jenjang is null or r.jenjang=ps.jenjang)
 and (r.jalur is null or r.jalur=coalesce(p.jalur,'non_rpl'))
 and (r.kelompok is null or r.kelompok=coalesce(p.kelompok,'reguler'))
 and (r.kelas is null or (ps.jenjang='S1' and r.kelas=coalesce(p.kelas,'reguler')))
 and (r.dasar_seleksi is null or r.dasar_seleksi=p_seleksi)
 and (r.kode_prodi is null or r.kode_prodi=p_prodi)
 and (r.paket_id is null or r.paket_id=p_paket)
 and (r.klaim_s2 is null or (ps.jenjang='S2' and r.klaim_s2=p_klaim_s2))
order by r.urutan,r.nama;
$$;

create or replace function public.salin_persyaratan_pmb() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_sumber uuid;
begin
 if new.status<>'rancangan' then return new; end if;
 select id into v_sumber from public.konfigurasi_pmb
 where id<>new.id and status='terbit' order by terbit_pada desc nulls last limit 1;
 if v_sumber is null then return new; end if;
 insert into public.persyaratan_pmb
  (konfigurasi_id,jenis,nama,keterangan,jenjang,jalur,kelompok,dasar_seleksi,
   kode_prodi,paket_id,klaim_s2,format_berkas,wajib,aktif,urutan,kelas)
 select new.id,r.jenis,r.nama,r.keterangan,r.jenjang,r.jalur,r.kelompok,r.dasar_seleksi,
   r.kode_prodi,pbaru.id,r.klaim_s2,r.format_berkas,r.wajib,r.aktif,r.urutan,r.kelas
 from public.persyaratan_pmb r
 left join public.paket_biaya_pmb plama on plama.id=r.paket_id
 left join lateral (
   select p.id from public.paket_biaya_pmb p
   left join public.gelombang_pmb gl on gl.id=plama.gelombang_id
   left join public.gelombang_pmb gb on gb.id=p.gelombang_id
   where p.konfigurasi_id=new.id and p.kode_prodi=plama.kode_prodi
     and p.nama=plama.nama and p.kelompok=plama.kelompok
     and p.program is not distinct from plama.program and p.hasil=plama.hasil
     and gb.nama is not distinct from gl.nama
   order by p.id limit 1
 ) pbaru on true
 where r.konfigurasi_id=v_sumber and (r.paket_id is null or pbaru.id is not null);
 return new;
end $$;
