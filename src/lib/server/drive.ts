import 'server-only';

const root='https://www.googleapis.com/drive/v3/files';

async function token(){
 const {GOOGLE_DRIVE_CLIENT_ID:id,GOOGLE_DRIVE_CLIENT_SECRET:secret,GOOGLE_DRIVE_REFRESH_TOKEN:refresh}=process.env;
 if(!id||!secret||!refresh)throw Error('OAuth Google Drive belum dikonfigurasi.');
 const res=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:id,client_secret:secret,refresh_token:refresh,grant_type:'refresh_token'}),cache:'no-store',signal:AbortSignal.timeout(25000),redirect:'error'});
 const data=await res.json();if(!res.ok||!data.access_token)throw Error('Token Google Drive tidak dapat diperbarui.');
 return data.access_token as string;
}

export async function unggahDrive(bytes:Uint8Array,nama:string,mime:string,parent?:string){
 const location=await mulaiUnggahDrive(nama,mime,bytes.byteLength,parent);
 const res=await fetch(location,{method:'PUT',headers:{'Content-Type':mime,'Content-Length':String(bytes.byteLength)},body:Buffer.from(bytes),cache:'no-store',signal:AbortSignal.timeout(25000),redirect:'error'});
 const file=await res.json();if(!res.ok||!file.id)throw Error('Berkas gagal disimpan di Google Drive.');
 return file.id as string;
}

export async function mulaiUnggahDrive(nama:string,mime:string,ukuran:number,parent?:string){
 const folder=parent??process.env.GOOGLE_DRIVE_FOLDER_ID;
 if(!folder)throw Error('Folder Google Drive belum dikonfigurasi.');
 const access=await token();
 const init=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,parents',{method:'POST',headers:{Authorization:`Bearer ${access}`,'Content-Type':'application/json; charset=UTF-8','X-Upload-Content-Type':mime,'X-Upload-Content-Length':String(ukuran)},body:JSON.stringify({name:nama,mimeType:mime,parents:[folder]}),cache:'no-store',signal:AbortSignal.timeout(25000),redirect:'error'});
 const location=init.headers.get('location');if(!init.ok||!location)throw Error('Sesi unggah Google Drive gagal dibuat.');
 const u=new URL(location);if(u.protocol!=='https:'||u.hostname!=='www.googleapis.com')throw Error('Alamat sesi Google Drive tidak valid.');
 return location;
}

export function namaDriveAman(nama:string){
 return nama.normalize('NFKC').replace(/[\\/<>:"|?*\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim().slice(0,120);
}

export async function cariFolderDrive(nama:string,parent:string){
 const access=await token();const q=`name = '${nama.replaceAll('\\','\\\\').replaceAll("'","\\'")}' and '${parent}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
 const res=await fetch(`${root}?${new URLSearchParams({q,fields:'files(id,name),nextPageToken',pageSize:'10'})}`,{headers:{Authorization:`Bearer ${access}`},cache:'no-store',signal:AbortSignal.timeout(25000),redirect:'error'});
 const data=await res.json();if(!res.ok)throw Error('Folder calon belum dapat dicari di Google Drive.');
 return (data.files?.[0]?.id??null) as string|null;
}

export async function buatFolderDrive(nama:string,parent:string){
 const access=await token();const res=await fetch(`${root}?fields=id,name`,{method:'POST',headers:{Authorization:`Bearer ${access}`,'Content-Type':'application/json'},body:JSON.stringify({name:nama,mimeType:'application/vnd.google-apps.folder',parents:[parent]}),cache:'no-store',signal:AbortSignal.timeout(25000),redirect:'error'});
 const data=await res.json();if(!res.ok||!data.id)throw Error('Folder calon gagal dibuat di Google Drive.');return data.id as string;
}

export async function pindahDanNamaiDrive(id:string,nama:string,parent:string){
 if(!/^[\w-]{15,128}$/.test(id)||!nama||!parent)throw Error('Metadata Drive tidak valid.');
 const access=await token();const meta=await fetch(`${root}/${encodeURIComponent(id)}?fields=id,parents,name`,{headers:{Authorization:`Bearer ${access}`},cache:'no-store',signal:AbortSignal.timeout(25000),redirect:'error'});
 const file=await meta.json();if(!meta.ok)throw Error('Berkas Drive tidak ditemukan.');
 const sekarang=(file.parents??[]) as string[];
 const params=new URLSearchParams({fields:'id,name,parents'});
 if(!sekarang.includes(parent)){params.set('addParents',parent);if(sekarang.length)params.set('removeParents',sekarang.join(','))}
 const res=await fetch(`${root}/${encodeURIComponent(id)}?${params}`,{method:'PATCH',headers:{Authorization:`Bearer ${access}`,'Content-Type':'application/json'},body:JSON.stringify({name:nama}),cache:'no-store',signal:AbortSignal.timeout(25000),redirect:'error'});
 if(!res.ok)throw Error('Berkas gagal dipindah atau dinamai ulang di Google Drive.');
}

export async function unggahPotonganDrive(location:string,bytes:Uint8Array,offset:number,total:number,mime:string){
 const u=new URL(location);if(u.protocol!=='https:'||u.hostname!=='www.googleapis.com')throw Error('Alamat sesi Google Drive tidak valid.');
 const access=await token();
 const res=await fetch(location,{method:'PUT',headers:{Authorization:`Bearer ${access}`,'Content-Type':mime,'Content-Length':String(bytes.byteLength),'Content-Range':`bytes ${offset}-${offset+bytes.byteLength-1}/${total}`},body:Buffer.from(bytes),cache:'no-store',signal:AbortSignal.timeout(25000),redirect:'error'});
 if(res.status===308){const range=res.headers.get('range');const next=range?Number(range.split('-').at(-1))+1:offset+bytes.byteLength;return {selesai:false as const,berikutnya:next}}
 const file=await res.json().catch(()=>null);if(!res.ok||!file?.id)throw Error('Potongan berkas gagal diunggah ke Google Drive.');
 return {selesai:true as const,id:file.id as string,berikutnya:total};
}

export async function ambilDrive(id:string,sertakanNama=false){
 if(!/^[\w-]{15,128}$/.test(id))throw Error('ID berkas tidak valid.');
 const access=await token();
 const options={headers:{Authorization:`Bearer ${access}`},cache:'no-store' as const,signal:AbortSignal.timeout(25000),redirect:'error' as const};
 const [res,metadata]=await Promise.all([
  fetch(`${root}/${encodeURIComponent(id)}?alt=media`,options),
  sertakanNama?fetch(`${root}/${encodeURIComponent(id)}?fields=name`,options).then(async r=>r.ok?await r.json():null).catch(()=>null):null
 ]);
 if(!res.ok)throw Error('Berkas Google Drive tidak dapat diambil.');
 return {bytes:new Uint8Array(await res.arrayBuffer()),mime:res.headers.get('content-type')??'application/octet-stream',nama:typeof metadata?.name==='string'?metadata.name:undefined};
}

export async function gantiIsiDrive(id:string,bytes:Uint8Array,mime:string){
 if(!/^[\w-]{15,128}$/.test(id))throw Error('ID berkas tidak valid.');
 const access=await token();
 const res=await fetch(`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(id)}?uploadType=media`,{
  method:'PATCH',headers:{Authorization:`Bearer ${access}`,'Content-Type':mime},body:Buffer.from(bytes),cache:'no-store',signal:AbortSignal.timeout(25000),redirect:'error'
 });
 if(!res.ok)throw Error('Isi surat di Google Drive belum dapat diperbarui.');
}

export async function pindahKeSampahDrive(id:string){
 if(!/^[\w-]{15,128}$/.test(id))throw Error('ID berkas tidak valid.');
 const access=await token();
 const res=await fetch(`${root}/${encodeURIComponent(id)}?fields=id,trashed`,{
  method:'PATCH',headers:{Authorization:`Bearer ${access}`,'Content-Type':'application/json'},
  body:JSON.stringify({trashed:true}),cache:'no-store',signal:AbortSignal.timeout(25000),redirect:'error'
 });
 if(res.status!==404&&(!res.ok||!(await res.json()).trashed))throw Error('Berkas lama belum dapat dipindahkan ke sampah.');
}

export async function hapusDrive(id:string){
 if(!/^[\w-]{15,128}$/.test(id))return;
 const access=await token();
 const res=await fetch(`${root}/${encodeURIComponent(id)}`,{method:'DELETE',headers:{Authorization:`Bearer ${access}`},cache:'no-store',signal:AbortSignal.timeout(25000),redirect:'error'});
 if(!res.ok&&res.status!==404)throw Error('Berkas sementara Google Drive tidak dapat dihapus.');
}

// Pre-generated IDs make retries use the same PDF, including after a lost response.
export async function buatIdDrive(){
 const access=await token();
 const res=await fetch(`${root}/generateIds?count=1&space=drive&type=files`,{headers:{Authorization:`Bearer ${access}`},cache:'no-store',signal:AbortSignal.timeout(25000),redirect:'error'});
 const data=await res.json();
 if(!res.ok||!data.ids?.[0])throw Error('ID memo Drive belum dapat disiapkan.');
 return data.ids[0] as string;
}

export async function simpanPdfDriveDenganId(id:string,bytes:Uint8Array,nama:string,parent:string){
 if(!/^[\w-]{15,128}$/.test(id))throw Error('ID memo tidak valid.');
 const access=await token(),boundary='pmb_'+crypto.randomUUID();
 const body=Buffer.concat([
  Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({id,name:nama,mimeType:'application/pdf',parents:[parent]})}\r\n--${boundary}\r\nContent-Type: application/pdf\r\n\r\n`),
  Buffer.from(bytes),Buffer.from(`\r\n--${boundary}--\r\n`)
 ]);
 const res=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',{
  method:'POST',headers:{Authorization:`Bearer ${access}`,'Content-Type':`multipart/related; boundary=${boundary}`},body,cache:'no-store',signal:AbortSignal.timeout(25000),redirect:'error'
 });
 if(res.status===409){
  await gantiIsiDrive(id,bytes,'application/pdf');
  await pindahDanNamaiDrive(id,nama,parent);
 }else if(!res.ok)throw Error('Memo belum dapat disimpan ke folder calon di Google Drive.');
}
