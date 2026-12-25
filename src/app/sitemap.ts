import type {MetadataRoute} from 'next';
import {INDEXING_ENABLED,SITE_URL} from '../../config/seo';
export default function sitemap():MetadataRoute.Sitemap{return INDEXING_ENABLED?[{url:SITE_URL,changeFrequency:'weekly',priority:1},{url:`${SITE_URL}/akakom-kini-utdi`,changeFrequency:'yearly',priority:.5}]:[]}
