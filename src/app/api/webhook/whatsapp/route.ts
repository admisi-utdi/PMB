import {bacaTeks} from '@/lib/server/request-security';
import {createHmac, timingSafeEqual} from 'node:crypto';

export const runtime='nodejs';

const noCache={'Cache-Control':'no-store'};

export function GET(request:Request){
 const url=new URL(request.url);
 const token=process.env.PMB_WA_WEBHOOK_VERIFY_TOKEN;
 const valid=Boolean(token&&url.searchParams.get('hub.mode')==='subscribe'&&url.searchParams.get('hub.verify_token')===token);
 const challenge=url.searchParams.get('hub.challenge');
 if(!valid||!challenge)return new Response('Forbidden',{status:403,headers:noCache});
 return new Response(challenge,{status:200,headers:{...noCache,'Content-Type':'text/plain; charset=utf-8'}});
}

type MetaError={code?:number;title?:string;error_data?:{details?:string}};
type MetaStatus={id?:string;status?:string;recipient_id?:string;errors?:MetaError[]};
type MetaPayload={entry?:{changes?:{field?:string;value?:{statuses?:MetaStatus[]}}[]}[]};

export async function POST(request:Request){
 const secret=process.env.PMB_WA_APP_SECRET;
 const signature=request.headers.get('x-hub-signature-256');
 if(!secret||!signature?.startsWith('sha256='))return new Response('Forbidden',{status:403,headers:noCache});

 const body=await bacaTeks(request,1000000);
 if(body.length>1_000_000)return new Response('Payload too large',{status:413,headers:noCache});
 const expected=createHmac('sha256',secret).update(body).digest();
 const received=Buffer.from(signature.slice(7),'hex');
 if(received.length!==expected.length||!timingSafeEqual(received,expected))return new Response('Forbidden',{status:403,headers:noCache});

 let payload:MetaPayload;
 try{payload=JSON.parse(body) as MetaPayload}
 catch{return new Response('Bad request',{status:400,headers:noCache})}

 for(const entry of payload.entry??[]){
  for(const change of entry.changes??[]){
   if(change.field!=='messages')continue;
   for(const item of change.value?.statuses??[]){
    if(!item.id||!item.status)continue;
    console.info('PMB_WA_STATUS',JSON.stringify({
     id:item.id,status:item.status,
     recipientLast4:item.recipient_id?.slice(-4),
     errors:item.errors?.map(error=>({code:error.code,title:error.title,details:error.error_data?.details?.slice(0,300)})),
    }));
   }
  }
 }
 return new Response('EVENT_RECEIVED',{status:200,headers:noCache});
}
