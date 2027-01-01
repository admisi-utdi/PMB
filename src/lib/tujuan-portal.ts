export function tujuanPortal(peran:string){
 if(peran==='admin')return '/admin/dashboard';
 if(peran==='operator')return '/operator';
 if(peran==='kaprodi')return '/kaprodi';
 if(peran==='pengelola_rpl')return '/pengelola-rpl';
 return '/calon';
}

