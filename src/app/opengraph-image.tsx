import {ImageResponse} from 'next/og';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
export const alt='PMB UTDI — Kenali prodi, jalur, dan biaya kuliah';
export const size={width:1200,height:630};
export const contentType='image/png';
export default async function Image(){
 const css=await readFile(join(process.cwd(),'styles/themes.css'),'utf8');
 const token=(name:string)=>{const match=css.match(new RegExp(`${name}:\\s*(#[0-9A-Fa-f]+)`));if(!match)throw Error(`Token missing: ${name}`);return match[1]};
 return new ImageResponse(<div style={{display:'flex',flexDirection:'column',justifyContent:'space-between',width:'100%',height:'100%',padding:72,background:token('--color-surface-inverse'),color:token('--color-on-surface-inverse')}}><div style={{fontSize:30}}>Universitas Teknologi Digital Indonesia</div><div style={{display:'flex',flexDirection:'column',gap:24}}><div style={{fontSize:84,fontWeight:700}}>PMB UTDI</div><div style={{fontSize:40}}>Kenali prodi, jalur, dan biaya kuliah.</div><div style={{height:8,width:180,background:token('--color-accent')}}/></div><div style={{fontSize:28}}>Yogyakarta · Informasi pendaftaran mahasiswa baru</div></div>,size);
}
