-- SKS Anvullen berasal dari sisa beban studi dalam hasil asesmen RPL.
alter table public.pendaftaran
  drop constraint pendaftaran_sks_anvullen_check,
  add constraint pendaftaran_sks_anvullen_check check (sks_anvullen >= 0);
