import * as THREE from 'three';
import { BONUS, type BonusId } from '../core/bonus';

/** Pictogrammes des bonus (tracés 24 × 24), partagés par les boîtes en 3D et l'interface. */
const TRACES: Record<BonusId, string> = {
  nitro: 'M13 2 4 14h6l-1 8 10-13h-7z',
  bouclier: 'M12 2l8 3v6c0 5-3.4 9-8 11-4.6-2-8-6-8-11V5z',
  impulsion: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm0 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  aimant: 'M4 3h5v9a3 3 0 0 0 6 0V3h5v9a8 8 0 0 1-16 0z',
  geant: 'M12 2l9 10h-5v10H8V12H3z',
  double: 'M3 8l2-2 3.5 3.5L12 6l2 2-3.5 3.5L14 15l-2 2-3.5-3.5L5 17l-2-2 3.5-3.5zM15 8h7v6h-4v2h4v2h-7v-6h4v-2h-4z',
  mines: 'M11 2h2v3.1a7 7 0 0 1 3.2 1.3l2.2-2.2 1.4 1.4-2.2 2.2a7 7 0 0 1 1.3 3.2H22v2h-3.1a7 7 0 0 1-1.3 3.2l2.2 2.2-1.4 1.4-2.2-2.2a7 7 0 0 1-3.2 1.3V22h-2v-3.1a7 7 0 0 1-3.2-1.3l-2.2 2.2-1.4-1.4 2.2-2.2A7 7 0 0 1 5.1 13H2v-2h3.1a7 7 0 0 1 1.3-3.2L4.2 5.6l1.4-1.4 2.2 2.2A7 7 0 0 1 11 5.1z',
  papiers: 'M2 5h20v14H2zM5 8v8h6V8zm8 1h6v2h-6zm0 4h6v2h-6z',
};

export const iconeBonus = (b: BonusId): string => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${TRACES[b]}"/></svg>`;
export const couleurCss = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

/** Face d'une boîte bonus : pictogramme blanc sur la couleur du bonus. */
export function textureBonus(b: BonusId): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = couleurCss(BONUS[b].couleur);
  g.fillRect(8, 8, 112, 112);
  g.translate(22, 22);
  g.scale(3.5, 3.5);
  g.fillStyle = '#ffffff';
  g.fill(new Path2D(TRACES[b]), 'evenodd');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
