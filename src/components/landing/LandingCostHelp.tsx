import type {Paket} from '../PengaturanPaket';
import {deskripsiKelasPmb} from '@/lib/kelas-pmb';

type Kind='program'|'category'|'selection'|'method'|'package';
type Props={kind:Kind;category?:string;code?:string;name?:string;jenjang?:string;selection?:string;method?:string;selectedPackage?:Paket};

const categoryDescriptions:Record<string,string>={
 reguler:'Non-RPL tidak memakai pengakuan studi sebelumnya. Pada S1, kelas Reguler kuliah pagi; dasar seleksi mengikuti pilihan yang dibuka.',
 rpl:'RPL mengakui studi atau pengalaman sebelumnya. SKS Anvullen ditetapkan melalui asesmen.',
 karyawan:'Kelas Karyawan berarti kuliah malam dan memerlukan surat keterangan kerja. SPP dibayar bulanan dan tagihan pertama mencakup beberapa bulan sesuai paket.',
 kerjasama:'Biaya dan pembayar mengikuti ketentuan kerja sama UTDI dengan mitra.',
 kip:'KIP Kuliah adalah pembiayaan yang menunggu seleksi, bukan dasar seleksi masuk.'
};
const selectionDescriptions:Record<string,string>={rapor:'Nilai rapor diperiksa sesuai syarat PMB.',prestasi:'Bukti prestasi diperiksa Admisi.',utbk:'Hasil UTBK diperiksa Admisi.',tka:'Hasil TKA diperiksa Admisi.',tes:'Ikuti tes sesuai ketentuan Admisi.'};
const methodDescriptions:Record<string,string>={tatap_muka:'Belajar di kampus sesuai jadwal prodi.',smart_learning:'Belajar dengan skema Smart Learning prodi.',hybrid:'Belajar di kampus dan daring sesuai jadwal prodi.'};

export default function LandingCostHelp({kind,category,code,name,jenjang,selection,method,selectedPackage}:Props){
 let description='';
 if(kind==='program')description=jenjang==='S2'?`${name} adalah program magister. Non-RPL S2 tidak memakai pilihan dasar seleksi; biaya mengikuti tarif program.`:`${name??code} adalah program sarjana. Pilihan jalur, kelas, dan biaya mengikuti periode PMB.`;
 if(kind==='category')description=category==='reguler'&&jenjang==='S2'?'Non-RPL S2 mengikuti tarif magister tanpa pilihan dasar seleksi. Cara belajar dan pembayaran mengikuti ketentuan program.':categoryDescriptions[category??'']??'';
 if(kind==='selection')description=selectionDescriptions[selection??'']??'Dasar seleksi mengikuti ketentuan PMB.';
 if(kind==='method')description=methodDescriptions[method??'']??'Cara belajar mengikuti jadwal prodi.';
 if(kind==='package'&&selectedPackage)description=category==='rpl'?`${selectedPackage.kategori_rpl==='internal'?'Dari UTDI: pendidikan sebelumnya ditempuh di UTDI.':'Luar UTDI: pendidikan sebelumnya ditempuh di kampus lain.'} ${jenjang==='S2'?'S2 tidak memakai pembagian kelas.':deskripsiKelasPmb(selectedPackage.kelas)} SPP RPL dibayar bulanan; SKS Anvullen ditetapkan setelah asesmen.`:`${selectedPackage.nama}. ${jenjang==='S2'?'':deskripsiKelasPmb(selectedPackage.kelas)} ${selectedPackage.syarat||'Biaya mengikuti ketentuan paket kampus.'}`;
 if(!description)return null;
 return <p id={kind==='category'?'landing-cost-category-help':undefined} className={kind==='category'?'landing-cost-category-help':'landing-cost-field-help'} role="status">{description}</p>;
}
