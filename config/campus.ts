export type CampusPhoto={id:string;title:string;caption:string;src:string;alt:string;featured?:boolean};
export const CAMPUS_SOURCE='https://lab.utdi.ac.id/#portfolio';
export const CAMPUS_ADDRESS='Jl. Raya Janti No. 143, Banguntapan, Bantul, Daerah Istimewa Yogyakarta 55198';
export const CAMPUS_MAP_URL='https://www.google.com/maps/search/?api=1&query=Universitas%20Teknologi%20Digital%20Indonesia%20Jalan%20Raya%20Janti%20143';
// Foto arsip ditinjau di galeri resmi Laboratorium UTDI.
// Muat langsung dari sumber resmi; bukan foto stok atau gambaran fasilitas baru.
const base='https://lab.utdi.ac.id/hr2/images/lab_img/';
export const CAMPUS_PHOTOS:CampusPhoto[]=[
 {id:'kampus',title:'Kampus di Janti',caption:'Area depan kampus UTDI.',src:base+'tugu-depan2_utdi.jpg',alt:'Penanda Universitas Teknologi Digital Indonesia di halaman kampus dengan pepohonan di belakangnya.',featured:true},
 {id:'iot',title:'Belajar lewat praktik',caption:'Praktik mikrokontroler dan IoT.',src:base+'lab5.jpg',alt:'Mahasiswa bekerja bersama mengamati rangkaian elektronik di meja praktikum.'},
 {id:'pesona',title:'Mengenal lingkungan kuliah',caption:'Kegiatan Pesona di laboratorium komputer.',src:base+'pesona.jpeg',alt:'Peserta kegiatan mahasiswa baru menggunakan komputer dengan pendampingan di laboratorium.'},
 {id:'komputer',title:'Dari teori ke percobaan',caption:'Suasana praktikum pemrograman web.',src:base+'prak4.jpg',alt:'Deretan komputer dan peserta praktikum di ruang laboratorium.'},
 {id:'bahasa',title:'Melatih kemampuan bahasa',caption:'Kegiatan di laboratorium bahasa.',src:base+'test_bahasa.jpg',alt:'Peserta duduk di bilik komputer laboratorium bahasa.'},
 {id:'presentasi',title:'Berbagi pengetahuan',caption:'Sesi pembicara di ruang presentasi.',src:base+'ruang_presentasi.jfif',alt:'Pembicara menyampaikan materi di depan layar presentasi dan peserta.',featured:true},
];
