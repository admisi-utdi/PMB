-- DRAF: sesudah fondasi, akses baca, dan pengajuan calon. Jangan aktifkan sebelum diuji di staging.
begin;

create function public.rpl_detail_pengajuan(p_pengajuan uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',j.id,'status',j.status,'kasusA1',j.kasus_a1,
  'statusPerkawinan',j.status_perkawinan,'kebangsaan',j.kebangsaan,'alamatKtp',j.alamat_ktp,
  'kodePos',j.kode_pos,'pendidikanTerakhir',j.pendidikan_terakhir,'institusiAsal',j.institusi_asal,
  'prodiAsal',j.prodi_asal,'tahunLulus',j.tahun_lulus,'instansiPekerjaan',j.instansi_pekerjaan,
  'teleponRumah',j.telepon_rumah,'teleponKantor',j.telepon_kantor,'dasarRekognisi',j.dasar_rekognisi,
  'riwayatPekerjaan',j.riwayat_pekerjaan,'kategoriAsal',j.kategori_asal,
  'berkas', (select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'jenis',b.jenis,'kategori',b.kategori,
   'versi',b.versi,'nama',b.nama_asli,'status',b.status,'catatan',b.catatan) order by b.jenis,b.versi),'[]'::jsonb)
   from pmb_private.rpl_berkas b where b.pengajuan_id=j.id))
 from pmb_private.rpl_pengajuan j join public.pengguna u on u.id=auth.uid() and u.aktif
 where j.id=p_pengajuan and exists(select 1 from pmb_private.rpl_pengaturan where aktif)
 and ((u.peran='calon' and j.pengguna_id=u.id)
  or (u.peran in ('admin','operator') and public.petugas_pmb())
  or (u.peran='kaprodi' and auth.jwt()->>'aal'='aal2' and exists(
   select 1 from pmb_private.rpl_akses_prodi a where a.pengguna_id=u.id and a.kode_prodi=j.kode_prodi and a.aktif)));
$$;
revoke all on function public.rpl_detail_pengajuan(uuid) from public,anon;
grant execute on function public.rpl_detail_pengajuan(uuid) to authenticated;

create function public.rpl_akses_berkas(p_berkas uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('lokasi',b.lokasi,'nama',b.nama_asli)
 from pmb_private.rpl_berkas b join pmb_private.rpl_pengajuan j on j.id=b.pengajuan_id
 join public.pengguna u on u.id=auth.uid() and u.aktif
 where b.id=p_berkas and exists(select 1 from pmb_private.rpl_pengaturan where aktif)
 and ((u.peran='calon' and j.pengguna_id=u.id)
  or (u.peran in ('admin','operator') and public.petugas_pmb())
  or (u.peran='kaprodi' and auth.jwt()->>'aal'='aal2' and exists(
   select 1 from pmb_private.rpl_akses_prodi a where a.pengguna_id=u.id and a.kode_prodi=j.kode_prodi and a.aktif)));
$$;
revoke all on function public.rpl_akses_berkas(uuid) from public,anon;
grant execute on function public.rpl_akses_berkas(uuid) to authenticated;

create function public.rpl_catat_berkas(p_pengajuan uuid,p_jenis text,p_kategori text,p_lokasi text,p_nama text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_j pmb_private.rpl_pengajuan%rowtype; v_id uuid; v_versi integer; v_asesmen uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.pengguna where id=auth.uid() and peran='calon' and aktif)
  then raise exception 'Sesi calon diperlukan.'; end if;
 if not exists(select 1 from pmb_private.rpl_pengaturan where aktif) then raise exception 'RPL belum aktif.'; end if;
 select * into v_j from pmb_private.rpl_pengajuan where id=p_pengajuan and pengguna_id=auth.uid() for update;
 if not found or v_j.status not in ('menunggu_berkas','revisi_berkas','peninjauan') then
  raise exception 'Berkas tidak dapat diunggah pada tahap ini.'; end if;
 if p_kategori not in ('awal','susulan') or p_kategori is null or
  (v_j.status='peninjauan') is distinct from (p_kategori='susulan') or
  p_jenis !~ '^(a1_(ijazah|pindah|pengunduran_diri)|a([2-9]|1[0-6])|bukti_tambahan)$' or
  p_lokasi !~ ('^'||auth.uid()::text||'/rpl/'||p_pengajuan::text||'/[a-f0-9-]+[.](pdf|jpg|png)$') or
  length(coalesce(p_nama,'')) not between 1 and 180 then raise exception 'Identitas berkas tidak valid.'; end if;
 if not exists(select 1 from pmb_private.rpl_jenis_dokumen_asesmen
  where kode=p_jenis and aktif) then raise exception 'Jenis berkas tidak aktif.'; end if;
 if not exists(select 1 from storage.objects o join pmb_private.rpl_jenis_dokumen_asesmen d on d.kode=p_jenis
  where o.bucket_id='berkas-pmb' and o.name=p_lokasi and o.metadata->>'mimetype'=any(d.format_berkas)) then
  raise exception 'Berkas belum ada atau format tidak sesuai.'; end if;
 select coalesce(max(versi),0)+1 into v_versi from pmb_private.rpl_berkas
  where pengajuan_id=p_pengajuan and kategori=p_kategori and jenis=p_jenis;
 if p_kategori='susulan' then
  select id into v_asesmen from pmb_private.rpl_asesmen where pengajuan_id=p_pengajuan
   and status='ditinjau_ulang' order by versi desc limit 1;
  if v_asesmen is null then raise exception 'Versi hasil peninjauan tidak tersedia.'; end if;
 end if;
 insert into pmb_private.rpl_berkas(pengajuan_id,asesmen_id,kategori,jenis,versi,nama_asli,lokasi,pengunggah_id)
 values(p_pengajuan,v_asesmen,p_kategori,p_jenis,v_versi,p_nama,p_lokasi,auth.uid()) returning id into v_id;
 insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
 values(p_pengajuan,auth.uid(),'unggah_berkas',jsonb_build_object('berkas_id',v_id,'jenis',p_jenis,'versi',v_versi));
 return v_id;
end $$;
revoke all on function public.rpl_catat_berkas(uuid,text,text,text,text) from public,anon;
grant execute on function public.rpl_catat_berkas(uuid,text,text,text,text) to authenticated;

create function public.rpl_lanjut_tahap(p_pengajuan uuid,p_tindakan text,p_catatan text default null)
returns text language plpgsql security definer set search_path='' as $$
declare v_j pmb_private.rpl_pengajuan%rowtype; v_p public.pendaftaran%rowtype; v_status text; v_a1 text;
begin
 select * into v_j from pmb_private.rpl_pengajuan where id=p_pengajuan for update;
 if not found or not exists(select 1 from pmb_private.rpl_pengaturan where aktif) then raise exception 'Pengajuan tidak tersedia.'; end if;
 select * into v_p from public.pendaftaran where id=v_j.pendaftaran_id;
 if p_tindakan='validasi_biaya' and v_j.status='validasi_biaya_pendaftaran' and public.petugas_pmb() then
  if not exists(select 1 from public.tagihan where pendaftaran_id=v_p.id and jenis='pendaftaran' and aktif and status='lunas')
   then raise exception 'Biaya pendaftaran belum lunas.'; end if;
  v_status:='menunggu_berkas';
 elsif p_tindakan='kirim_berkas' and v_j.status in ('menunggu_berkas','revisi_berkas') and
  auth.uid()=v_j.pengguna_id and exists(select 1 from public.pengguna where id=auth.uid() and peran='calon' and aktif) then
  v_a1:=case v_j.kasus_a1 when 'lulusan' then 'a1_ijazah' when 'pindahan' then 'a1_pindah'
   when 'mengundurkan_diri' then 'a1_pengunduran_diri' end;
  if v_a1 is null or not exists(select 1 from pmb_private.rpl_berkas b where b.pengajuan_id=v_j.id and b.kategori='awal'
   and b.jenis=v_a1 and b.versi=(select max(x.versi) from pmb_private.rpl_berkas x where x.pengajuan_id=b.pengajuan_id and x.kategori=b.kategori and x.jenis=b.jenis))
   then raise exception 'Berkas A1 sesuai kasus calon wajib diunggah.'; end if;
  if v_j.dasar_rekognisi in ('transfer','keduanya') and not exists(select 1 from pmb_private.rpl_berkas b
   where b.pengajuan_id=v_j.id and b.kategori='awal' and b.jenis='a2'
   and b.versi=(select max(x.versi) from pmb_private.rpl_berkas x where x.pengajuan_id=b.pengajuan_id and x.kategori=b.kategori and x.jenis=b.jenis))
   then raise exception 'Berkas A2 transkrip asal wajib untuk transfer SKS.'; end if;
  if exists(select 1 from pmb_private.rpl_jenis_dokumen_asesmen d where d.wajib and d.aktif
   and d.kode ~ '^a([3-9]|1[0-6])$' and not exists(select 1 from pmb_private.rpl_berkas b
    where b.pengajuan_id=v_j.id and b.kategori='awal' and b.jenis=d.kode))
   then raise exception 'Dokumen wajib tambahan belum diunggah.'; end if;
  if exists(select 1 from pmb_private.rpl_berkas b where b.pengajuan_id=v_j.id and b.status='perbaiki' and
   b.versi=(select max(x.versi) from pmb_private.rpl_berkas x where x.pengajuan_id=b.pengajuan_id and x.kategori=b.kategori and x.jenis=b.jenis))
   then raise exception 'Berkas yang diminta perbaikan belum diganti.'; end if;
  v_status:='verifikasi_berkas';
 elsif p_tindakan='minta_perbaikan' and v_j.status='verifikasi_berkas' and public.petugas_pmb() then
  if nullif(btrim(coalesce(p_catatan,'')),'') is null then raise exception 'Catatan perbaikan wajib diisi.'; end if;
  if not exists(select 1 from pmb_private.rpl_berkas b where b.pengajuan_id=v_j.id and b.status='perbaiki'
   and b.versi=(select max(x.versi) from pmb_private.rpl_berkas x where x.pengajuan_id=b.pengajuan_id
    and x.kategori=b.kategori and x.jenis=b.jenis)) then raise exception 'Tandai berkas yang perlu diperbaiki.'; end if;
  v_status:='revisi_berkas';
 elsif p_tindakan='teruskan_asesmen' and v_j.status='verifikasi_berkas' and public.petugas_pmb() then
  if v_j.kurikulum_id is null or exists(select 1 from pmb_private.rpl_berkas where pengajuan_id=v_j.id and status<>'sesuai'
   and (pengajuan_id,kategori,jenis,versi) in (select pengajuan_id,kategori,jenis,max(versi) from pmb_private.rpl_berkas where pengajuan_id=v_j.id group by 1,2,3))
   then raise exception 'Kurikulum atau pemeriksaan berkas belum lengkap.'; end if;
  v_status:='asesmen';
 elsif p_tindakan='teruskan_peninjauan' and v_j.status='peninjauan' and public.petugas_pmb() then
  if not exists(select 1 from pmb_private.rpl_berkas b join pmb_private.rpl_asesmen a on a.id=b.asesmen_id
   where b.pengajuan_id=v_j.id and b.kategori='susulan' and a.versi=(select max(versi) from pmb_private.rpl_asesmen
    where pengajuan_id=v_j.id)) then raise exception 'Bukti susulan peninjauan belum diunggah.'; end if;
  if exists(select 1 from pmb_private.rpl_berkas b where b.pengajuan_id=v_j.id and b.kategori='susulan'
   and b.status<>'sesuai' and b.versi=(select max(x.versi) from pmb_private.rpl_berkas x
    where x.pengajuan_id=b.pengajuan_id and x.kategori=b.kategori and x.jenis=b.jenis))
   then raise exception 'Bukti susulan belum dinyatakan sesuai.'; end if;
  v_status:='asesmen';
 else raise exception 'Tindakan tidak sah untuk tahap atau peran ini.'; end if;
 update pmb_private.rpl_pengajuan set status=v_status where id=p_pengajuan;
 insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
 values(p_pengajuan,auth.uid(),p_tindakan,jsonb_build_object('dari',v_j.status,'ke',v_status,'catatan',p_catatan));
 return v_status;
end $$;
revoke all on function public.rpl_lanjut_tahap(uuid,text,text) from public,anon;
grant execute on function public.rpl_lanjut_tahap(uuid,text,text) to authenticated;

create function public.rpl_periksa_berkas(p_berkas uuid,p_status text,p_catatan text default null)
returns void language plpgsql security definer set search_path='' as $$
declare v_b pmb_private.rpl_berkas%rowtype; v_j pmb_private.rpl_pengajuan%rowtype;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas PMB.'; end if;
 select * into v_b from pmb_private.rpl_berkas where id=p_berkas for update;
 if not found then raise exception 'Berkas tidak tersedia.'; end if;
 select * into v_j from pmb_private.rpl_pengajuan where id=v_b.pengajuan_id for update;
 if v_j.status not in ('verifikasi_berkas','peninjauan') or
  (v_j.status='peninjauan' and v_b.kategori<>'susulan') or
  p_status not in ('sesuai','perbaiki') or p_status is null or
  (p_status='perbaiki' and nullif(btrim(coalesce(p_catatan,'')),'') is null) then
  raise exception 'Pemeriksaan berkas tidak valid.'; end if;
 if exists(select 1 from pmb_private.rpl_berkas where pengajuan_id=v_b.pengajuan_id and kategori=v_b.kategori
  and jenis=v_b.jenis and versi>v_b.versi) then raise exception 'Periksa versi berkas terbaru.'; end if;
 update pmb_private.rpl_berkas set status=p_status,catatan=nullif(btrim(p_catatan),''),
  pemeriksa_id=auth.uid(),diperiksa_pada=now() where id=p_berkas;
 insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
 values(v_j.id,auth.uid(),'periksa_berkas',jsonb_build_object('berkas_id',p_berkas,'status',p_status,'catatan',p_catatan));
end $$;
revoke all on function public.rpl_periksa_berkas(uuid,text,text) from public,anon;
grant execute on function public.rpl_periksa_berkas(uuid,text,text) to authenticated;
commit;
