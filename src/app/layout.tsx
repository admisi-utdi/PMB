import type { Metadata } from 'next';
import { Poppins } from 'next/font/google';
import './globals.css';
import './new-pmb.css';
import './login.css';
import './pmb-theme.css';

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-poppins',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'PMB UTDI - Pendaftaran Mahasiswa Baru',
  description: 'Pendaftaran mahasiswa baru Universitas Teknologi Digital Indonesia.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={poppins.variable}>
      <body>{children}</body>
    </html>
  );
}
