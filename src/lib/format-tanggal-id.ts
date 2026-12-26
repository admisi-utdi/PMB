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
