import { choisirBonus, type BonusId } from './bonus';
import { bruit, clamp, hash2, rng } from './math';

/**
 * La ville, infinie et générée par blocs à partir d'une graine (la même graine donne la même ville).
 *
 * Grille : un bloc fait BLOC × BLOC mètres. Il possède la route qui longe son bord ouest (x de x0 à x0 + ROUTE),
 * celle de son bord nord (z de z0 à z0 + ROUTE) et le carrefour dans l'angle. Le reste est l'intérieur du bloc :
 * un trottoir puis les lots (immeubles, maisons, parc, entrepôts…). Quelques tronçons de route sont remplacés
 * par une bande d'herbe fermée de barrières, pour casser la grille.
 *
 * Seuls les bâtiments sont solides. Le mobilier (lampadaires, arbres, bancs…) se renverse au passage.
 */

export const ROUTE = 12;
export const BLOC = 48;
export const TROTTOIR = 2.5;
/** Part des blocs qui ont un bonus sur leur route. */
const CHANCE_BONUS = 0.55;

export type Quartier = 'centre' | 'ville' | 'banlieue' | 'parc' | 'zone';

export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export type BatimentType = 'tour' | 'immeuble' | 'maison' | 'entrepot' | 'conteneur' | 'fontaine' | 'kiosque';

export interface Batiment extends Rect {
  h: number;
  type: BatimentType;
  couleur: number;
  toit: number;
}

export type PropType = 'lampadaire' | 'arbre' | 'banc' | 'poubelle' | 'borne' | 'cone' | 'barriere' | 'haie' | 'voiture' | 'caisse';

export interface Prop {
  id: string;
  type: PropType;
  x: number;
  z: number;
  cap: number;
  /** teinte (voitures garées) */
  couleur: number;
}

export const PROPS: Record<PropType, { rayon: number; masse: number }> = {
  lampadaire: { rayon: 0.35, masse: 120 },
  arbre: { rayon: 0.8, masse: 320 },
  banc: { rayon: 0.9, masse: 70 },
  poubelle: { rayon: 0.45, masse: 25 },
  borne: { rayon: 0.35, masse: 140 },
  cone: { rayon: 0.3, masse: 4 },
  barriere: { rayon: 1.2, masse: 35 },
  haie: { rayon: 1.0, masse: 50 },
  voiture: { rayon: 1.7, masse: 700 },
  caisse: { rayon: 0.65, masse: 40 },
};

export type ObjetType = 'piece' | 'cle' | 'bonus';

export interface Objet {
  id: string;
  type: ObjetType;
  bonus?: BonusId;
  x: number;
  z: number;
}

export type SolType = 'herbe' | 'parking' | 'place' | 'chemin';

export interface Sol extends Rect {
  type: SolType;
}

export interface Bloc {
  bi: number;
  bj: number;
  quartier: Quartier;
  routeOuest: boolean;
  routeNord: boolean;
  batiments: Batiment[];
  props: Prop[];
  objets: Objet[];
  sols: Sol[];
}

const COULEURS: Record<'tour' | 'immeuble' | 'maison' | 'entrepot' | 'conteneur', number[]> = {
  tour: [0x8fa7c4, 0x6f86a3, 0xa9b7c8, 0x5c6f8a, 0xc4ccd6, 0x7d9bb3],
  immeuble: [0xd98c6a, 0xe8c9a0, 0xc9705a, 0xe3dccf, 0xb8a48c, 0xf0b98a, 0x9fb5a3, 0xd6a5a5],
  maison: [0xf3e9d2, 0xe6d3b3, 0xcfe0e8, 0xf2d0c4, 0xdfe8cf, 0xf5f0e6],
  entrepot: [0xb9bec6, 0x9aa3ad, 0xc7b79a, 0x8d99a6],
  conteneur: [0xd9503f, 0x2f6fb7, 0x3f9b5a, 0xe0a030, 0x7b4fb0, 0x2e9fa6],
};
const TOITS_MAISON = [0xb5493a, 0x7a4a3a, 0x4d5562, 0x8c5a3c];
const COULEURS_GAREES = [0xd94f45, 0x3c6fd1, 0xe9e4d8, 0x2c2f36, 0x6c8f4e, 0xd9a43c, 0x5fa8b8, 0xb7bcc6];

const choisir = <T>(r: () => number, liste: T[]): T => liste[Math.floor(r() * liste.length)];
const cle = (bi: number, bj: number): string => `${bi},${bj}`;

export class Monde {
  private cache = new Map<string, Bloc>();

  constructor(readonly graine: number) {}

  /** Quartier d'un bloc, par grandes zones. Autour du départ : la ville. */
  quartier(bi: number, bj: number): Quartier {
    if (Math.abs(bi) <= 1 && Math.abs(bj) <= 1) return 'ville';
    const g = this.graine;
    const d = bruit(bi / 5.5, bj / 5.5, g) * 0.7 + bruit(bi / 2.2, bj / 2.2, g + 7) * 0.3;
    const p = bruit(bi / 3.2 + 50, bj / 3.2, g + 13);
    if (p > 0.7 && d < 0.68) return 'parc';
    if (d > 0.62) return 'centre';
    if (d > 0.5) return 'ville';
    if (d > 0.37) return 'banlieue';
    return 'zone';
  }

  /** Le tronçon vertical (x = bi·BLOC) entre les carrefours (bi, bj) et (bi, bj + 1) existe-t-il ? */
  segmentOuest(bi: number, bj: number): boolean {
    if (Math.abs(bi) <= 2 && Math.abs(bj) <= 2) return true;
    const qa = this.quartier(bi - 1, bj), qb = this.quartier(bi, bj);
    return hash2(bi * 2, bj, this.graine + 101) >= this.probaCoupure(qa, qb);
  }

  /** Le tronçon horizontal (z = bj·BLOC) entre les carrefours (bi, bj) et (bi + 1, bj) existe-t-il ? */
  segmentNord(bi: number, bj: number): boolean {
    if (Math.abs(bi) <= 2 && Math.abs(bj) <= 2) return true;
    const qa = this.quartier(bi, bj - 1), qb = this.quartier(bi, bj);
    return hash2(bi, bj * 2 + 1, this.graine + 103) >= this.probaCoupure(qa, qb);
  }

  private probaCoupure(a: Quartier, b: Quartier): number {
    if (a === 'centre' || b === 'centre') return 0;
    if (a === 'parc' && b === 'parc') return 0.45;
    if (a === 'parc' || b === 'parc') return 0.2;
    return 0.1;
  }

  /** Tronçon partant du carrefour (ix, iz) dans la direction `sens` (0 +x, 1 +z, 2 −x, 3 −z). */
  segment(ix: number, iz: number, sens: number): boolean {
    switch (sens & 3) {
      case 0: return this.segmentNord(ix, iz);
      case 1: return this.segmentOuest(ix, iz);
      case 2: return this.segmentNord(ix - 1, iz);
      default: return this.segmentOuest(ix, iz - 1);
    }
  }

  bloc(bi: number, bj: number): Bloc {
    const k = cle(bi, bj);
    let b = this.cache.get(k);
    if (!b) {
      if (this.cache.size > 4000) this.cache.clear();
      b = this.generer(bi, bj);
      this.cache.set(k, b);
    }
    return b;
  }

  blocA(x: number, z: number): Bloc {
    return this.bloc(Math.floor(x / BLOC), Math.floor(z / BLOC));
  }

  /** Blocs voisins d'un point (3 × 3) : suffisant pour tout ce qui fait moins de ROUTE de rayon. */
  *autour(x: number, z: number): Generator<Bloc> {
    const bi = Math.floor(x / BLOC), bj = Math.floor(z / BLOC);
    for (let i = bi - 1; i <= bi + 1; i++) for (let j = bj - 1; j <= bj + 1; j++) yield this.bloc(i, j);
  }

  /** Le point est-il sur la chaussée (route ou carrefour) ? */
  estRoute(x: number, z: number): boolean {
    const bi = Math.floor(x / BLOC), bj = Math.floor(z / BLOC);
    const lx = x - bi * BLOC, lz = z - bj * BLOC;
    if (lx < ROUTE && lz < ROUTE) return true;
    if (lx < ROUTE) return this.segmentOuest(bi, bj);
    if (lz < ROUTE) return this.segmentNord(bi, bj);
    return false;
  }

  /** Herbe sous ce point ? (ralentit) */
  surHerbe(x: number, z: number): boolean {
    const b = this.blocA(x, z);
    let herbe = false;
    for (const s of b.sols) {
      if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
      if (s.type === 'herbe') herbe = true;
      else return false;
    }
    return herbe;
  }

  /** Un cercle chevauche-t-il un bâtiment ? */
  libre(x: number, z: number, r: number): boolean {
    for (const b of this.autour(x, z)) {
      for (const m of b.batiments) {
        const cx = clamp(x, m.x0, m.x1), cz = clamp(z, m.z0, m.z1);
        if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return false;
      }
    }
    return true;
  }

  /**
   * Lancer de rayon contre les bâtiments : distance du premier obstacle sur le segment
   * (x, z) → (x + dx·L, z + dz·L), ou L si la voie est libre. (dx, dz) est unitaire.
   */
  rayon(x: number, z: number, dx: number, dz: number, L: number): number {
    let meilleur = L;
    const vus = new Set<Bloc>();
    const pas = Math.max(1, Math.ceil(L / ROUTE));
    for (let s = 0; s <= pas; s++) {
      const px = x + (dx * L * s) / pas, pz = z + (dz * L * s) / pas;
      for (const b of this.autour(px, pz)) {
        if (vus.has(b)) continue;
        vus.add(b);
        for (const m of b.batiments) {
          const t = rayonRect(x, z, dx, dz, m);
          if (t >= 0 && t < meilleur) meilleur = t;
        }
      }
    }
    return meilleur;
  }

  /** Un bâtiment coupe-t-il la ligne de vue entre deux points (y en hauteur) ? */
  masque(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    const vus = new Set<Bloc>();
    const pas = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / BLOC));
    for (let s = 0; s <= pas; s++) {
      for (const b of this.autour(ax + ((bx - ax) * s) / pas, az + ((bz - az) * s) / pas)) {
        if (vus.has(b)) continue;
        vus.add(b);
        for (const m of b.batiments) {
          let t0 = 0, t1 = 1;
          for (const [o, d, mini, maxi] of [[ax, bx - ax, m.x0, m.x1], [ay, by - ay, 0, m.h + 1], [az, bz - az, m.z0, m.z1]]) {
            if (Math.abs(d) < 1e-9) {
              if (o < mini || o > maxi) t1 = -1;
              continue;
            }
            const u = (mini - o) / d, v = (maxi - o) / d;
            t0 = Math.max(t0, Math.min(u, v));
            t1 = Math.min(t1, Math.max(u, v));
          }
          if (t0 < t1) return true;
        }
      }
    }
    return false;
  }

  /** Point de chaussée le plus proche (sur l'axe d'une route), avec le cap de la route. */
  pointRoute(x: number, z: number): { x: number; z: number; cap: number } | null {
    const bi = Math.round((x - ROUTE / 2) / BLOC), bj = Math.round((z - ROUTE / 2) / BLOC);
    const axeX = bi * BLOC + ROUTE / 2, axeZ = bj * BLOC + ROUTE / 2;
    const candidats: { x: number; z: number; cap: number; d: number }[] = [];
    // route verticale x = axeX, tronçon contenant z
    const tj = Math.floor(z / BLOC);
    if (this.segmentOuest(bi, tj) || z - tj * BLOC < ROUTE) candidats.push({ x: axeX, z, cap: 0, d: Math.abs(x - axeX) });
    const ti = Math.floor(x / BLOC);
    if (this.segmentNord(ti, bj) || x - ti * BLOC < ROUTE) candidats.push({ x, z: axeZ, cap: Math.PI / 2, d: Math.abs(z - axeZ) });
    if (!candidats.length) return null;
    candidats.sort((a, b) => a.d - b.d);
    return candidats[0];
  }

  // ---------------------------------------------------------------- génération

  private generer(bi: number, bj: number): Bloc {
    const g = this.graine;
    const r = rng(Math.floor(hash2(bi, bj, g + 1) * 4294967296));
    const quartier = this.quartier(bi, bj);
    const routeOuest = this.segmentOuest(bi, bj);
    const routeNord = this.segmentNord(bi, bj);
    const b: Bloc = { bi, bj, quartier, routeOuest, routeNord, batiments: [], props: [], objets: [], sols: [] };
    const x0 = bi * BLOC, z0 = bj * BLOC;
    // intérieur (trottoirs compris) et lots
    const ix0 = x0 + ROUTE, iz0 = z0 + ROUTE, ix1 = x0 + BLOC, iz1 = z0 + BLOC;
    const lx0 = ix0 + TROTTOIR, lz0 = iz0 + TROTTOIR, lx1 = ix1 - TROTTOIR, lz1 = iz1 - TROTTOIR;
    let n = 0;
    const prop = (type: PropType, x: number, z: number, cap = 0, couleur = 0xffffff) => {
      b.props.push({ id: `${bi},${bj},${n++}`, type, x, z, cap, couleur });
    };
    const objet = (type: ObjetType, x: number, z: number, bonus?: BonusId) => {
      b.objets.push({ id: `${bi},${bj},o${b.objets.length}`, type, x, z, bonus });
    };
    const bat = (x0: number, z0: number, x1: number, z1: number, h: number, type: BatimentType, couleur: number, toit = 0) => {
      b.batiments.push({ x0, z0, x1, z1, h, type, couleur, toit });
    };

    // tronçons coupés : herbe et barrières
    if (!routeOuest) {
      b.sols.push({ type: 'herbe', x0, z0: iz0, x1: ix0, z1: iz1 });
      for (let k = 0; k < 4; k++) {
        prop('barriere', x0 + 1.5 + k * 3, iz0 + 0.8, 0);
        prop('barriere', x0 + 1.5 + k * 3, iz1 - 0.8, 0);
      }
      prop('arbre', x0 + 4 + r() * 4, iz0 + 12 + r() * 4);
      if (r() < 0.6) prop('arbre', x0 + 4 + r() * 4, iz0 + 24 + r() * 6);
    }
    if (!routeNord) {
      b.sols.push({ type: 'herbe', x0: ix0, z0, x1: ix1, z1: iz0 });
      for (let k = 0; k < 4; k++) {
        prop('barriere', ix0 + 0.8, z0 + 1.5 + k * 3, Math.PI / 2);
        prop('barriere', ix1 - 0.8, z0 + 1.5 + k * 3, Math.PI / 2);
      }
      prop('arbre', ix0 + 12 + r() * 4, z0 + 4 + r() * 4);
      if (r() < 0.6) prop('arbre', ix0 + 24 + r() * 6, z0 + 4 + r() * 4);
    }

    // mobilier des trottoirs, sur les côtés qui longent une route
    const cotes: [boolean, (t: number) => [number, number], number][] = [
      // cap : le mobilier regarde la route (bras des lampadaires, assise des bancs)
      [routeOuest, (t) => [ix0 + 0.7, iz0 + t], -Math.PI / 2],
      [this.segmentOuest(bi + 1, bj), (t) => [ix1 - 0.7, iz0 + t], Math.PI / 2],
      [routeNord, (t) => [ix0 + t, iz0 + 0.7], Math.PI],
      [this.segmentNord(bi, bj + 1), (t) => [ix0 + t, iz1 - 0.7], 0],
    ];
    const parc = quartier === 'parc';
    for (const [route, pos, cap] of cotes) {
      if (!route) continue;
      for (const t of [6, 18, 30]) {
        const [x, z] = pos(t);
        prop(parc ? 'arbre' : 'lampadaire', x, z, cap);
      }
      const t = 9 + Math.floor(r() * 3) * 12;
      const [x, z] = pos(t);
      const tirage = r();
      if (tirage < 0.25) prop('borne', x, z);
      else if (tirage < 0.45) prop('poubelle', x, z);
      else if (tirage < 0.6 && quartier !== 'zone') prop('banc', x, z, cap);
    }

    switch (quartier) {
      case 'centre': {
        if (r() < 0.07) {
          // place : fontaine et bancs
          b.sols.push({ type: 'place', x0: lx0, z0: lz0, x1: lx1, z1: lz1 });
          const cx = (lx0 + lx1) / 2, cz = (lz0 + lz1) / 2;
          bat(cx - 3, cz - 3, cx + 3, cz + 3, 1.1, 'fontaine', 0xc9ccd2);
          for (const [dx, dz, c] of [[0, -7, 0], [0, 7, 0], [-7, 0, Math.PI / 2], [7, 0, Math.PI / 2]] as const) prop('banc', cx + dx, cz + dz, c);
          for (const [dx, dz] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) prop('arbre', cx + dx, cz + dz);
          break;
        }
        const t = r();
        const lots = t < 0.35 ? decouper(lx0, lz0, lx1, lz1, 1, 1, 4) : t < 0.65 ? (r() < 0.5 ? decouper(lx0, lz0, lx1, lz1, 2, 1, 4) : decouper(lx0, lz0, lx1, lz1, 1, 2, 4)) : decouper(lx0, lz0, lx1, lz1, 2, 2, 4);
        const couleur = choisir(r, COULEURS.tour);
        for (const l of lots) bat(l.x0 + 0.5, l.z0 + 0.5, l.x1 - 0.5, l.z1 - 0.5, 26 + r() * 46, 'tour', r() < 0.6 ? couleur : choisir(r, COULEURS.tour));
        break;
      }
      case 'ville': {
        const nx = r() < 0.5 ? 2 : 3, nz = r() < 0.5 ? 2 : 3;
        for (const l of decouper(lx0, lz0, lx1, lz1, nx, nz, 4)) {
          if (r() < 0.82) {
            bat(l.x0, l.z0, l.x1, l.z1, 8 + r() * 17, 'immeuble', choisir(r, COULEURS.immeuble));
          } else {
            b.sols.push({ type: 'parking', ...l });
            const horiz = l.x1 - l.x0 > l.z1 - l.z0;
            const long = horiz ? l.x1 - l.x0 : l.z1 - l.z0;
            for (let s = 1.5; s < long - 1.5; s += 2.8) {
              if (r() < 0.45) continue;
              const x = horiz ? l.x0 + s + 1 : (l.x0 + l.x1) / 2;
              const z = horiz ? (l.z0 + l.z1) / 2 : l.z0 + s + 1;
              prop('voiture', x, z, horiz ? 0 : Math.PI / 2, choisir(r, COULEURS_GAREES));
            }
          }
        }
        break;
      }
      case 'banlieue': {
        b.sols.push({ type: 'herbe', x0: lx0, z0: lz0, x1: lx1, z1: lz1 });
        const lots = decouper(lx0, lz0, lx1, lz1, 3, 3, 2);
        for (const l of lots) {
          const cx = (l.x0 + l.x1) / 2, cz = (l.z0 + l.z1) / 2;
          if (r() < 0.72) {
            const w = 3 + r() * 0.6, d = 3 + r() * 0.6;
            bat(cx - w, cz - d, cx + w, cz + d, 3.2 + r() * 1.6, 'maison', choisir(r, COULEURS.maison), choisir(r, TOITS_MAISON));
            if (r() < 0.5) prop('arbre', l.x0 + 1, l.z0 + 1);
          } else {
            prop('arbre', cx + (r() - 0.5) * 3, cz + (r() - 0.5) * 3);
            if (r() < 0.5) prop('arbre', l.x0 + 1.2, l.z1 - 1.2);
          }
        }
        // haies entre les jardins
        for (const t of [lx0 + 10.3, lx0 + 20.7]) {
          for (let z = lz0 + 1.2; z < lz1 - 1; z += 2.2) if (r() < 0.55) prop('haie', t, z, 0);
        }
        break;
      }
      case 'parc': {
        b.sols.push({ type: 'herbe', x0: lx0, z0: lz0, x1: lx1, z1: lz1 });
        const cx = (lx0 + lx1) / 2, cz = (lz0 + lz1) / 2;
        b.sols.push({ type: 'chemin', x0: cx - 1.6, z0: lz0, x1: cx + 1.6, z1: lz1 });
        b.sols.push({ type: 'chemin', x0: lx0, z0: cz - 1.6, x1: lx1, z1: cz + 1.6 });
        if (r() < 0.55) bat(cx - 2.6, cz - 2.6, cx + 2.6, cz + 2.6, 1.1, 'fontaine', 0xc9ccd2);
        else if (r() < 0.5) bat(cx - 2.2, cz - 2.2, cx + 2.2, cz + 2.2, 3.2, 'kiosque', 0xe8e0cf, 0x3f7a55);
        const nb = 9 + Math.floor(r() * 7);
        for (let k = 0; k < nb; k++) {
          const x = lx0 + 1.5 + r() * (lx1 - lx0 - 3), z = lz0 + 1.5 + r() * (lz1 - lz0 - 3);
          if (Math.abs(x - cx) < 3.5 || Math.abs(z - cz) < 3.5) continue;
          prop('arbre', x, z);
        }
        prop('banc', cx + 2.6, cz - 9, Math.PI / 2);
        prop('banc', cx - 2.6, cz + 9, Math.PI / 2);
        prop('banc', cx - 9, cz + 2.6, 0);
        prop('lampadaire', cx + 2.4, cz + 6);
        prop('lampadaire', cx - 2.4, cz - 6);
        prop('poubelle', cx + 6, cz + 2.4);
        if (r() < 0.45) {
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            objet('piece', cx + Math.cos(a) * 7, cz + Math.sin(a) * 7);
          }
        }
        break;
      }
      case 'zone': {
        b.sols.push({ type: 'parking', x0: lx0, z0: lz0, x1: lx1, z1: lz1 });
        const coul = choisir(r, COULEURS.entrepot);
        if (r() < 0.55) {
          const prof = 13 + r() * 6;
          const nord = r() < 0.5;
          const zA = nord ? lz0 : lz1 - prof, zB = nord ? lz0 + prof : lz1;
          bat(lx0 + 0.5, zA, lx1 - 0.5, zB, 7 + r() * 5, 'entrepot', coul);
          // conteneurs sur la cour
          const zc0 = nord ? lz0 + prof + 3 : lz0 + 1.5;
          const zc1 = nord ? lz1 - 1.5 : lz1 - prof - 3;
          for (let x = lx0 + 1.5; x < lx1 - 3; x += 4.2) {
            if (r() < 0.45) continue;
            if (zc1 - zc0 >= 6.2) bat(x, zc0, x + 2.5, zc0 + 6.1, 2.6, 'conteneur', choisir(r, COULEURS.conteneur));
          }
        } else {
          for (const l of decouper(lx0, lz0, lx1, lz1, 2, 1, 6)) bat(l.x0, l.z0 + 2, l.x1, l.z1 - 2, 6 + r() * 5, 'entrepot', r() < 0.5 ? coul : choisir(r, COULEURS.entrepot));
        }
        for (let k = 0; k < 5; k++) {
          const x = lx0 + 1 + r() * (lx1 - lx0 - 2), z = lz0 + 1 + r() * (lz1 - lz0 - 2);
          if (!this.libreDans(b, x, z, 1.2)) continue;
          prop(r() < 0.5 ? 'caisse' : 'cone', x, z, r() * Math.PI);
        }
        break;
      }
    }

    // pièces sur la chaussée, et de temps en temps une clé (réparation)
    const voie = (r() < 0.5 ? -1 : 1) * 3;
    if (routeNord && r() < 0.45) {
      for (let k = 0; k < 5; k++) objet('piece', ix0 + 6 + k * 6, z0 + ROUTE / 2 + voie);
    } else if (routeOuest && r() < 0.45) {
      for (let k = 0; k < 5; k++) objet('piece', x0 + ROUTE / 2 + voie, iz0 + 6 + k * 6);
    }
    if (r() < 0.04) {
      if (routeNord) objet('cle', ix0 + 18, z0 + ROUTE / 2);
      else if (routeOuest) objet('cle', x0 + ROUTE / 2, iz0 + 18);
    }
    // bonus au milieu d'un tronçon, un peu du côté sans pièces
    if (r() < CHANCE_BONUS && (routeNord || routeOuest)) {
      const type = choisirBonus(r());
      const d = 8 + r() * 20;
      if (routeNord) objet('bonus', ix0 + d, z0 + ROUTE / 2 - voie * 0.5, type);
      else objet('bonus', x0 + ROUTE / 2 - voie * 0.5, iz0 + d, type);
    }
    // mobilier pris dans un bâtiment : retiré
    b.props = b.props.filter((p) => this.libreDans(b, p.x, p.z, PROPS[p.type].rayon * 0.5));
    return b;
  }

  private libreDans(b: Bloc, x: number, z: number, r: number): boolean {
    for (const m of b.batiments) {
      const cx = clamp(x, m.x0, m.x1), cz = clamp(z, m.z0, m.z1);
      if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return false;
    }
    return true;
  }
}

/** Découpe un rectangle en nx × nz lots séparés par `ecart` mètres. */
function decouper(x0: number, z0: number, x1: number, z1: number, nx: number, nz: number, ecart: number): Rect[] {
  const w = (x1 - x0 - ecart * (nx - 1)) / nx, d = (z1 - z0 - ecart * (nz - 1)) / nz;
  const lots: Rect[] = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const a = x0 + i * (w + ecart), c = z0 + j * (d + ecart);
      lots.push({ x0: a, z0: c, x1: a + w, z1: c + d });
    }
  }
  return lots;
}

/** Intersection rayon / rectangle (méthode des dalles) : distance, ou −1. */
function rayonRect(x: number, z: number, dx: number, dz: number, m: Rect): number {
  let tmin = -Infinity, tmax = Infinity;
  if (Math.abs(dx) < 1e-9) {
    if (x < m.x0 || x > m.x1) return -1;
  } else {
    const a = (m.x0 - x) / dx, c = (m.x1 - x) / dx;
    tmin = Math.max(tmin, Math.min(a, c));
    tmax = Math.min(tmax, Math.max(a, c));
  }
  if (Math.abs(dz) < 1e-9) {
    if (z < m.z0 || z > m.z1) return -1;
  } else {
    const a = (m.z0 - z) / dz, c = (m.z1 - z) / dz;
    tmin = Math.max(tmin, Math.min(a, c));
    tmax = Math.min(tmax, Math.max(a, c));
  }
  if (tmax < Math.max(0, tmin)) return -1;
  return Math.max(0, tmin);
}
