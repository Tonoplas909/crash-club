import * as THREE from 'three';
import { Maillage } from './maillage';
import { carrosserie } from './carrosseries';
import type { PropType } from '../core/monde';
import type { SkinId } from '../core/skins';
import type { ModeleId, Vehicule, VehiculeDef } from '../core/types';

/**
 * Modèles low-poly construits en code : mobilier urbain, objets à ramasser et véhicules.
 * Repère : avant vers +z, origine au centre, au sol.
 */

const NOIR = 0x1b1d22, VITRE = 0x26313f, PHARE = 0xfff3c4, FEU = 0xff2a1a, GRIS = 0x5d636e, BLANC = 0xf2f2f2;

// ---------------------------------------------------------------- mobilier

export function geometrieProp(type: PropType): THREE.BufferGeometry {
  const m = new Maillage();
  switch (type) {
    case 'lampadaire':
      m.cylindre(0.12, 0.08, 5.2, 0, 0, 0, 0x4a4f58, 6);
      m.bloc(0.12, 0.12, 1.3, 0, 5.05, 0.55, 0x4a4f58);
      m.bloc(0.35, 0.16, 0.6, 0, 4.92, 1.1, PHARE);
      break;
    case 'arbre':
      m.cylindre(0.22, 0.16, 1.6, 0, 0, 0, 0x7a5232, 6);
      m.geo(new THREE.IcosahedronGeometry(1.55, 0), 0x5fa24a, new THREE.Matrix4().makeTranslation(0, 2.7, 0));
      m.geo(new THREE.IcosahedronGeometry(1.0, 0), 0x74b85a, new THREE.Matrix4().makeTranslation(0.3, 3.7, -0.2));
      break;
    case 'banc':
      m.bloc(1.7, 0.08, 0.5, 0, 0.45, 0, 0xa06a3c);
      m.bloc(1.7, 0.4, 0.07, 0, 0.55, -0.24, 0xa06a3c);
      for (const x of [-0.7, 0.7]) m.bloc(0.08, 0.45, 0.45, x, 0, 0, NOIR);
      break;
    case 'poubelle':
      m.cylindre(0.32, 0.36, 0.95, 0, 0, 0, 0x3f7a55, 8);
      m.cylindre(0.38, 0.38, 0.06, 0, 0.95, 0, 0x2c5a3e, 8);
      break;
    case 'borne':
      m.cylindre(0.2, 0.2, 0.6, 0, 0, 0, 0xd93a2b, 8);
      m.cylindre(0.24, 0.1, 0.22, 0, 0.6, 0, 0xd93a2b, 8);
      m.bloc(0.5, 0.1, 0.1, 0, 0.35, 0, 0xb02a1f);
      break;
    case 'cone':
      m.bloc(0.6, 0.05, 0.6, 0, 0, 0, 0xff6a1a);
      m.cylindre(0.27, 0.05, 0.75, 0, 0.05, 0, 0xff6a1a, 8);
      m.cylindre(0.2, 0.15, 0.14, 0, 0.32, 0, BLANC, 8);
      break;
    case 'barriere':
      for (const x of [-1.05, 1.05]) m.bloc(0.12, 1.0, 0.12, x, 0, 0, GRIS);
      for (let k = 0; k < 4; k++) m.bloc(0.55, 0.28, 0.08, -0.825 + k * 0.55, 0.6, 0, k % 2 ? BLANC : 0xd93a2b);
      break;
    case 'haie':
      m.bloc(2.1, 1.15, 0.9, 0, 0, 0, 0x3f8a3c);
      m.bloc(1.9, 0.2, 0.7, 0, 1.15, 0, 0x4f9c48);
      break;
    case 'voiture':
      // garée : teinte par instance (le blanc prend la couleur)
      m.bloc(1.8, 0.65, 4.2, 0, 0.3, 0, 0xffffff);
      m.bloc(1.6, 0.55, 2.2, 0, 0.95, -0.25, VITRE);
      m.bloc(1.62, 0.06, 1.9, 0, 1.5, -0.3, 0xffffff);
      for (const [x, z] of [[-0.85, 1.3], [0.85, 1.3], [-0.85, -1.3], [0.85, -1.3]]) m.bloc(0.26, 0.6, 0.6, x, 0, z, NOIR);
      break;
    case 'caisse':
      m.bloc(1.1, 1.1, 1.1, 0, 0, 0, 0xb98a52);
      m.bloc(1.14, 0.12, 1.14, 0, 0.5, 0, 0x8f6638);
      break;
  }
  return m.construire();
}

export function geometriePiece(): THREE.BufferGeometry {
  const m = new Maillage();
  const g = new THREE.CylinderGeometry(0.6, 0.6, 0.16, 14);
  g.rotateX(Math.PI / 2);
  m.geo(g, 0xffc62e);
  const g2 = new THREE.CylinderGeometry(0.38, 0.38, 0.2, 14);
  g2.rotateX(Math.PI / 2);
  m.geo(g2, 0xffe27a);
  return m.construire();
}

export function geometrieCle(): THREE.BufferGeometry {
  const m = new Maillage();
  m.bloc(1.0, 0.7, 0.7, 0, -0.35, 0, 0xe23a3a);
  m.bloc(0.6, 0.18, 0.72, 0, -0.09, 0, BLANC);
  m.bloc(0.18, 0.6, 0.72, 0, -0.3, 0, BLANC);
  m.bloc(0.5, 0.12, 0.3, 0, 0.35, 0, GRIS);
  return m.construire();
}

// ---------------------------------------------------------------- véhicules

export interface Modele3D {
  groupe: THREE.Group;
  maj(v: Vehicule, t: number, dt: number): void;
  /** carrosserie brûlée */
  epave(): void;
  dispose(): void;
}

interface Roue {
  pivot: THREE.Group;
  roue: THREE.Mesh;
  avant: boolean;
  r: number;
}

/** Carrosserie de voiture fermée : caisse, habitacle vitré, toit, feux, pare-chocs. */
function berline(m: Maillage, d: VehiculeDef, c: number, o: { capot: number; coffre: number; toitH?: number; caisseH?: number; vitre?: number }): void {
  const L = d.longueur, W = d.largeur, H = d.hauteur;
  const ch = o.caisseH ?? H * 0.42;
  const y0 = 0.28;
  m.bloc(W, ch, L, 0, y0, 0, c);
  const habL = L - o.capot - o.coffre;
  const zHab = (o.coffre - o.capot) / 2;
  const hh = (o.toitH ?? H) - y0 - ch;
  m.bloc(W * 0.86, hh * 0.92, habL, 0, y0 + ch, zHab, o.vitre ?? VITRE);
  m.bloc(W * 0.88, 0.07, habL * 0.86, 0, y0 + ch + hh * 0.92, zHab - habL * 0.03, c);
  // pare-chocs, phares, feux
  m.bloc(W * 0.96, 0.18, 0.12, 0, 0.26, L / 2, NOIR);
  m.bloc(W * 0.96, 0.18, 0.12, 0, 0.26, -L / 2, NOIR);
  for (const s of [-1, 1]) {
    m.bloc(W * 0.24, 0.12, 0.06, s * W * 0.32, y0 + ch * 0.6, L / 2 + 0.02, PHARE);
    m.bloc(W * 0.24, 0.1, 0.06, s * W * 0.32, y0 + ch * 0.7, -L / 2 - 0.02, FEU);
  }
}

/** Rampe de gyrophares (renvoie les deux moitiés, rouge et bleue). */
function gyros(groupe: THREE.Group, y: number, z: number, largeur: number, mats: THREE.MeshStandardMaterial[]): void {
  const base = new THREE.Mesh(new THREE.BoxGeometry(largeur, 0.1, 0.32), new THREE.MeshStandardMaterial({ color: NOIR }));
  base.position.set(0, y, z);
  groupe.add(base);
  const rouge = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff1a1a, emissiveIntensity: 2 });
  const bleu = new THREE.MeshStandardMaterial({ color: 0x2a6bff, emissive: 0x1a4dff, emissiveIntensity: 2 });
  for (const [s, mat] of [[-1, rouge], [1, bleu]] as const) {
    const g = new THREE.Mesh(new THREE.BoxGeometry(largeur * 0.42, 0.16, 0.3), mat);
    g.position.set((s * largeur) / 4.4, y + 0.12, z);
    groupe.add(g);
  }
  mats.push(rouge, bleu);
}

/** `skin` : carrosserie de la roulette, à la place de celle de la voiture (même gabarit). */
export function creerModele(def: VehiculeDef, couleur: number = def.couleur, skin?: SkinId): Modele3D {
  const groupe = new THREE.Group();
  const caisse = new THREE.Group();
  groupe.add(caisse);
  const m = new Maillage();
  const L = def.longueur, W = def.largeur, H = def.hauteur;
  const mats: THREE.MeshStandardMaterial[] = [];
  const id: ModeleId = def.id;
  let rAv = 0.34, rAr = 0.34, lRoue = 0.26, empattement = L * 0.62, roues = true;
  let tourelle: THREE.Group | null = null;

  const chassis = skin ? carrosserie(skin, m, def) : null;
  if (chassis) {
    rAv = chassis.rAv ?? rAv;
    rAr = chassis.rAr ?? rAr;
    lRoue = chassis.lRoue ?? lRoue;
    empattement = chassis.empattement ?? empattement;
    roues = chassis.roues ?? true;
  } else switch (id) {
    case 'citadine':
      berline(m, def, couleur, { capot: 0.7, coffre: 0.45 });
      m.bloc(W * 0.6, 0.03, 0.7, 0, 0.28 + H * 0.42, L / 2 - 0.35, BLANC);
      rAv = rAr = 0.32; empattement = L * 0.66;
      break;
    case 'taxi':
    case 'civile':
      berline(m, def, couleur, { capot: 1.1, coffre: 0.85 });
      if (id === 'taxi') {
        m.bloc(0.8, 0.28, 0.35, 0, H + 0.02, -0.25, 0xfff3c4);
        for (const s of [-1, 1]) for (let k = 0; k < 6; k++) m.bloc(0.03, 0.12, 0.3, s * (W / 2 + 0.01), 0.55 + (k % 2) * 0.12, -1.0 + k * 0.4, NOIR);
      }
      break;
    case 'police':
      berline(m, def, couleur, { capot: 1.1, coffre: 0.85 });
      for (const s of [-1, 1]) m.bloc(0.04, 0.5, 1.9, s * (W / 2 + 0.01), 0.36, -0.1, NOIR);
      m.bloc(W * 0.5, 0.03, 0.9, 0, 0.28 + H * 0.42, L / 2 - 0.55, NOIR);
      gyros(caisse, H + 0.04, -0.2, W * 0.7, mats);
      break;
    case 'kart': {
      m.bloc(W * 0.7, 0.18, L * 0.95, 0, 0.12, 0, couleur);
      m.bloc(W * 1.0, 0.16, 0.25, 0, 0.14, L / 2 - 0.1, NOIR);
      m.bloc(W * 0.9, 0.2, 0.25, 0, 0.18, -L / 2 + 0.12, NOIR);
      m.bloc(0.5, 0.35, 0.45, 0, 0.3, -0.35, NOIR); // siège
      m.geo(new THREE.IcosahedronGeometry(0.24, 1), BLANC, new THREE.Matrix4().makeTranslation(0, 0.95, -0.2));
      m.bloc(0.36, 0.08, 0.1, 0, 0.95, -0.02, VITRE);
      m.bloc(0.4, 0.4, 0.3, 0, 0.32, -0.2, couleur); // pilote
      m.bloc(0.32, 0.08, 0.08, 0, 0.62, 0.35, NOIR); // volant
      rAv = 0.24; rAr = 0.3; lRoue = 0.3; empattement = L * 0.7;
      break;
    }
    case 'pickup': {
      const y0 = 0.4;
      m.bloc(W, 0.7, L, 0, y0, 0, couleur);
      m.bloc(W * 0.9, 0.75, 1.7, 0, y0 + 0.7, 0.45, VITRE);
      m.bloc(W * 0.92, 0.07, 1.5, 0, y0 + 1.45, 0.4, couleur);
      // benne
      for (const s of [-1, 1]) m.bloc(0.1, 0.4, 1.9, s * (W / 2 - 0.05), y0 + 0.7, -1.4, couleur);
      m.bloc(W, 0.4, 0.1, 0, y0 + 0.7, -L / 2 + 0.05, couleur);
      m.bloc(W * 0.9, 0.05, 1.8, 0, y0 + 0.69, -1.4, 0x2a2d33);
      m.bloc(W * 0.9, 0.3, 0.15, 0, y0 + 0.05, L / 2 + 0.05, GRIS);
      for (const s of [-1, 1]) {
        m.bloc(W * 0.22, 0.14, 0.06, s * W * 0.32, y0 + 0.45, L / 2 + 0.02, PHARE);
        m.bloc(0.1, 0.25, 0.06, s * (W / 2 - 0.1), y0 + 0.4, -L / 2 - 0.02, FEU);
      }
      m.bloc(1.3, 0.08, 0.1, 0, y0 + 1.6, 0.6, NOIR);
      rAv = rAr = 0.42; lRoue = 0.32; empattement = L * 0.6;
      break;
    }
    case 'muscle':
      berline(m, def, couleur, { capot: 1.6, coffre: 0.9, caisseH: 0.5 });
      for (const x of [-0.22, 0.22]) {
        m.bloc(0.2, 0.02, L * 0.98, x, 0.79, 0, BLANC);
        m.bloc(0.2, 0.02, 1.3, x, H + 0.01, -0.25, BLANC);
      }
      m.bloc(0.6, 0.18, 0.7, 0, 0.78, 1.0, NOIR); // prise d'air
      m.bloc(W * 0.9, 0.06, 0.3, 0, 0.98, -L / 2 + 0.2, NOIR);
      rAv = 0.34; rAr = 0.38; lRoue = 0.32;
      break;
    case 'glacier': {
      const y0 = 0.35;
      m.bloc(W, H - y0 - 0.1, L * 0.72, 0, y0, -L * 0.14, couleur);
      m.bloc(W, 0.8, L * 0.3, 0, y0, L * 0.35, couleur);
      m.bloc(W * 0.92, 0.7, 0.9, 0, y0 + 0.8, L * 0.21, VITRE);
      for (const s of [-1, 1]) m.bloc(0.04, 0.9, 1.8, s * (W / 2 + 0.01), 1.3, -0.6, 0x6fc7e8); // guichet
      m.bloc(W + 0.02, 0.25, L * 0.72, 0, 0.6, -L * 0.14, 0xff7eb6);
      // le cornet sur le toit
      m.cylindre(0.05, 0.45, 1.1, 0, H - 0.1, -0.9, 0xd9a35a, 8);
      m.geo(new THREE.IcosahedronGeometry(0.55, 1), 0xff9ccc, new THREE.Matrix4().makeTranslation(0, H + 1.15, -0.9));
      m.geo(new THREE.IcosahedronGeometry(0.4, 1), 0xfff1d6, new THREE.Matrix4().makeTranslation(0, H + 1.6, -0.9));
      for (const s of [-1, 1]) {
        m.bloc(W * 0.22, 0.14, 0.06, s * W * 0.32, 0.7, L / 2 + 0.02, PHARE);
        m.bloc(0.12, 0.3, 0.06, s * (W / 2 - 0.15), 0.8, -L / 2 - 0.02, FEU);
      }
      m.bloc(W, 0.22, 0.14, 0, 0.3, L / 2, GRIS);
      rAv = rAr = 0.4; lRoue = 0.3; empattement = L * 0.6;
      break;
    }
    case 'bus': {
      const y0 = 0.45;
      m.bloc(W, H - y0, L, 0, y0, 0, couleur);
      for (const s of [-1, 1]) {
        m.bloc(0.04, 0.75, L * 0.82, s * (W / 2 + 0.01), 1.55, -0.3, VITRE);
        m.bloc(0.04, 0.12, L, s * (W / 2 + 0.02), 1.1, 0, NOIR);
      }
      m.bloc(W * 0.9, 0.8, 0.04, 0, 1.55, L / 2 + 0.01, VITRE);
      m.bloc(W * 0.9, 0.05, L * 0.96, 0, H, 0, 0xffc93d);
      m.bloc(W, 0.3, 0.15, 0, 0.35, L / 2 + 0.05, NOIR);
      m.bloc(W, 0.3, 0.15, 0, 0.35, -L / 2 - 0.05, NOIR);
      m.bloc(0.06, 0.5, 0.5, -W / 2 - 0.06, 1.4, L / 2 - 1.5, 0xd93a2b); // panneau stop
      for (const s of [-1, 1]) {
        m.bloc(0.3, 0.2, 0.06, s * W * 0.35, 0.8, L / 2 + 0.02, PHARE);
        m.bloc(0.2, 0.3, 0.06, s * W * 0.38, 1.0, -L / 2 - 0.02, FEU);
      }
      rAv = rAr = 0.52; lRoue = 0.34; empattement = L * 0.62;
      break;
    }
    case 'super': {
      m.bloc(W, 0.42, L, 0, 0.22, 0, couleur);
      m.bloc(W * 0.92, 0.18, L * 0.55, 0, 0.64, -0.25, couleur);
      m.bloc(W * 0.7, 0.3, 1.5, 0, 0.64, 0.05, VITRE);
      m.bloc(W * 0.72, 0.05, 0.9, 0, 0.94, -0.15, couleur);
      for (const s of [-1, 1]) m.bloc(0.06, 0.25, 0.9, s * (W / 2 + 0.01), 0.35, -0.6, NOIR); // ouïes
      m.bloc(W * 1.0, 0.06, 0.4, 0, 1.08, -L / 2 + 0.3, NOIR); // aileron
      for (const s of [-1, 1]) m.bloc(0.06, 0.35, 0.15, s * 0.6, 0.76, -L / 2 + 0.3, NOIR);
      for (const s of [-1, 1]) {
        m.bloc(W * 0.26, 0.06, 0.06, s * W * 0.33, 0.52, L / 2 + 0.01, PHARE);
        m.bloc(W * 0.3, 0.06, 0.06, s * W * 0.3, 0.55, -L / 2 - 0.01, FEU);
      }
      m.bloc(W, 0.08, 0.25, 0, 0.16, L / 2, NOIR);
      rAv = 0.33; rAr = 0.36; lRoue = 0.32; empattement = L * 0.62;
      break;
    }
    case 'quatre': {
      berline(m, def, couleur, { capot: 1.2, coffre: 0.3, caisseH: 0.75 });
      for (const s of [-1, 1]) m.bloc(0.04, 0.55, 2.0, s * (W / 2 + 0.01), 0.55, -0.3, BLANC);
      m.bloc(W * 0.8, 0.55, 0.2, 0, 0.3, L / 2 + 0.15, GRIS); // pare-buffle
      gyros(caisse, H + 0.04, -0.4, W * 0.75, mats);
      rAv = rAr = 0.44; lRoue = 0.32;
      break;
    }
    case 'fourgon': {
      const y0 = 0.4;
      m.bloc(W, H - y0, L * 0.78, 0, y0, -L * 0.11, couleur);
      m.bloc(W, 1.0, L * 0.22, 0, y0, L * 0.39, couleur);
      m.bloc(W * 0.9, 0.55, 0.9, 0, y0 + 1.0, L * 0.25, VITRE);
      for (const s of [-1, 1]) {
        m.bloc(0.05, 0.3, L * 0.6, s * (W / 2 + 0.02), 1.0, -L * 0.15, 0x5a6270);
        m.bloc(0.05, 0.2, 0.5, s * (W / 2 + 0.02), 1.8, -L * 0.2, VITRE);
      }
      m.bloc(W, 0.4, 0.2, 0, 0.3, L / 2 + 0.05, GRIS);
      for (const s of [-1, 1]) {
        m.bloc(W * 0.2, 0.14, 0.06, s * W * 0.33, 0.85, L / 2 + 0.02, PHARE);
        m.bloc(0.12, 0.3, 0.06, s * (W / 2 - 0.15), 0.9, -L / 2 - 0.02, FEU);
      }
      gyros(caisse, H + 0.04, -0.5, W * 0.8, mats);
      rAv = rAr = 0.46; lRoue = 0.34; empattement = L * 0.6;
      break;
    }
    case 'banque': {
      m.bloc(W, H - 0.4, L * 0.7, 0, 0.4, -L * 0.15, couleur);
      m.bloc(W, 0.95, L * 0.3, 0, 0.4, L * 0.35, couleur);
      m.bloc(W * 0.9, 0.6, 0.8, 0, 1.35, L * 0.24, VITRE);
      m.bloc(W + 0.03, 0.25, L * 0.7, 0, 1.15, -L * 0.15, 0xffc62e);
      m.cylindre(0.75, 0.75, 0.12, 0, H, -0.8, 0xffc62e, 16); // grande pièce sur le toit
      m.cylindre(0.5, 0.5, 0.05, 0, H + 0.12, -0.8, 0xffe27a, 16);
      m.bloc(W, 0.3, 0.16, 0, 0.35, L / 2 + 0.02, GRIS);
      for (const s of [-1, 1]) {
        m.bloc(W * 0.2, 0.14, 0.06, s * W * 0.33, 0.85, L / 2 + 0.02, PHARE);
        m.bloc(0.12, 0.3, 0.06, s * (W / 2 - 0.15), 0.9, -L / 2 - 0.02, FEU);
      }
      rAv = rAr = 0.42; lRoue = 0.32; empattement = L * 0.6;
      break;
    }
    case 'char': {
      roues = false;
      m.bloc(W * 0.7, 1.0, L * 0.92, 0, 0.35, 0, couleur);
      m.bloc(W * 0.74, 0.2, L * 0.6, 0, 1.35, -0.3, 0x4b5436);
      for (const s of [-1, 1]) {
        m.bloc(W * 0.18, 0.9, L, s * W * 0.41, 0.05, 0, 0x2a2c26);
        m.bloc(W * 0.2, 0.08, L * 0.98, s * W * 0.41, 0.95, 0, 0x4b5436);
      }
      tourelle = new THREE.Group();
      const t = new Maillage();
      t.bloc(W * 0.52, 0.75, L * 0.36, 0, 0, -0.2, couleur);
      t.bloc(0.6, 0.25, 0.6, 0.4, 0.75, -0.5, 0x4b5436);
      const canon = new THREE.CylinderGeometry(0.14, 0.17, 3.6, 8);
      canon.rotateX(Math.PI / 2);
      t.geo(canon, 0x3e4530, new THREE.Matrix4().makeTranslation(0, 0.38, 1.9));
      const tm = new THREE.Mesh(t.construire(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, flatShading: true }));
      tm.castShadow = true;
      tourelle.add(tm);
      tourelle.position.set(0, 1.55, -0.2);
      caisse.add(tourelle);
      break;
    }
  }

  const matCaisse = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15, flatShading: true, ...chassis?.matiere });
  const corps = new THREE.Mesh(m.construire(), matCaisse);
  corps.castShadow = true;
  corps.receiveShadow = true;
  caisse.add(corps);
  const lampes: THREE.MeshBasicMaterial[] = [];
  for (const l of chassis?.lumineux ?? []) {
    const mat = new THREE.MeshBasicMaterial({ color: l.couleur, toneMapped: false });
    lampes.push(mat);
    const o = new THREE.Mesh(l.geo, mat);
    o.position.set(l.x, l.y, l.z);
    caisse.add(o);
  }

  const lesRoues: Roue[] = [];
  const matRoue = new THREE.MeshStandardMaterial({ color: chassis?.couleurRoue ?? 0x15161a, roughness: 0.9, flatShading: true });
  if (roues) {
    for (const av of [true, false]) {
      for (const s of [-1, 1]) {
        const r = av ? rAv : rAr;
        const pivot = new THREE.Group();
        pivot.position.set(s * (W / 2 - lRoue / 2 + 0.06), r, av ? empattement / 2 : -empattement / 2);
        const g = new THREE.CylinderGeometry(r, r, lRoue, 10);
        g.rotateZ(Math.PI / 2);
        const roue = new THREE.Mesh(g, matRoue);
        roue.castShadow = true;
        const moyeu = new THREE.Mesh(new THREE.BoxGeometry(lRoue + 0.02, r * 0.7, r * 0.7), new THREE.MeshStandardMaterial({ color: chassis?.couleurMoyeu ?? 0xa9aeb6 }));
        roue.add(moyeu);
        pivot.add(roue);
        groupe.add(pivot);
        lesRoues.push({ pivot, roue, avant: av, r });
      }
    }
  }

  let brule = false;
  return {
    groupe,
    maj(v: Vehicule, t: number, dt: number) {
      groupe.position.set(v.x, 0, v.z);
      groupe.rotation.y = v.cap;
      // roulis et tangage, d'après la vitesse latérale et l'accélération
      const vl = v.vx * Math.sin(v.cap) + v.vz * Math.cos(v.cap);
      const vt = v.vx * Math.cos(v.cap) - v.vz * Math.sin(v.cap);
      caisse.rotation.z += (-vt * 0.012 - caisse.rotation.z) * Math.min(1, dt * 8);
      caisse.rotation.x += ((v.entree.frein > 0 && vl > 1 ? 0.04 : v.entree.gaz > 0 && vl < 10 ? -0.03 : 0) - caisse.rotation.x) * Math.min(1, dt * 6);
      for (const r of lesRoues) {
        if (r.avant) r.pivot.rotation.y = v.braq * 0.5;
        r.roue.rotation.x += (vl / r.r) * dt;
      }
      if (skin === 'ovni' && !brule) {
        caisse.position.y = 0.25 + Math.sin(t * 3) * 0.08;
        caisse.children.forEach((o, i) => { if (i > 0) o.visible = Math.floor(t * 5 + i) % 3 !== 0; });
      }
      // gyrophares : alternance rouge / bleu, éteints par une impulsion
      if (mats.length && v.coupe > 0) mats[0].emissiveIntensity = mats[1].emissiveIntensity = 0;
      else if (mats.length) {
        const phase = Math.floor(t * 7 + v.uid) % 2;
        mats[0].emissiveIntensity = brule ? 0 : phase ? 3 : 0.2;
        mats[1].emissiveIntensity = brule ? 0 : phase ? 0.2 : 3;
      }
      if (tourelle && !brule) tourelle.rotation.y += (v.braq * 0.4 - tourelle.rotation.y) * Math.min(1, dt * 2);
    },
    epave() {
      if (brule) return;
      brule = true;
      matCaisse.color.setHex(0x2b2724);
      matCaisse.emissive.setHex(0);
      for (const l of lampes) l.color.setHex(0x1a1a1a);
      caisse.rotation.z = 0.06;
      groupe.traverse((o) => {
        if (o instanceof THREE.Mesh && o.material !== matCaisse && o.material instanceof THREE.MeshStandardMaterial) o.material.color.multiplyScalar(0.35);
      });
    },
    dispose() {
      groupe.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
    },
  };
}

/** Hélicoptère de police : cabine, poutre de queue, patins, rotors et projecteur. */
export function creerHelico(): { groupe: THREE.Group; rotor: THREE.Object3D; queue: THREE.Object3D; projecteur: THREE.SpotLight } {
  const groupe = new THREE.Group();
  const m = new Maillage();
  m.bloc(2.0, 1.6, 3.4, 0, 0, 0.2, 0x1d2433);
  m.bloc(1.7, 1.0, 1.2, 0, 0.45, 1.6, VITRE);
  m.bloc(0.5, 0.5, 4.2, 0, 0.8, -3.4, 0x1d2433);
  m.bloc(0.12, 1.2, 0.8, 0, 0.9, -5.3, BLANC);
  m.bloc(2.02, 0.3, 2.6, 0, 0.3, 0.2, BLANC);
  for (const s of [-1, 1]) {
    m.bloc(0.12, 0.1, 3.4, s * 1.1, -0.65, 0.2, NOIR);
    m.bloc(0.08, 0.6, 0.08, s * 1.0, -0.6, 1.0, NOIR);
    m.bloc(0.08, 0.6, 0.08, s * 1.0, -0.6, -0.6, NOIR);
  }
  m.bloc(0.3, 0.3, 0.3, 0, 1.6, 0.2, NOIR);
  const corps = new THREE.Mesh(m.construire(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, flatShading: true }));
  corps.castShadow = true;
  groupe.add(corps);
  const rotor = new THREE.Group();
  const pale = new THREE.MeshStandardMaterial({ color: 0x15161a });
  for (const a of [0, Math.PI / 2]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.06, 0.32), pale);
    p.rotation.y = a;
    p.castShadow = true;
    rotor.add(p);
  }
  rotor.position.set(0, 1.85, 0.2);
  groupe.add(rotor);
  const queue = new THREE.Group();
  const pq = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.8, 0.2), pale);
  queue.add(pq);
  queue.position.set(0.12, 1.0, -5.3);
  groupe.add(queue);
  const projecteur = new THREE.SpotLight(0xfff4d6, 260, 70, 0.3, 0.7, 1.2);
  projecteur.position.set(0, -0.6, 1.4);
  groupe.add(projecteur, projecteur.target);
  return { groupe, rotor, queue, projecteur };
}
