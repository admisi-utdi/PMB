import {ShieldAlert} from 'lucide-react';
import {ADMISSION_CONTACT} from '../../../config/contact';

export function PaymentSafetyNotice({footer=false}:{footer?:boolean}){
 return <aside className={`landing-payment-safety${footer?' is-footer':''}`} aria-label="Peringatan keamanan pembayaran">
  <ShieldAlert size={22} strokeWidth={2} aria-hidden="true"/>
  <div className="landing-payment-safety-content"><strong>Waspada penipuan.</strong><p>Pembayaran resmi hanya melalui tagihan pada akun PMB dan rekening atas nama <b>Universitas Teknologi Digital Indonesia</b> via bank mitra. UTDI tidak pernah meminta transfer ke rekening pribadi. Informasi resmi hanya dari kanal admisi UTDI:</p><div className="landing-payment-safety-contacts"><span><a href={ADMISSION_CONTACT.whatsappHref} target="_blank" rel="noopener noreferrer">WhatsApp</a>,</span><span><a href={`mailto:${ADMISSION_CONTACT.email}`}>{ADMISSION_CONTACT.email}</a>,</span><span>atau <a href={ADMISSION_CONTACT.phoneHref}>{ADMISSION_CONTACT.phone}</a>.</span></div></div>
 </aside>;
}
