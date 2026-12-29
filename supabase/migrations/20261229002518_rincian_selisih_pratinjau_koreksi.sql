-- Sertakan snapshot tagihan lama dalam hasil pratinjau; perhitungan tidak berubah.
do $migrasi$
declare definisi text;
begin
 definisi:=pg_get_functiondef('pmb_private.koreksi_penerimaan_transaksi(jsonb,text,boolean)'::regprocedure);
 if position('''tagihan'',h' in definisi)=0 then
  raise exception 'Bentuk hasil koreksi tidak sesuai; migrasi dibatalkan';
 end if;
 definisi:=replace(definisi,'''tagihan'',h','''tagihan_sebelumnya'',t,''tagihan'',h');
 execute definisi;
end $migrasi$;
