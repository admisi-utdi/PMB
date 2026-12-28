export const PERKEMBANGAN_CALON_BERUBAH='pmb:perkembangan-calon-berubah';

export function kabarkanPerkembanganCalon(){
 window.dispatchEvent(new Event(PERKEMBANGAN_CALON_BERUBAH));
}
