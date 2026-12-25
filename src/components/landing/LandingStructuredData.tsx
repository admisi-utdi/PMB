import {SITE_URL} from '../../../config/seo';
import {ADMISSION_CONTACT} from '../../../config/contact';
export function LandingStructuredData(){
 const data={'@context':'https://schema.org','@type':'EducationalOrganization','@id':`${SITE_URL}/#universitas`,name:'Universitas Teknologi Digital Indonesia',alternateName:['UTDI','STMIK AKAKOM'],url:'https://www.utdi.ac.id/',email:ADMISSION_CONTACT.email,telephone:ADMISSION_CONTACT.phone,address:{'@type':'PostalAddress',streetAddress:'Jl. Raya Janti No. 143',addressLocality:'Bantul',addressRegion:'Daerah Istimewa Yogyakarta',postalCode:'55198',addressCountry:'ID'}};
 return <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(data).replace(/</g,'\\u003c')}}/>;
}
