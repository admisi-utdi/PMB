const opsiTanggal: Intl.DateTimeFormatOptions = {
 timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric',
};

export function formatTanggalId(value: string | Date | null | undefined): string {
 if (!value) return '—';
 const tanggal = value instanceof Date ? value : new Date(value);
 return Number.isNaN(tanggal.getTime()) ? '—' : new Intl.DateTimeFormat('id-ID', opsiTanggal).format(tanggal);
}

export function formatTanggalWaktuId(value: string | Date | null | undefined): string {
 if (!value) return '—';
 const tanggal = value instanceof Date ? value : new Date(value);
 return Number.isNaN(tanggal.getTime()) ? '—' : new Intl.DateTimeFormat('id-ID', {
  ...opsiTanggal, hour: '2-digit', minute: '2-digit',
 }).format(tanggal);
}

/** Tanggal kalender kampus, termasuk sebelum pukul 07.00 WIB saat UTC masih kemarin. */
export function tanggalHariIniWib(waktu=new Date()):string {
 return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(waktu);
}
