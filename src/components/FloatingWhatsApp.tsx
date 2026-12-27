import {ADMISSION_CONTACT} from '../../config/contact';

export function WhatsAppIcon(){
 return <svg viewBox="0 0 32 32" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M16.02 3.2A12.73 12.73 0 0 0 5.1 22.5L3.4 28.7l6.34-1.66A12.8 12.8 0 1 0 16.02 3.2Zm0 23.2a10.4 10.4 0 0 1-5.3-1.45l-.38-.22-3.76.98 1-3.66-.25-.4a10.46 10.46 0 1 1 8.69 4.75Zm5.73-7.84c-.31-.15-1.84-.91-2.12-1.01-.28-.11-.48-.16-.69.15-.2.31-.79 1.01-.97 1.22-.18.2-.36.23-.67.08-.31-.16-1.31-.49-2.5-1.55-.93-.83-1.56-1.85-1.75-2.16-.18-.31-.02-.48.14-.64.14-.14.31-.36.46-.54.16-.18.21-.31.31-.52.1-.2.05-.38-.03-.53-.08-.16-.69-1.66-.94-2.27-.25-.59-.5-.51-.69-.52h-.59c-.2 0-.53.08-.81.39-.28.31-1.07 1.05-1.07 2.55s1.1 2.95 1.26 3.16c.15.2 2.16 3.29 5.23 4.61.73.31 1.3.5 1.74.64.73.23 1.4.2 1.93.12.59-.09 1.84-.75 2.1-1.48.26-.73.26-1.36.18-1.49-.08-.13-.28-.21-.59-.36Z"/></svg>;
}

export function FloatingWhatsApp(){
 return <a className="admission-whatsapp-float" href={ADMISSION_CONTACT.whatsappHref} target="_blank" rel="noopener noreferrer" aria-label="Chat WhatsApp Admisi UTDI">
  <WhatsAppIcon/>
  <span>Chat Admisi</span>
 </a>;
}
