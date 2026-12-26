-- Status pengiriman WA NIM agar penerbitan PDF tetap berhasil jika Meta menolak pesan.
alter table public.penerbitan_nim_pmb
 add column wa_nim_status text not null default 'belum_dikirim'
  check (wa_nim_status in ('belum_dikirim','mengirim','diterima_meta','gagal')),
 add column wa_nim_message_id text,
 add column wa_nim_galat text,
 add column wa_nim_dicoba_pada timestamptz,
 add column wa_nim_terkirim_pada timestamptz;
