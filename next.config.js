/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  images: {
    remotePatterns: [{protocol:'https',hostname:'lab.utdi.ac.id',pathname:'/hr2/images/lab_img/**'}],
    formats:['image/avif','image/webp'],
    minimumCacheTTL:86400,
  },
  env: {
    NEXT_PUBLIC_PMB_VERSION: require('./package.json').version,
    NEXT_PUBLIC_PMB_BUILD: process.env.PMB_BUILD_LABEL ?? process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'lokal',
  },
  async redirects() {
    return [
      {source:'/admin/potongan', destination:'/admin', permanent:true},
      {source:'/admin/pemeriksaan', destination:'/admin/pendaftaran?tampilan=pemeriksaan', permanent:true},
      {source:'/admin/status', destination:'/admin/pendaftaran?tampilan=status', permanent:true},
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {key:'Content-Security-Policy',value:"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self' data:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; frame-src https://*.google.com https://maps.google.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests"},
          {key:'Content-Security-Policy-Report-Only',value:"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self' data:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; frame-src https://*.google.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; report-uri /api/security/csp"},
          { key: 'X-Content-Type-Options' , value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      {
        source: '/:area(kaprodi|calon/rpl|admin/rpl-kerja)',
        headers: [
          {key:'Content-Security-Policy',value:"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self' data:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; frame-src blob: https://*.google.com https://maps.google.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests"},
          {key:'Content-Security-Policy-Report-Only',value:"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self' data:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; frame-src blob: https://*.google.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; report-uri /api/security/csp"},
        ],
      },
    ];
  },
};

module.exports = nextConfig;
