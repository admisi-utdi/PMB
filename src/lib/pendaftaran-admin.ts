export type AkunPendaftaranAdmin={
 id:string;
 nama:string;
 email:string;
 whatsapp:string;
 jenisKelamin:'L'|'P';
 perluAturSandi:boolean;
};

export const headerCalonPendaftaran='X-PMB-Calon-Pendaftaran';
