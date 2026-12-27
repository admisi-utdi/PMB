import {LandingTrustBar} from '@/components/landing/LandingTrustBar';
import {LandingPathways} from '@/components/landing/LandingPathways';
import {LandingFinder} from '@/components/landing/LandingFinder';
import {LandingPrograms} from '@/components/landing/LandingPrograms';
import {LandingTestimonials} from '@/components/landing/LandingTestimonials';
import {LandingCampus} from '@/components/landing/LandingCampus';
import {LandingFaq} from '@/components/landing/LandingFaq';
import {LandingPublic} from '@/components/landing/LandingPublic';
import {LandingBackToTop,LandingFooter,LandingHeader} from '@/components/landing/LandingChrome';
import {LandingMotion} from '@/components/landing/LandingMotion';
import type {Metadata} from 'next';
import {LandingStructuredData} from '@/components/landing/LandingStructuredData';
import {CmsProvider} from '@/components/landing/CmsProvider';
export const metadata:Metadata={alternates:{canonical:'/'},openGraph:{url:'/'}};
export default function Page(){return <CmsProvider><LandingMotion><LandingStructuredData/><a className="landing-skip" href="#konten-utama">Langsung ke konten utama</a><LandingHeader/><LandingPublic introduction={<><LandingTrustBar/><LandingPrograms/><LandingPathways/><LandingFinder/></>} stories={<><LandingTestimonials/><LandingCampus/><LandingFaq/></>}/><LandingFooter/><LandingBackToTop/></LandingMotion></CmsProvider>;}

