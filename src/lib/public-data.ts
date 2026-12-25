import {PostgrestClient} from '@supabase/postgrest-js';

// Public landing page uses the anonymous role, never an authenticated browser session.
// Existing database policies and RPC permissions remain responsible for access control.
export function createPublicDataClient(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)throw Error('Konfigurasi Supabase belum tersedia.');
 const headers:Record<string,string>={apikey:key};
 // Legacy anon JWTs also need Bearer; publishable sb_* keys are handled by the gateway.
 if(key.startsWith('eyJ'))headers.Authorization=`Bearer ${key}`;
 return new PostgrestClient(`${url.replace(/\/$/,'')}/rest/v1`,{headers});
}
