-- hasil_kaprodi adalah antrean hasil untuk Pengelola. Admisi menerima hasil
-- setelah versi tersebut diserahkan dari tahap Pengelola.
alter table pmb_private.rpl_pengajuan drop constraint rpl_pengajuan_status_check;
alter table pmb_private.rpl_pengajuan add constraint rpl_pengajuan_status_check
  check (status in ('draf','validasi_biaya_pendaftaran','menunggu_berkas','verifikasi_berkas',
    'revisi_berkas','menunggu_pengelola','asesmen','hasil_kaprodi','hasil_admisi',
    'menunggu_tanggapan','peninjauan','disetujui','tagihan_registrasi','lunas','nim_terbit'));

create function public.rpl_serahkan_hasil_admisi(p_asesmen uuid) returns void
language plpgsql security definer set search_path='' as $$
declare
  hasil pmb_private.rpl_asesmen%rowtype;
begin
  if not (public.admin_pmb() or exists(
    select 1 from public.pengguna where id=auth.uid() and aktif and peran='pengelola_rpl'
  )) then raise exception 'Hanya Admin atau Pengelola RPL.'; end if;
  if not exists(select 1 from pmb_private.rpl_pengaturan where aktif) then
    raise exception 'RPL belum aktif.';
  end if;

  select * into hasil from pmb_private.rpl_asesmen
    where id=p_asesmen and status='selesai' for update;
  if not found then raise exception 'Hasil asesmen belum siap.'; end if;

  perform 1 from pmb_private.rpl_pengajuan
    where id=hasil.pengajuan_id and status='hasil_kaprodi'
      and pmb_private.rpl_pengajuan_sudah_aktif(id) for update;
  if not found or exists(select 1 from pmb_private.rpl_asesmen
    where pengajuan_id=hasil.pengajuan_id and versi>hasil.versi) then
    raise exception 'Versi ini tidak berada di antrean hasil Pengelola RPL.';
  end if;

  update pmb_private.rpl_pengajuan set status='hasil_admisi' where id=hasil.pengajuan_id;
  insert into pmb_private.rpl_riwayat(pengajuan_id,asesmen_id,pengguna_id,tindakan,detail)
    values(hasil.pengajuan_id,hasil.id,auth.uid(),'serahkan_hasil_admisi',
      jsonb_build_object('versi',hasil.versi,'dari','hasil_kaprodi','ke','hasil_admisi'));
end $$;
revoke all on function public.rpl_serahkan_hasil_admisi(uuid) from public,anon;
grant execute on function public.rpl_serahkan_hasil_admisi(uuid) to authenticated;

-- Pertahankan ketentuan akses lain pada fungsi produksi.
do $$
declare
  fungsi regprocedure;
  kode text;
  pola text;
begin
  pola := 'u.peran=''pengelola_rpl'' and j.status=''menunggu_pengelola''';
  foreach fungsi in array array[
    'public.rpl_daftar_pengajuan()'::regprocedure,
    'public.rpl_detail_pengajuan(uuid)'::regprocedure,
    'public.rpl_akses_berkas(uuid)'::regprocedure,
    'public.rpl_ringkasan_pengajuan(uuid)'::regprocedure
  ] loop
    kode:=pg_get_functiondef(fungsi);
    if strpos(kode,pola)=0 then raise exception 'Aturan akses % berubah.',fungsi; end if;
    execute replace(kode,pola,'u.peran=''pengelola_rpl'' and j.status in (''menunggu_pengelola'',''hasil_kaprodi'')');
  end loop;

  kode:=pg_get_functiondef('public.rpl_data_transkrip(uuid)'::regprocedure);
  pola:='or (u.peran=''kaprodi''';
  if strpos(kode,pola)=0 then raise exception 'Aturan akses transkrip berubah.'; end if;
  execute replace(kode,pola,'or (u.peran=''pengelola_rpl'' and j.status=''hasil_kaprodi'' and a.status=''selesai''
    and pmb_private.rpl_pengajuan_sudah_aktif(j.id)
    and not exists(select 1 from pmb_private.rpl_asesmen baru where baru.pengajuan_id=j.id and baru.versi>a.versi))
    '||pola);

  kode:=pg_get_functiondef('public.rpl_sampaikan_hasil(uuid)'::regprocedure);
  pola:='status=''hasil_kaprodi'' for update';
  if strpos(kode,pola)=0 then raise exception 'Aturan penyampaian hasil berubah.'; end if;
  execute replace(kode,pola,'status=''hasil_admisi'' for update');
end $$;
