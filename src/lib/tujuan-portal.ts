export function tujuanPortal(peran:string){
 if(peran==='admin')return '/admin/dashboard';
 if(peran==='operator')return '/operator';
 return '/calon';
}
