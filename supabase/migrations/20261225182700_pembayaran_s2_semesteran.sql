-- Tambah pembayaran semesteran S2: enam bulan pertama pada tagihan awal.
-- Potongan alumni tetap tunggal dan dikenakan atas total SPP sebelum dibagi.
alter table public.pendaftaran drop constraint if exists pendaftaran_cara_bayar_s2_check;
alter table public.pendaftaran add constraint pendaftaran_cara_bayar_s2_check
 check (cara_bayar_s2 is null or cara_bayar_s2 in ('bulanan','semesteran','lunas'));

create or replace function public.hitung_biaya_s2(p_konfigurasi uuid,p_prodi text,p_cara_bayar text,p_kategori text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_dasar jsonb; v_aturan public.aturan_biaya_s2%rowtype; v_prodi public.pengaturan_prodi%rowtype;
 v_total bigint;v_potongan bigint;v_bersih bigint;v_bulanan bigint;v_nominal bigint;v_awal bigint:=0;v_semester bigint:=0;
 v_jadwal jsonb:='[]';v_rincian jsonb:='[]';v_i integer;v_bulan text;v_nama text;
begin
 if p_cara_bayar not in ('bulanan','semesteran','lunas') or p_kategori not in ('umum','alumni','alumni_terbaik') then raise exception 'Pilihan biaya S2 tidak valid'; end if;
 if not exists(select 1 from public.program_studi where kode=p_prodi and jenjang='S2') then raise exception 'Aturan ini hanya untuk S2'; end if;
 v_dasar:=public.hitung_biaya_pmb(p_konfigurasi,p_prodi);
 if v_dasar is null then return null; end if;
 select * into v_prodi from public.pengaturan_prodi where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi;
 select * into v_aturan from public.aturan_biaya_s2 where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi;
 if not found then raise exception 'Aturan biaya S2 belum tersedia'; end if;
 if v_prodi.lama_bulan < v_aturan.bulan_awal or v_prodi.bulan_semester_1>v_prodi.lama_bulan then raise exception 'Jumlah bulan S2 tidak sesuai'; end if;
 v_total:=(v_dasar->>'proyeksi_studi')::bigint;
 v_potongan:=case p_kategori when 'alumni' then least(v_total,v_aturan.potongan_alumni)
  when 'alumni_terbaik' then round(v_total*v_aturan.potongan_terbaik_persen/100)::bigint else 0 end;
 v_nama:=case p_kategori when 'alumni' then 'Alumni UTDI' when 'alumni_terbaik' then 'Alumni UTDI · lulusan terbaik' else 'Tanpa potongan' end;
 v_bersih:=v_total-v_potongan;v_bulanan:=floor(v_bersih::numeric/v_prodi.lama_bulan)::bigint;
 for v_i in 1..v_prodi.lama_bulan loop
  v_nominal:=case when v_i=v_prodi.lama_bulan then v_bersih-v_bulanan*(v_prodi.lama_bulan-1) else v_bulanan end;
  v_bulan:=(array['Agustus','September','Oktober','November','Desember','Januari','Februari','Maret','April','Mei','Juni','Juli'])[((v_i-1)%12)+1];
  v_jadwal:=v_jadwal||jsonb_build_array(jsonb_build_object('bulan_ke',v_i,'nama','SPP '||v_bulan,'nominal',v_nominal,'pertama',(p_cara_bayar='bulanan' and v_i<=v_aturan.bulan_awal) or (p_cara_bayar='semesteran' and v_i<=v_prodi.bulan_semester_1)));
  if v_i<=v_prodi.bulan_semester_1 then
   v_semester:=v_semester+v_nominal;
   if p_cara_bayar='bulanan' then v_rincian:=v_rincian||jsonb_build_array(jsonb_build_object('kode','bulan_'||v_i,'nama','SPP '||v_bulan,'nominal',v_nominal,'pertama',v_i<=v_aturan.bulan_awal)); end if;
  end if;
  if (p_cara_bayar='bulanan' and v_i<=v_aturan.bulan_awal) or (p_cara_bayar='semesteran' and v_i<=v_prodi.bulan_semester_1) then v_awal:=v_awal+v_nominal; end if;
 end loop;
 if p_cara_bayar='semesteran' then
  v_rincian:=jsonb_build_array(jsonb_build_object('kode','s2_semester_1','nama','SPP semester 1 · '||v_prodi.bulan_semester_1||' bulan','nominal',v_awal,'pertama',true));
 end if;
 if p_cara_bayar='lunas' then
  v_awal:=v_bersih;
  v_rincian:=jsonb_build_array(jsonb_build_object('kode','s2_lunas','nama','Biaya kuliah '||v_prodi.lama_bulan||' bulan · lunas','nominal',v_bersih,'pertama',true));
 end if;
 return v_dasar||jsonb_build_object('skema_s2',true,'cara_bayar_s2',p_cara_bayar,'kategori_s2',p_kategori,
  'nama_potongan_s2',v_nama,'total_sebelum_potongan_s2',v_total,'potongan_s2',v_potongan,
  'total_setelah_potongan_s2',v_bersih,'bulanan_s2',v_bulanan,'bulan_awal_s2',v_aturan.bulan_awal,
  'lama_bulan',v_prodi.lama_bulan,'jadwal_s2',v_jadwal,'tagihan_pertama',v_awal,
  'semester_1',v_semester,'proyeksi_studi',v_bersih,'rincian',v_rincian,
  'pembayaran_bulanan',p_cara_bayar='bulanan');
end $$;

create or replace function public.hitung_biaya_s2_dari_snapshot(p_pendaftaran uuid,p_cara text,p_kategori text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_p public.pendaftaran%rowtype;v_a public.aturan_biaya_s2%rowtype;v_dasar jsonb;
 v_total bigint;v_potongan bigint;v_bersih bigint;v_bulanan bigint;v_nominal bigint;
 v_awal bigint:=0;v_semester bigint:=0;v_lama integer;v_bulan_semester integer;v_i integer;
 v_jadwal jsonb:='[]';v_rincian jsonb:='[]';v_nama text;v_bulan text;
begin
 if p_cara not in ('bulanan','semesteran','lunas') or p_kategori not in ('umum','alumni','alumni_terbaik') then raise exception 'Pilihan S2 tidak valid'; end if;
 select * into v_p from public.pendaftaran where id=p_pendaftaran;
 if not found or v_p.cara_bayar_s2 is null or v_p.paket_biaya_id is not null then raise exception 'Pendaftaran S2 tidak ditemukan'; end if;
 select * into v_a from public.aturan_biaya_s2 where konfigurasi_id=v_p.konfigurasi_id and kode_prodi=v_p.kode_prodi;
 if not found then raise exception 'Aturan S2 pada versi pendaftaran tidak ada'; end if;
 select bulan_semester_1 into v_bulan_semester from public.pengaturan_prodi where konfigurasi_id=v_p.konfigurasi_id and kode_prodi=v_p.kode_prodi;
 v_dasar:=v_p.rincian_biaya;
 v_total:=(v_dasar->>'total_sebelum_potongan_s2')::bigint;
 v_lama:=(v_dasar->>'lama_bulan')::integer;
 if v_total is null or v_lama is null or v_lama<1 or v_bulan_semester is null then raise exception 'Snapshot tarif S2 tidak lengkap'; end if;
 v_potongan:=case p_kategori when 'alumni' then least(v_total,v_a.potongan_alumni)
  when 'alumni_terbaik' then round(v_total*v_a.potongan_terbaik_persen/100)::bigint else 0 end;
 v_nama:=case p_kategori when 'alumni' then 'Alumni UTDI' when 'alumni_terbaik' then 'Alumni UTDI · lulusan terbaik' else 'Tanpa potongan' end;
 v_bersih:=v_total-v_potongan;v_bulanan:=floor(v_bersih::numeric/v_lama)::bigint;
 for v_i in 1..v_lama loop
  v_nominal:=case when v_i=v_lama then v_bersih-v_bulanan*(v_lama-1) else v_bulanan end;
  v_bulan:=(array['Agustus','September','Oktober','November','Desember','Januari','Februari','Maret','April','Mei','Juni','Juli'])[((v_i-1)%12)+1];
  v_jadwal:=v_jadwal||jsonb_build_array(jsonb_build_object('bulan_ke',v_i,'nama','SPP '||v_bulan,'nominal',v_nominal,'pertama',(p_cara='bulanan' and v_i<=v_a.bulan_awal) or (p_cara='semesteran' and v_i<=v_bulan_semester)));
  if v_i<=v_bulan_semester then
   v_semester:=v_semester+v_nominal;
   if p_cara='bulanan' then v_rincian:=v_rincian||jsonb_build_array(jsonb_build_object('kode','bulan_'||v_i,'nama','SPP '||v_bulan,'nominal',v_nominal,'pertama',v_i<=v_a.bulan_awal)); end if;
  end if;
  if (p_cara='bulanan' and v_i<=v_a.bulan_awal) or (p_cara='semesteran' and v_i<=v_bulan_semester) then v_awal:=v_awal+v_nominal; end if;
 end loop;
 if p_cara='semesteran' then
  v_rincian:=jsonb_build_array(jsonb_build_object('kode','s2_semester_1','nama','SPP semester 1 · '||v_bulan_semester||' bulan','nominal',v_awal,'pertama',true));
 end if;
 if p_cara='lunas' then
  v_awal:=v_bersih;
  v_rincian:=jsonb_build_array(jsonb_build_object('kode','s2_lunas','nama','Biaya kuliah '||v_lama||' bulan · lunas','nominal',v_bersih,'pertama',true));
 end if;
 return v_dasar||jsonb_build_object('skema_s2',true,'cara_bayar_s2',p_cara,'kategori_s2',p_kategori,
  'nama_potongan_s2',v_nama,'total_sebelum_potongan_s2',v_total,'potongan_s2',v_potongan,
  'total_setelah_potongan_s2',v_bersih,'bulanan_s2',v_bulanan,'bulan_awal_s2',v_a.bulan_awal,
  'jadwal_s2',v_jadwal,'tagihan_pertama',v_awal,'semester_1',v_semester,'proyeksi_studi',v_bersih,
  'rincian',v_rincian,'pembayaran_bulanan',p_cara='bulanan');
end $$;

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
  if v_cara is null or v_klaim is null or v_cara not in ('bulanan','semesteran','lunas') or v_klaim not in ('umum','alumni','alumni_terbaik') then
   raise exception 'Pilih cara bayar dan kategori biaya S2'; end if;
  v_kutipan:=public.hitung_biaya_s2(v_p.konfigurasi_id,v_p.kode_prodi,v_cara,'umum');
  update public.pendaftaran set cara_bayar_s2=v_cara,klaim_biaya_s2=v_klaim,kategori_biaya_s2='umum',
   verifikasi_biaya_s2=(v_klaim='umum'),alumni_utdi=(v_klaim<>'umum'),rincian_biaya=v_kutipan where id=v;
 end if;
 return v;
end $$;


create or replace function public.tetapkan_kategori_biaya_s2(p_pendaftaran uuid,p_kategori text,p_cara_bayar text,p_catatan text)
returns void language plpgsql security definer set search_path='' as $$
declare v_p public.pendaftaran%rowtype;v_kutipan jsonb;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 if p_kategori not in ('umum','alumni','alumni_terbaik') or p_cara_bayar not in ('bulanan','semesteran','lunas') or length(trim(coalesce(p_catatan,'')))<5 then
  raise exception 'Isi kategori, cara bayar, dan alasan keputusan'; end if;
 select * into v_p from public.pendaftaran where id=p_pendaftaran for update;
 if not found or v_p.status in ('diterima','ditolak') or v_p.paket_biaya_id is not null or
  not exists(select 1 from public.program_studi where kode=v_p.kode_prodi and jenjang='S2') then
  raise exception 'Pendaftaran S2 tidak dapat diubah'; end if;
 v_kutipan:=public.hitung_biaya_s2_dari_snapshot(p_pendaftaran,p_cara_bayar,p_kategori);
 update public.pendaftaran set kategori_biaya_s2=p_kategori,cara_bayar_s2=p_cara_bayar,
  verifikasi_biaya_s2=true,alumni_terverifikasi=(p_kategori<>'umum'),rincian_biaya=v_kutipan where id=p_pendaftaran;
 insert into public.keputusan_biaya_s2(pendaftaran_id,kategori,cara_bayar,catatan,petugas_id)
 values(p_pendaftaran,p_kategori,p_cara_bayar,trim(p_catatan),auth.uid());
end $$;
