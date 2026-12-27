import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import './new-pmb.css';
import './login.css';
import './pmb-theme.css';
import './pmb-v2.css';
import './pendaftaran-awal.css';
import './landing-shell.css';
import './landing-ui.css';
import './landing-hero.css';
import './landing-trust.css';
import './landing-pathways.css';
import './landing-finder.css';
import './landing-programs.css';
import './landing-costs.css';
import './landing-scholarships.css';
import './landing-registration.css';
import './landing-testimonials.css';
import './landing-campus.css';
import './landing-faq.css';
import './landing-contact.css';
import './landing-motion.css';
import './landing-accessibility.css';
import './landing-density.css';
import './landing-bottom.css';
import './landing-ia-05.css';
import '../../styles/themes.css';
import './landing-theme-composition.css';
import './landing-card-depth.css';
import './landing-cms.css';
import './app-shell.css';
import './app-shell-material.css';
import './calon-progress.css';
import './login-theme.css';
import './orbit-dot.css';
import './skeleton-loader.css';
import './pendaftaran-table.css';
import './package-rpl.css';
import './fresh-digital.css';
import './premium-ui.css';
import './refinement-ui.css';
import './landing-footer-refinement.css';
import './floating-whatsapp.css';
import './calon-payment-refinement.css';
import {OrbitDotProvider} from '@/components/OrbitDot';
import {FloatingWhatsApp} from '@/components/FloatingWhatsApp';
import {NativeValidationDialog} from '@/components/NativeValidationDialog';
import {THEMES,DEFAULT_THEME} from '../../config/themes';
import {SITE_URL,SITE_TITLE,SITE_DESCRIPTION,INDEXING_ENABLED} from '../../config/seo';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase:new URL(SITE_URL),
  title:{default:SITE_TITLE,template:'%s | PMB UTDI'},
  description:SITE_DESCRIPTION,
  robots:{index:INDEXING_ENABLED,follow:INDEXING_ENABLED},
  openGraph:{type:'website',locale:'id_ID',siteName:'PMB UTDI',title:SITE_TITLE,description:SITE_DESCRIPTION},
  twitter:{card:'summary_large_image',title:SITE_TITLE,description:SITE_DESCRIPTION,images:['/opengraph-image']},
};

const themeSchedule = JSON.stringify(THEMES.map(({id,schedule})=>({id,schedule})));
const themeDataUrl = JSON.stringify(process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/,'') ?? '');
const themeDataKey = JSON.stringify(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '');
const themeBootstrap = `(() => {
  const themes = ${themeSchedule};
  const dataUrl = ${themeDataUrl}, dataKey = ${themeDataKey};
  const known = new Set(themes.map(theme => theme.id));
  const params = new URLSearchParams(location.search);
  const preview = params.get('theme');
  const today = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const monthDay = today.find(part => part.type === 'month').value + '-' +
    today.find(part => part.type === 'day').value;
  const scheduled = themes.find(theme => {
    const span = theme.schedule;
    if (!span) return false;
    return span.start <= span.end
      ? monthDay >= span.start && monthDay <= span.end
      : monthDay >= span.start || monthDay <= span.end;
  });
  const theme = preview && known.has(preview) ? preview
    : '${DEFAULT_THEME}';
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.mode = 'light';
  if (!preview && dataUrl && dataKey) fetch(dataUrl + '/rest/v1/tema_landing?select=tema&id=eq.1', {
    headers: {apikey:dataKey}, cache:'no-store'
  }).then(response => response.ok ? response.json() : []).then(rows => {
    const chosen = rows[0]?.tema === 'nordic-blue-luxury' ? 'nordic-blue' : rows[0]?.tema;
    const resolved = chosen === 'otomatis'
      ? scheduled?.id || '${DEFAULT_THEME}' : known.has(chosen) ? chosen : '${DEFAULT_THEME}';
    document.documentElement.dataset.theme = resolved;
    document.documentElement.dataset.mode = 'light';
  }).catch(() => {});
})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={jakarta.variable} data-theme={DEFAULT_THEME} data-mode="light" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{__html:themeBootstrap}} /></head>
      <body><OrbitDotProvider>{children}</OrbitDotProvider><FloatingWhatsApp/><NativeValidationDialog/></body>
    </html>
  );
}

