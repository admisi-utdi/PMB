export type AlumniTestimonial = {
 id: string;
 name: string;
 role: string;
 company: string | null;
 program: string | null;
 graduationYear: number | null;
 quoteExcerpt: string;
 summary: string;
 sourceUrl: string;
 photo: {src:string;alt:string} | null;
};

// Petikan pendek dari testimoni resmi, bukan kutipan yang ditulis ulang.
// Peran mengikuti publikasi sumber; bukan klaim jabatan terkini.
// Perusahaan, tahun lulus, dan foto belum terverifikasi. Jangan mengisinya
// dengan data contoh untuk publikasi. Foto dapat memakai aset lokal setelah tersedia.
const sourceUrl='https://www.utdi.ac.id/site/testimonial1/4/kisah-sukses-alumni-utdi';
export const ALUMNI_TESTIMONIALS: AlumniTestimonial[] = [
 {
  id:'arief-dolants',name:'Arief Dolants',role:'Chief Operations Officer',company:null,
  program:'S2 Teknologi Informasi',graduationYear:null,photo:null,
  quoteExcerpt:'membekali saya dengan keterampilan praktis',
  summary:'Arief menyoroti pengalaman belajar melalui studi kasus yang berkaitan dengan kebutuhan industri.',
  sourceUrl,
 },
 {
  id:'bradika-almandin-wisesa',name:'Bradika Almandin Wisesa',role:'Dosen & Software Engineer',company:null,
  program:'S2 Teknologi Informasi',graduationYear:null,photo:null,
  quoteExcerpt:'menguasai teknik-teknik computer vision secara mendalam',
  summary:'Bradika menceritakan pendalaman computer vision melalui pembelajaran terapan dan pendampingan dosen.',
  sourceUrl,
 },
 {
  id:'desy-setiya-budi',name:'Desy Setiya Budi',role:'IT Consultant',company:null,
  program:null,graduationYear:null,photo:null,
  quoteExcerpt:'pemrograman dan manajemen proyek',
  summary:'Desy menghubungkan bekal pemrograman dan pengelolaan proyek selama kuliah dengan perkembangan kariernya.',
  sourceUrl,
 },
];
