const rupiah = new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0});
const nominal = new Intl.NumberFormat('id-ID',{maximumFractionDigits:0});
const angka = new Intl.NumberFormat('id-ID');

export const formatRupiah = (nilai:number) => rupiah.format(nilai);
export const formatNominal = (nilai:number|null) => nilai==null?'':nominal.format(nilai);
export const rupiahRingkas = (nilai:number) => 'Rp'+formatNominal(nilai);
export const biayaPaket = (nilai:number|null|undefined) => nilai==null?'Menunggu asesmen':rupiahRingkas(nilai);
export const biayaPublik = (nilai:number|null|undefined) => nilai==null?'Belum ditetapkan':'Rp '+angka.format(nilai);
