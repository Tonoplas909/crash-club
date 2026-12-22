import * as THREE from 'three';
import type { Maillage } from './maillage';
import type { SkinId } from '../core/skins';
import type { VehiculeDef } from '../core/types';

/**
 * Les carrosseries de la roulette. Chacune se construit dans le gabarit (longueur, largeur, hauteur) de la voiture
 * qu'elle remplace : la zone de choc reste donc celle qu'on voit. Avant vers +z, posé au sol.
 */

export interface Chassis {
  /** false : pas de roues (la soucoupe flotte) */
  roues?: boolean;
  rAv?: number;
  rAr?: number;
  lRoue?: number;
  empattement?: number;
  couleurRoue?: number;
  couleurMoyeu?: number;
  matiere?: { roughness?: number; metalness?: number; emissive?: number; emissiveIntensity?: number };
  /** pièces lumineuses, à part de la carrosserie */
  lumineux?: { geo: THREE.BufferGeometry; couleur: number; x: number; y: number; z: number }[];
}

const NOIR = 0x1b1d22, VITRE = 0x26313f, PHARE = 0xfff3c4, FEU = 0xff2a1a, GRIS = 0x5d636e, CHROME = 0xc9ced6, BLANC = 0xf4f5f7, OR = 0xffc62e;

function boule(m: Maillage, r: number, c: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, detail = 1): void {
  const g = detail > 1 ? new THREE.SphereGeometry(r, 14, 10) : new THREE.IcosahedronGeometry(r, detail);
  m.geo(g, c, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz)));
}
/** Tube le long de z (r1 à l'arrière, r2 à l'avant), centré. */
function tube(m: Maillage, r1: number, r2: number, l: number, c: number, x: number, y: number, z: number, cotes = 12, sx = 1): void {
  const g = new THREE.CylinderGeometry(r2, r1, l, cotes);
  g.rotateX(Math.PI / 2);
  g.scale(sx, 1, 1);
  m.geo(g, c, new THREE.Matrix4().makeTranslation(x, y, z));
}
/** Tube le long de x. */
function travers(m: Maillage, r: number, l: number, c: number, x: number, y: number, z: number, cotes = 10): void {
  const g = new THREE.CylinderGeometry(r, r, l, cotes);
  g.rotateZ(Math.PI / 2);
  m.geo(g, c, new THREE.Matrix4().makeTranslation(x, y, z));
}
/** Profil (z, y) extrudé sur la largeur. */
function profil(m: Maillage, pts: [number, number][], largeur: number, c: number, x = 0): void {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: largeur, bevelEnabled: false });
  g.translate(0, 0, -largeur / 2);
  g.rotateY(Math.PI / 2);
  m.geo(g, c, new THREE.Matrix4().makeTranslation(x, 0, 0));
}
function feux(m: Maillage, L: number, W: number, y: number, k = 0.32): void {
  for (const s of [-1, 1]) {
    m.bloc(W * 0.2, 0.14, 0.08, s * W * k, y, L / 2, PHARE);
    m.bloc(W * 0.2, 0.12, 0.08, s * W * k, y, -L / 2, FEU);
  }
}
const deux = (f: (s: 1 | -1) => void): void => { f(-1); f(1); };

export function carrosserie(id: SkinId, m: Maillage, d: VehiculeDef): Chassis {
  const L = d.longueur, W = d.largeur, H = d.hauteur;
  switch (id) {
    // ------------------------------------------------ citadine
    case 'coccinelle': {
      const c = 0xe0322b;
      boule(m, 1, c, 0, 0.45, -0.1, W * 0.52, H * 0.72, L * 0.45, 2);
      m.bloc(0.07, 0.05, L * 0.6, 0, H * 1.02, -0.35, NOIR);
      for (const [x, y, z] of [[0.45, 1.33, -0.2], [0.5, 1.12, -0.95], [0.72, 0.98, 0.35], [0.3, 1.46, 0.2]]) deux((s) => boule(m, 0.2, NOIR, s * x, y, z, 1, 0.45, 1));
      boule(m, 0.55, NOIR, 0, 0.6, L / 2 - 0.5, 1.15, 0.85, 1, 2);
      deux((s) => {
        boule(m, 0.17, BLANC, s * 0.32, 0.82, L / 2 - 0.12);
        m.bloc(0.05, 0.5, 0.05, s * 0.25, 0.95, L / 2 - 0.45, NOIR);
        boule(m, 0.1, c, s * 0.25, 1.5, L / 2 - 0.45);
      });
      return { rAv: 0.32, rAr: 0.32, empattement: L * 0.55 };
    }
    case 'fromage': {
      const c = 0xffcf3d;
      profil(m, [[L / 2, 0.3], [L / 2, 0.55], [-L / 2, H], [-L / 2, 0.3]], W * 0.96, c);
      profil(m, [[-L / 2 + 0.02, 0.3], [-L / 2 + 0.02, H + 0.04], [-L / 2 - 0.08, H + 0.04], [-L / 2 - 0.08, 0.3]], W, 0xd98c1f);
      for (const [y, z, r] of [[0.62, 0.5, 0.2], [0.8, -0.35, 0.26], [0.55, -1.1, 0.2], [1.1, -1.3, 0.18]]) travers(m, r, W + 0.02, 0xd9a520, 0, y, z);
      for (const [x, z, r] of [[0.4, 0.2, 0.2], [-0.35, -0.5, 0.27], [0.35, -1.2, 0.22], [-0.3, 0.9, 0.16]]) m.cylindre(r, r, 0.05, x, 0.55 + (L / 2 - z) * ((H - 0.55) / L) - 0.0, z, 0xd9a520, 10);
      feux(m, L, W, 0.36);
      return { rAv: 0.3, rAr: 0.32, empattement: L * 0.62 };
    }
    case 'ovni': {
      const r = L / 2;
      boule(m, 1, 0xaeb8c6, 0, 0.62, 0, W * 0.62, 0.26, r, 2);
      boule(m, 1, 0x7f8a99, 0, 0.5, 0, W * 0.4, 0.26, r * 0.65, 2);
      boule(m, 0.62, 0x8ff0ff, 0, 0.8, 0.1, 1, 0.95, 1.2, 2);
      boule(m, 0.26, 0x5fd06a, 0, 1.02, 0.25);
      const lumineux: Chassis['lumineux'] = [];
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        lumineux.push({ geo: new THREE.IcosahedronGeometry(0.11, 0), couleur: k % 2 ? 0x59ffb0 : 0xffe25a, x: Math.sin(a) * W * 0.56, y: 0.66, z: Math.cos(a) * r * 0.9 });
      }
      return { roues: false, lumineux, matiere: { metalness: 0.5, roughness: 0.35 } };
    }
    // ------------------------------------------------ taxi
    case 'ambulance': {
      m.bloc(W, 0.55, L, 0, 0.3, 0, BLANC);
      m.bloc(W * 0.98, H - 0.75, L * 0.6, 0, 0.85, -L * 0.19, BLANC);
      m.bloc(W * 0.88, 0.5, 0.8, 0, 0.85, L * 0.2, VITRE);
      m.bloc(W + 0.02, 0.14, L * 0.98, 0, 0.6, 0, 0xe2332b);
      m.bloc(0.28, 0.04, 1.0, 0, H + 0.1, -0.85, 0xe2332b);
      m.bloc(1.0, 0.04, 0.28, 0, H + 0.1, -0.85, 0xe2332b);
      feux(m, L, W, 0.62);
      return { lumineux: [-0.55, 0.55].map((x) => ({ geo: new THREE.BoxGeometry(0.4, 0.16, 0.24), couleur: 0x2a7bff, x, y: H + 0.18, z: 0.25 })) };
    }
    case 'hotdog': {
      for (const s of [-1, 1] as const) tube(m, 0.55, 0.55, L * 0.86, 0xd9944a, s * 0.45, 0.72, 0, 10, 0.95);
      for (const z of [-1, 1]) deux((s) => boule(m, 0.54, 0xd9944a, s * 0.45, 0.72, z * L * 0.43, 0.95, 1, 0.4));
      tube(m, 0.36, 0.36, L * 0.94, 0xb5402a, 0, 1.18, 0);
      for (const z of [-1, 1]) boule(m, 0.36, 0xb5402a, 0, 1.18, z * L * 0.46, 1, 1, 0.6);
      for (let k = 0; k < 9; k++) m.bloc(0.34, 0.1, 0.24, k % 2 ? 0.13 : -0.13, 1.48, -1.75 + k * 0.44, OR);
      feux(m, L, W, 0.6, 0.24);
      return { rAv: 0.34, rAr: 0.34 };
    }
    case 'requin': {
      const c = 0x5f7f99;
      boule(m, 1, c, 0, 0.8, 0.15, W * 0.46, 0.62, L * 0.46, 2);
      boule(m, 1, 0xe9eef2, 0, 0.62, 0.3, W * 0.42, 0.5, L * 0.42, 2);
      profil(m, [[0.5, 1.3], [-0.5, 2.05], [-0.75, 1.25]], 0.12, c);
      profil(m, [[-L / 2 + 0.5, 0.85], [-L / 2 - 0.1, 1.7], [-L / 2 + 0.05, 0.8], [-L / 2 - 0.05, 0.35]], 0.12, c);
      deux((s) => {
        m.bloc(0.6, 0.08, 0.6, s * 0.85, 0.65, 0.3, c);
        boule(m, 0.11, NOIR, s * 0.62, 1.0, L / 2 - 0.85);
        for (let k = 0; k < 3; k++) m.bloc(0.04, 0.3, 0.06, s * 0.8, 0.7, 0.75 - k * 0.2, 0x3e586c);
      });
      for (let k = 0; k < 6; k++) m.cylindre(0.08, 0, 0.18, -0.4 + k * 0.16, 0.5, L / 2 - 0.18 - Math.abs(k - 2.5) * 0.05, BLANC, 4);
      return { rAv: 0.32, rAr: 0.32, empattement: L * 0.5 };
    }
    // ------------------------------------------------ kart
    case 'tondeuse': {
      m.bloc(W * 0.95, 0.16, L * 0.5, 0, 0.2, 0.05, 0xd9392b);
      m.bloc(W * 0.6, 0.4, 0.75, 0, 0.36, L / 2 - 0.45, 0xd9392b);
      m.bloc(W * 0.62, 0.06, 0.5, 0, 0.76, L / 2 - 0.45, NOIR);
      m.bloc(0.5, 0.1, 0.45, 0, 0.48, -0.35, OR);
      m.bloc(0.5, 0.4, 0.1, 0, 0.55, -0.6, OR);
      m.bloc(0.08, 0.45, 0.08, 0, 0.5, 0.2, NOIR);
      m.cylindre(0.2, 0.2, 0.05, 0, 0.92, 0.18, NOIR, 10);
      m.bloc(W * 0.8, 0.5, 0.45, 0, 0.3, -L / 2 + 0.2, 0x3f8f3a);
      return { rAv: 0.22, rAr: 0.36, lRoue: 0.28, couleurMoyeu: OR };
    }
    case 'baignoire': {
      profil(m, [[L / 2 - 0.1, 0.3], [L / 2, 0.85], [-L / 2, 0.95], [-L / 2 + 0.15, 0.3]], W * 0.86, BLANC);
      m.bloc(W * 0.96, 0.08, L, 0, 0.84, 0, 0xffffff);
      m.bloc(W * 0.72, 0.04, L * 0.82, 0, 0.92, 0, 0x7fd0ee);
      for (const [x, z, r] of [[-0.3, 0.5, 0.2], [0.25, 0.65, 0.16], [0.3, -0.6, 0.22], [-0.2, -0.75, 0.17], [0, 0.75, 0.2]]) boule(m, r, 0xffffff, x, 0.98, z);
      boule(m, 0.22, OR, 0, 1.08, 0.05, 1, 0.85, 1.25);
      boule(m, 0.15, OR, 0, 1.33, 0.2);
      m.bloc(0.12, 0.05, 0.12, 0, 1.3, 0.36, 0xff7a1a);
      m.bloc(0.08, 0.35, 0.08, 0, 0.9, -L / 2 + 0.12, CHROME);
      m.bloc(0.08, 0.08, 0.3, 0, 1.22, -L / 2 + 0.24, CHROME);
      return { rAv: 0.24, rAr: 0.24, lRoue: 0.18, couleurRoue: OR, couleurMoyeu: OR };
    }
    case 'fusee': {
      tube(m, 0.38, 0.42, L * 0.6, 0xf2f3f5, 0, 0.62, -0.1, 14);
      tube(m, 0.42, 0.03, L * 0.3, 0xe2332b, 0, 0.62, L * 0.35, 14);
      tube(m, 0.4, 0.28, 0.2, GRIS, 0, 0.62, -L * 0.44, 14);
      m.bloc(0.5, 0.2, 0.5, 0, 0.92, 0.15, 0x8ff0ff);
      profil(m, [[-0.35, 0.9], [-L / 2, 1.35], [-L / 2, 0.9]], 0.08, 0xe2332b);
      deux((s) => m.bloc(0.4, 0.08, 0.6, s * 0.5, 0.55, -0.7, 0xe2332b));
      return { rAv: 0.22, rAr: 0.26, lRoue: 0.2, lumineux: [{ geo: new THREE.ConeGeometry(0.24, 0.5, 8).rotateX(-Math.PI / 2), couleur: 0xff9a1a, x: 0, y: 0.62, z: -L / 2 - 0.12 }] };
    }
    // ------------------------------------------------ pick-up
    case 'tracteur': {
      const c = 0x3f8f3a;
      m.bloc(0.95, 0.75, L * 0.5, 0, 0.75, L * 0.22, c);
      m.bloc(0.97, 0.5, 0.06, 0, 0.85, L * 0.47, NOIR);
      m.bloc(1.3, 0.5, 1.7, 0, 0.7, -0.95, c);
      deux((s) => {
        m.bloc(0.55, 0.1, 1.5, s * 0.75, 1.5, -1.2, c);
        for (const z of [-1.6, -0.3]) m.bloc(0.09, 1.1, 0.09, s * 0.6, 1.2, z, NOIR);
        m.bloc(0.2, 0.2, 0.06, s * 0.3, 1.2, L * 0.475, PHARE);
      });
      m.bloc(1.1, 0.7, 1.1, 0, 1.35, -0.95, VITRE);
      m.bloc(1.5, 0.1, 1.7, 0, 2.25, -0.95, OR);
      m.cylindre(0.07, 0.07, 0.8, 0.32, 1.45, 1.1, NOIR, 6);
      return { rAv: 0.45, rAr: 0.85, lRoue: 0.42, empattement: L * 0.58, couleurMoyeu: OR };
    }
    case 'pompier': {
      const c = 0xd8261c;
      m.bloc(W, 0.95, L, 0, 0.4, 0, c);
      m.bloc(W * 0.96, 0.7, 1.2, 0, 1.35, L / 2 - 0.75, VITRE);
      m.bloc(W * 0.98, 0.1, 1.25, 0, 2.02, L / 2 - 0.75, c);
      m.bloc(W * 0.96, 0.45, L * 0.62, 0, 1.35, -L * 0.17, c);
      m.bloc(W + 0.02, 0.16, L * 0.98, 0, 0.75, 0, BLANC);
      deux((s) => m.bloc(0.09, 0.1, L * 0.8, s * 0.35, 2.0, -0.45, CHROME));
      for (let k = 0; k < 9; k++) m.bloc(0.7, 0.07, 0.08, 0, 2.0, -2.2 + k * 0.45, CHROME);
      feux(m, L, W, 0.7);
      return { rAv: 0.42, rAr: 0.42, lRoue: 0.32, lumineux: [-0.6, 0.6].map((x) => ({ geo: new THREE.BoxGeometry(0.4, 0.18, 0.26), couleur: 0x2a7bff, x, y: 2.2, z: L / 2 - 0.6 })) };
    }
    case 'monster': {
      const c = 0x7a3cff, y = 1.15;
      m.bloc(W * 0.78, 0.55, L * 0.92, 0, y, 0, c);
      m.bloc(W * 0.7, 0.6, 1.5, 0, y + 0.55, 0.2, VITRE);
      m.bloc(W * 0.72, 0.08, 1.3, 0, y + 1.12, 0.15, c);
      m.bloc(W * 0.6, 0.1, L * 0.6, 0, 0.75, 0, GRIS);
      deux((s) => {
        for (let k = 0; k < 4; k++) m.bloc(0.03, 0.34 - k * 0.07, 0.4, s * (W * 0.39 + 0.01), y + 0.1, L * 0.36 - k * 0.42, k % 2 ? OR : 0xff7a1a);
        m.bloc(0.24, 0.16, 0.08, s * 0.5, y + 0.25, L * 0.46, PHARE);
        m.bloc(0.2, 0.16, 0.08, s * 0.5, y + 0.25, -L * 0.46, FEU);
      });
      for (let k = 0; k < 4; k++) m.bloc(0.2, 0.18, 0.12, -0.45 + k * 0.3, y + 1.2, 0.6, PHARE);
      return { rAv: 0.82, rAr: 0.82, lRoue: 0.55, empattement: L * 0.62, couleurMoyeu: OR };
    }
    // ------------------------------------------------ muscle car
    case 'zebre': {
      m.bloc(W, 0.5, L, 0, 0.28, 0, 0xf2f2f2);
      m.bloc(W * 0.84, 0.42, 2.1, 0, 0.78, -0.3, VITRE);
      m.bloc(W * 0.86, 0.08, 1.8, 0, 1.2, -0.35, 0xf2f2f2);
      for (let k = 0; k < 8; k++) m.bloc(W + 0.02, 0.51, 0.16, 0, 0.29, -L / 2 + 0.35 + k * 0.57, NOIR);
      for (let k = 0; k < 4; k++) m.bloc(W * 0.87, 0.09, 0.14, 0, 1.2, -1.05 + k * 0.46, NOIR);
      for (let k = 0; k < 6; k++) m.bloc(0.12, 0.2, 0.18, 0, 1.28, -1.1 + k * 0.28, NOIR);
      deux((s) => m.bloc(0.12, 0.25, 0.08, s * 0.5, 1.28, 0.45, 0xf2f2f2));
      feux(m, L, W, 0.55);
      return { rAr: 0.38, lRoue: 0.32 };
    }
    case 'hotrod': {
      m.bloc(W * 0.6, 0.45, L * 0.48, 0, 0.4, L * 0.2, 0x1f2126);
      m.bloc(W * 0.82, 0.5, 1.9, 0, 0.38, -0.95, 0x1f2126);
      m.bloc(W * 0.72, 0.4, 1.2, 0, 0.88, -0.85, VITRE);
      m.bloc(W * 0.74, 0.07, 1.15, 0, 1.26, -0.88, 0x1f2126);
      m.bloc(0.55, 0.35, 0.9, 0, 0.85, 0.95, CHROME);
      deux((s) => {
        for (let k = 0; k < 4; k++) m.bloc(0.34, 0.09, 0.09, s * 0.62, 0.62, 0.55 + k * 0.28, CHROME);
        for (let k = 0; k < 4; k++) m.bloc(0.03, 0.34 - k * 0.07, 0.36, s * (W * 0.3 + 0.01), 0.42, 2.0 - k * 0.36, k % 2 ? OR : 0xff5a1a);
        boule(m, 0.15, PHARE, s * 0.5, 0.75, L / 2 - 0.25);
      });
      for (let k = 0; k < 3; k++) m.cylindre(0.1, 0.13, 0.22, 0, 1.18, 0.65 + k * 0.3, CHROME, 8);
      m.bloc(W * 0.5, 0.4, 0.08, 0, 0.42, L / 2 - 0.1, CHROME);
      return { rAv: 0.34, rAr: 0.5, lRoue: 0.4, empattement: L * 0.68, couleurMoyeu: 0xe2332b };
    }
    case 'cercueil': {
      const c = 0x5a3420;
      const forme: [number, number][] = [[-0.5, -L / 2], [0.5, -L / 2], [W / 2, L * 0.18], [0.45, L / 2], [-0.45, L / 2], [-W / 2, L * 0.18]];
      const extr = (k: number, h: number, y: number, coul: number) => {
        const s = new THREE.Shape(forme.map(([x, z]) => new THREE.Vector2(x * k, -z * k)));
        const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false });
        g.rotateX(-Math.PI / 2);
        m.geo(g, coul, new THREE.Matrix4().makeTranslation(0, y, 0));
      };
      extr(1, 0.55, 0.35, c);
      extr(1.02, 0.08, 0.88, 0x3b2114);
      extr(0.86, 0.12, 0.96, c);
      m.bloc(0.14, 0.05, 1.9, 0, 1.08, 0.3, OR);
      m.bloc(0.8, 0.05, 0.14, 0, 1.08, 0.75, OR);
      deux((s) => {
        for (const z of [-1.2, 0]) m.bloc(0.1, 0.1, 0.5, s * (z ? 0.68 : 0.9), 0.65, z, OR);
        for (let k = 0; k < 3; k++) m.cylindre(0.06, 0.08, 0.55, s * 0.42, 0.7, -L / 2 - 0.02 + k * 0.2, CHROME, 6);
        boule(m, 0.12, PHARE, s * 0.32, 0.65, L / 2);
      });
      return { rAv: 0.34, rAr: 0.42, lRoue: 0.32, couleurMoyeu: OR };
    }
    // ------------------------------------------------ camion de glaces
    case 'pizza': {
      m.bloc(W, 2.0, L * 0.72, 0, 0.35, -L * 0.14, 0xf6efe0);
      m.bloc(W, 0.8, L * 0.3, 0, 0.35, L * 0.35, 0xc8372d);
      m.bloc(W * 0.92, 0.75, 0.9, 0, 1.15, L * 0.21, VITRE);
      m.bloc(W + 0.02, 0.5, L * 0.72, 0, 0.36, -L * 0.14, 0xc8372d);
      deux((s) => {
        m.bloc(0.05, 0.8, 1.7, s * (W / 2 + 0.01), 1.2, -0.7, NOIR);
        for (let k = 0; k < 5; k++) m.bloc(0.4, 0.06, 0.36, s * (W / 2 + 0.2), 2.02, -1.42 + k * 0.36, k % 2 ? 0xf6efe0 : 0x3f8f3a);
      });
      const z = -0.75;
      m.cylindre(1.05, 1.05, 0.14, 0, 2.38, z, 0xd9944a, 18);
      m.cylindre(0.9, 0.9, 0.05, 0, 2.5, z, OR, 18);
      for (const [a, r] of [[0, 0.6], [1.2, 0.5], [2.4, 0.65], [3.6, 0.5], [4.8, 0.62], [0.5, 0.1]]) m.cylindre(0.17, 0.17, 0.05, Math.cos(a) * r, 2.54, z + Math.sin(a) * r, 0xc8372d, 9);
      feux(m, L, W, 0.7);
      return { rAv: 0.4, rAr: 0.4, lRoue: 0.3 };
    }
    case 'poubelles': {
      const c = 0x4c9a4a;
      m.bloc(W, 1.5, 1.3, 0, 0.4, L / 2 - 0.68, 0xf2f3f5);
      m.bloc(W * 0.92, 0.6, 0.06, 0, 1.15, L / 2 - 0.01, VITRE);
      profil(m, [[L * 0.2, 0.5], [L * 0.2, 2.4], [-L * 0.3, 2.6], [-L / 2 + 0.05, 2.1], [-L / 2 + 0.05, 0.5]], W * 0.98, c);
      for (let k = 0; k < 4; k++) m.bloc(W + 0.03, 1.5, 0.1, 0, 0.65, 0.75 - k * 0.6, 0x3b7c3a);
      m.bloc(W * 0.8, 0.9, 0.1, 0, 0.75, -L / 2 + 0.02, NOIR);
      for (const [x, y, z, k] of [[-0.45, 0.95, -L / 2 - 0.05, NOIR], [0.35, 1.0, -L / 2 - 0.08, 0x2f3640], [0.3, 2.65, -0.3, NOIR], [-0.4, 2.65, 0.2, 0x2f3640]]) boule(m, 0.34, k, x, y, z);
      m.bloc(0.4, 0.16, 0.2, 0, 1.92, L / 2 - 0.5, 0xff9a1a);
      feux(m, L, W, 0.6);
      return { rAv: 0.42, rAr: 0.42, lRoue: 0.32 };
    }
    case 'gateau': {
      m.bloc(W, 0.75, L, 0, 0.45, 0, 0xffb3d1);
      m.bloc(W + 0.06, 0.16, L + 0.04, 0, 1.12, 0, BLANC);
      m.bloc(W * 0.8, 0.6, L * 0.74, 0, 1.24, -0.1, 0xfff1d6);
      m.bloc(W * 0.84, 0.14, L * 0.76, 0, 1.78, -0.1, 0xff7eb6);
      deux((s) => {
        for (let k = 0; k < 7; k++) boule(m, 0.17, BLANC, s * W * 0.44, 1.34, -L / 2 + 0.3 + k * 0.76);
        for (let k = 0; k < 5; k++) m.bloc(0.05, 0.18 + (k % 2) * 0.16, 0.3, s * (W * 0.42 + 0.01), 1.5 - (k % 2) * 0.1, -1.7 + k * 0.8, 0xff7eb6);
      });
      const cires = [0x3aa0ff, OR, 0x2fd27a, 0xe2332b, 0x8f5bff, 0xff7a1a];
      const lumineux: Chassis['lumineux'] = [];
      for (let k = 0; k < 6; k++) {
        const x = k % 2 ? 0.45 : -0.45, z = -1.4 + Math.floor(k / 2) * 1.25;
        m.cylindre(0.09, 0.09, 0.6, x, 1.9, z, cires[k], 6);
        lumineux.push({ geo: new THREE.ConeGeometry(0.11, 0.28, 6), couleur: 0xffb23a, x, y: 2.66, z });
      }
      for (const [x, z] of [[0, 1.55], [0, -1.9], [0, -0.15]]) boule(m, 0.2, 0xd8261c, x, 2.05, z);
      feux(m, L, W, 0.7);
      return { rAv: 0.42, rAr: 0.42, lRoue: 0.3, couleurMoyeu: 0xff7eb6, lumineux };
    }
    // ------------------------------------------------ bus
    case 'londres': {
      const c = 0xc8201c;
      m.bloc(W, H + 0.7, L, 0, 0.4, 0, c);
      deux((s) => {
        m.bloc(0.04, 0.65, L * 0.86, s * (W / 2 + 0.01), 1.2, -0.2, VITRE);
        m.bloc(0.04, 0.65, L * 0.92, s * (W / 2 + 0.01), 2.75, 0, VITRE);
        m.bloc(0.04, 0.22, L * 0.8, s * (W / 2 + 0.02), 2.2, 0, 0xf6efe0);
      });
      for (const y of [1.2, 2.75]) m.bloc(W * 0.86, 0.75, 0.05, 0, y, L / 2 + 0.01, VITRE);
      m.bloc(W * 0.7, 0.28, 0.05, 0, 2.2, L / 2 + 0.02, NOIR);
      m.bloc(W * 0.92, 0.06, L * 0.96, 0, H + 1.1, 0, 0xe9e4d8);
      feux(m, L, W, 0.75, 0.36);
      return { rAv: 0.52, rAr: 0.52, lRoue: 0.34 };
    }
    case 'train': {
      const c = 0x22433a;
      m.bloc(W * 0.86, 0.35, L, 0, 0.75, 0, 0x8f2a22);
      tube(m, 0.92, 0.92, L * 0.56, c, 0, 1.95, L * 0.16, 16);
      tube(m, 0.8, 0.72, 0.16, NOIR, 0, 1.95, L * 0.445, 16);
      for (const z of [0.2, 1.7, 3.2]) tube(m, 0.95, 0.95, 0.12, OR, 0, 1.95, z, 16);
      m.bloc(W, 2.1, L * 0.24, 0, 1.0, -L * 0.23, c);
      deux((s) => m.bloc(0.05, 0.7, 1.3, s * (W / 2 + 0.01), 2.1, -L * 0.23, VITRE));
      m.bloc(W * 1.08, 0.14, L * 0.29, 0, 3.1, -L * 0.23, 0x8f2a22);
      m.bloc(W * 0.92, 1.0, L * 0.13, 0, 1.1, -L * 0.43, c);
      for (const [x, z] of [[-0.5, -4.1], [0.4, -4.3], [0, -3.9], [0.6, -3.9]]) boule(m, 0.42, NOIR, x, 2.1, z, 1, 0.7, 1, 0);
      m.cylindre(0.24, 0.42, 0.95, 0, 2.75, L * 0.35, NOIR, 10);
      m.cylindre(0.32, 0.26, 0.4, 0, 2.8, 1.2, OR, 10);
      profil(m, [[L / 2, 0.15], [L / 2 - 0.6, 0.95], [L / 2 - 0.6, 0.15]], W * 0.9, 0x8f2a22);
      boule(m, 0.26, PHARE, 0, 2.95, L * 0.45);
      return { rAv: 0.5, rAr: 0.7, lRoue: 0.3, empattement: L * 0.55, couleurRoue: 0x8f2a22, couleurMoyeu: OR };
    }
    case 'chenille': {
      const n = 7, r = W * 0.48;
      for (let k = 0; k < n; k++) {
        const z = -L / 2 + r + (k * (L - 2 * r)) / (n - 1);
        const tete = k === n - 1;
        boule(m, r, tete ? 0xe8b23a : k % 2 ? 0x7bc943 : 0x5aa832, 0, r + 0.25 + (k % 2) * 0.18, z, 1, tete ? 1.12 : 1, 0.92, 2);
        if (!tete) deux((s) => { boule(m, 0.2, 0xff7eb6, s * r * 0.72, r * 1.65 + 0.25, z); m.bloc(0.2, 0.4, 0.24, s * r * 0.85, 0.05, z, 0xe8743a); });
      }
      deux((s) => {
        boule(m, 0.3, BLANC, s * 0.42, 1.95, L / 2 - 0.3);
        boule(m, 0.15, NOIR, s * 0.42, 2.0, L / 2 - 0.04);
        m.bloc(0.07, 0.8, 0.07, s * 0.45, 2.6, L / 2 - 1.1, NOIR);
        boule(m, 0.18, 0xe2332b, s * 0.45, 3.45, L / 2 - 1.1);
      });
      m.bloc(0.7, 0.09, 0.09, 0, 1.2, L / 2 - 0.03, NOIR);
      return { rAv: 0.42, rAr: 0.42, lRoue: 0.3, couleurRoue: 0xe8743a, couleurMoyeu: OR };
    }
    // ------------------------------------------------ supercar
    case 'formule': {
      const c = 0x1552d8;
      m.bloc(W * 0.42, 0.34, L * 0.72, 0, 0.24, -0.3, c);
      profil(m, [[L / 2, 0.24], [L / 2, 0.34], [0.8, 0.58], [0.8, 0.24]], 0.42, c);
      deux((s) => m.bloc(0.5, 0.34, 1.6, s * 0.52, 0.24, -0.6, c));
      m.bloc(W, 0.06, 0.5, 0, 0.18, L / 2 - 0.2, OR);
      m.bloc(W * 0.92, 0.06, 0.45, 0, 1.05, -L / 2 + 0.2, OR);
      deux((s) => { m.bloc(0.06, 0.55, 0.45, s * W * 0.45, 0.6, -L / 2 + 0.2, NOIR); m.bloc(0.05, 0.2, 0.5, s * W * 0.5, 0.18, L / 2 - 0.2, NOIR); });
      m.bloc(0.36, 0.45, 0.8, 0, 0.55, -0.85, c);
      boule(m, 0.22, OR, 0, 0.78, -0.15);
      m.bloc(0.5, 0.06, 0.06, 0, 0.8, 0.2, NOIR);
      return { rAv: 0.38, rAr: 0.42, lRoue: 0.42, empattement: L * 0.66 };
    }
    case 'futur': {
      profil(m, [[L / 2, 0.35], [L / 2 - 0.1, 0.55], [0.1, H + 0.05], [-L / 2, 0.8], [-L / 2, 0.35]], W * 0.94, 0xb9c0c9);
      profil(m, [[1.35, 0.72], [0.12, H + 0.09], [-1.4, 0.98], [-1.2, 0.8]], W * 0.8, 0x12151b);
      m.bloc(W, 0.16, L * 0.9, 0, 0.24, 0, 0x2a2e36);
      const barre = (z: number, couleur: number, y: number) => ({ geo: new THREE.BoxGeometry(W * 0.9, 0.06, 0.06), couleur, x: 0, y, z });
      return {
        rAv: 0.36, rAr: 0.36, lRoue: 0.34, empattement: L * 0.64, couleurMoyeu: 0x2a2e36, matiere: { metalness: 0.55, roughness: 0.3 },
        lumineux: [barre(L / 2, 0x7ff4ff, 0.54), barre(-L / 2, 0xff2a5a, 0.76), ...[-1, 1].map((s) => ({ geo: new THREE.BoxGeometry(0.04, 0.05, L * 0.6), couleur: 0x7ff4ff, x: s * W * 0.5, y: 0.42, z: 0 }))],
      };
    }
    case 'lingot': {
      const g = new THREE.CylinderGeometry(W * 0.5, W * 0.72, 0.85, 4, 1);
      g.rotateY(Math.PI / 4);
      g.scale(0.98, 1, L / (W * 1.02));
      m.geo(g, OR, new THREE.Matrix4().makeTranslation(0, 0.72, 0));
      m.bloc(W * 0.42, 0.05, L * 0.42, 0, 1.13, 0, 0xd99a12);
      m.bloc(W * 0.32, 0.05, L * 0.36, 0, 1.16, 0, 0xffe27a);
      feux(m, L * 0.99, W, 0.42, 0.28);
      return { rAv: 0.34, rAr: 0.34, lRoue: 0.3, couleurRoue: 0x2a2115, couleurMoyeu: OR, matiere: { metalness: 0.35, roughness: 0.25, emissive: 0x6b4300, emissiveIntensity: 0.55 } };
    }
  }
}
