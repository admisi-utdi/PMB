'use client';

/** Kerangka pemuatan yang dapat dipakai ulang pada halaman portal. */
export function SkeletonLoader({label='Memuat data'}:{label?:string}){
 return <div className="pmb-skeleton" role="status" aria-label={label} aria-busy="true">
  <span className="pmb-skeleton-line pmb-skeleton-title" aria-hidden="true"/>
  <div className="pmb-skeleton-card" aria-hidden="true">
   <span className="pmb-skeleton-line pmb-skeleton-short"/>
   <span className="pmb-skeleton-line pmb-skeleton-long"/>
   <span className="pmb-skeleton-line pmb-skeleton-medium"/>
   <div className="pmb-skeleton-row"><span/><span/><span/></div>
  </div>
  <div className="pmb-skeleton-card pmb-skeleton-card-small" aria-hidden="true">
   <span className="pmb-skeleton-line pmb-skeleton-medium"/>
   <span className="pmb-skeleton-line pmb-skeleton-long"/>
  </div>
  <span className="pmb-sr-only">{label}…</span>
 </div>;
}

