-- Validasi telepon RPL pada penyimpanan; nomor opsional boleh kosong.
do $$
declare kode text; baru text;
begin
 select pg_get_functiondef('public.rpl_simpan_biodata(uuid,jsonb)'::regprocedure) into kode;
 baru:=replace(kode,'  update pmb_private.rpl_pengajuan set',
 $sql$  if exists(select 1 from jsonb_each_text(p_data) n
    where n.key in ('telepon_rumah','telepon_kantor') and nullif(btrim(n.value),'') is not null
      and btrim(n.value) !~ '^\+[1-9][0-9]{7,14}$') then
    raise exception 'Nomor telepon rumah/kantor harus berformat internasional, contoh +62274555123, tanpa spasi.';
  end if;
  update pmb_private.rpl_pengajuan set$sql$);
 if baru=kode then raise exception 'Definisi penyimpanan biodata RPL berubah'; end if;
 execute baru;
end $$;

