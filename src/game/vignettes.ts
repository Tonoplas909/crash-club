import * as THREE from 'three';
import { creerVehicule } from '../core/physique';
import type { SkinId } from '../core/skins';
import type { VoitureId } from '../core/types';
import { VOITURES } from '../core/vehicules';
import { creerModele } from './modeles';

/** Petites images des voitures et des carrosseries, dessinées une fois avec le rendu du jeu puis gardées. */

const L = 176, H = 112;
const cache = new Map<string, string>();
let studio: { scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null = null;

export function vignette(renderer: THREE.WebGLRenderer, voiture: VoitureId, skin?: SkinId): string {
  const cle = `${voiture}:${skin ?? ''}`;
  const deja = cache.get(cle);
  if (deja) return deja;
  if (!studio) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x20242d);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x555560, 2));
    const s = new THREE.DirectionalLight(0xffffff, 2.6);
    s.position.set(4, 8, 5);
    scene.add(s);
    studio = { scene, camera: new THREE.PerspectiveCamera(24, L / H, 0.1, 200) };
  }
  const { scene, camera } = studio;
  const def = VOITURES[voiture];
  const m = creerModele(def, def.couleur, skin);
  m.maj(creerVehicule(0, 'joueur', def, 0, 0, 0.75), 0, 1);
  scene.add(m.groupe);
  const boite = new THREE.Box3().setFromObject(m.groupe), centre = boite.getCenter(new THREE.Vector3());
  const taille = boite.getSize(new THREE.Vector3());
  const d = Math.max(taille.x * 1.75, taille.y * 3.1, taille.z * 1.3) + 1.2;
  camera.position.set(centre.x, centre.y + d * 0.55, centre.z + d);
  camera.lookAt(centre);
  const avant = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio();
  renderer.setPixelRatio(1);
  renderer.setSize(L, H, false);
  renderer.render(scene, camera);
  const c = document.createElement('canvas');
  c.width = L;
  c.height = H;
  c.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
  renderer.setPixelRatio(ratio);
  renderer.setSize(avant.x, avant.y, false);
  scene.remove(m.groupe);
  m.dispose();
  const url = c.toDataURL('image/png');
  cache.set(cle, url);
  return url;
}
