import type {MetadataRoute} from 'next';
import {INDEXING_ENABLED,PRIVATE_PATHS,SITE_URL} from '../../config/seo';
export default function robots():MetadataRoute.Robots{return {rules:{userAgent:'*',allow:INDEXING_ENABLED?'/':undefined,disallow:INDEXING_ENABLED?PRIVATE_PATHS:['/']},sitemap:INDEXING_ENABLED?`${SITE_URL}/sitemap.xml`:undefined}}
