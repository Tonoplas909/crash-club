import * as THREE from 'three';
import { BLOC, PROPS, ROUTE, TROTTOIR, type Bloc, type Monde, type PropType, type Quartier } from '../core/monde';
import { Maillage, textureFenetres } from './maillage';
import { Percee } from './percee';
import { ORDRE_BONUS, type BonusId } from '../core/bonus';
import { textureBonus } from './icones';
import { geometrieCle, geometriePiece, geometrieProp } from './modeles';

/**
 * Rendu de la ville autour du joueur : les blocs proches sont construits (sol et bâtiments fusionnés, un ou
 * deux appels de dessin par bloc), les blocs lointains libérés. Le mobilier et les pièces passent par des
 * InstancedMesh partagés : un appel de dessin par type pour toute la ville.
 */

const RAYON_CHARGE = 3;
const RAYON_GARDE = 4;
const PAR_IMAGE = 4;

const ASPHALTE = 0x41444c, LIGNE = 0xeeeeea, TROTTOIR_C = 0xb9bcc3, BORDURE = 0x9a9ea7;
const HERBE = 0x6cb257, PARKING = 0x55585f, PLACE = 0xd8cdb8, CHEMIN = 0xd9c49a;
const LOT: Record<Quartier, number> = { centre: 0xa7abb3, ville: 0x9fa3ab, banlieue: HERBE, parc: HERBE, zone: PARKING };

/**
 * Réserve d'instances d'un même modèle. Les indices bas sont pris en premier et `count` suit le plus haut
 * indice utilisé : le GPU ne dessine pas toute la capacité.
 */
class Reserve {
  mesh: THREE.InstancedMesh;
  private libres: number[] = [];
  private pris: boolean[];
  private haut = -1;
  private static zero = new THREE.Matrix4().makeScale(0, 0, 0);

  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, capacite: number, ombre = true) {
    this.mesh = new THREE.InstancedMesh(geo, mat, capacite);
    this.mesh.castShadow = ombre;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.pris = new Array<boolean>(capacite).fill(false);
    for (let i = capacite - 1; i >= 0; i--) {
      this.libres.push(i);
      this.mesh.setMatrixAt(i, Reserve.zero);
    }
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.count = 0;
  }

  prendre(m: THREE.Matrix4, couleur?: number): number {
    // le plus petit indice libre (la pile est triée à l'envers)
    const i = this.libres.pop();
    if (i === undefined) return -1;
    this.pris[i] = true;
    if (i > this.haut) {
      this.haut = i;
      this.mesh.count = i + 1;
    }
    this.mesh.setMatrixAt(i, m);
    this.mesh.setColorAt(i, new THREE.Color(couleur ?? 0xffffff));
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    return i;
  }

  cacher(i: number): void {
    if (i < 0) return;
    this.mesh.setMatrixAt(i, Reserve.zero);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  rendre(i: number): void {
    if (i < 0 || !this.pris[i]) return;
    this.cacher(i);
    this.pris[i] = false;
    // insertion triée (décroissante) pour reprendre d'abord les petits indices
    let k = this.libres.length;
    while (k > 0 && this.libres[k - 1] < i) k--;
    this.libres.splice(k, 0, i);
    while (this.haut >= 0 && !this.pris[this.haut]) this.haut--;
    this.mesh.count = this.haut + 1;
  }

  placer(i: number, m: THREE.Matrix4): void {
    this.mesh.setMatrixAt(i, m);
  }
}

interface BlocRendu {
  bloc: Bloc;
  objets: THREE.Mesh[];
  props: { type: PropType; i: number; id: string }[];
  pieces: { i: number; id: string; x: number; z: number; res: Reserve }[];
}

const CAPACITES: Record<PropType, number> = {
  lampadaire: 1400, arbre: 2600, banc: 500, poubelle: 400, borne: 300, cone: 400, barriere: 900, haie: 1200, voiture: 600, caisse: 400,
};

export class Ville3D {
  groupe = new THREE.Group();
  readonly percee = new Percee();
  private blocs = new Map<string, BlocRendu>();
  private file: [number, number][] = [];
  private matSol = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  private matBat: THREE.MeshStandardMaterial;
  private matProp = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true });
  readonly geoProps = {} as Record<PropType, THREE.BufferGeometry>;
  private reserves = {} as Record<PropType, Reserve>;
  private propsVus = new Map<string, { type: PropType; i: number }>();
  private piecesRes: Reserve;
  private clesRes: Reserve;
  private bonusRes = {} as Record<BonusId, Reserve>;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private haut = new THREE.Vector3(0, 1, 0);

  constructor(private monde: Monde, private propsTombes: Set<string>, private objetsPris: Set<string>) {
    this.matBat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, map: textureFenetres() });
    this.percee.equiper(this.matBat);
    for (const t of Object.keys(PROPS) as PropType[]) {
      this.geoProps[t] = geometrieProp(t);
      this.reserves[t] = new Reserve(this.geoProps[t], this.matProp, CAPACITES[t], t !== 'cone');
      this.groupe.add(this.reserves[t].mesh);
    }
    const matOr = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.3, emissive: 0x5a3c00, emissiveIntensity: 0.6 });
    this.piecesRes = new Reserve(geometriePiece(), matOr, 900);
    this.clesRes = new Reserve(geometrieCle(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: 0x401010 }), 120);
    this.groupe.add(this.piecesRes.mesh, this.clesRes.mesh);
    const boite = new THREE.BoxGeometry(1.7, 1.7, 1.7);
    for (const b of ORDRE_BONUS) {
      const map = textureBonus(b);
      this.bonusRes[b] = new Reserve(boite, new THREE.MeshStandardMaterial({ map, roughness: 0.5, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.45 }), 80);
      this.groupe.add(this.bonusRes[b].mesh);
    }
    // sol de secours sous toute la ville (au-delà des blocs chargés)
    const fond = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: 0x8e939b, roughness: 1 }));
    fond.rotation.x = -Math.PI / 2;
    fond.position.y = -0.05;
    fond.receiveShadow = true;
    this.groupe.add(fond);
  }

  /** Charge et libère les blocs autour du point ; construit au plus quelques blocs par image. */
  maj(x: number, z: number, t: number, toutDeSuite = false): void {
    const bi = Math.floor(x / BLOC), bj = Math.floor(z / BLOC);
    for (const [k, r] of this.blocs) {
      if (Math.abs(r.bloc.bi - bi) > RAYON_GARDE || Math.abs(r.bloc.bj - bj) > RAYON_GARDE) {
        this.liberer(r);
        this.blocs.delete(k);
      }
    }
    this.file = [];
    for (let i = bi - RAYON_CHARGE; i <= bi + RAYON_CHARGE; i++) {
      for (let j = bj - RAYON_CHARGE; j <= bj + RAYON_CHARGE; j++) {
        if (!this.blocs.has(`${i},${j}`)) this.file.push([i, j]);
      }
    }
    this.file.sort((a, b) => Math.hypot(a[0] - bi, a[1] - bj) - Math.hypot(b[0] - bi, b[1] - bj));
    const n = toutDeSuite ? this.file.length : Math.min(PAR_IMAGE, this.file.length);
    for (let k = 0; k < n; k++) {
      const [i, j] = this.file[k];
      this.blocs.set(`${i},${j}`, this.construire(this.monde.bloc(i, j)));
    }
    // pièces qui tournent
    const ang = t * 3;
    this.q.setFromAxisAngle(this.haut, ang);
    for (const r of this.blocs.values()) {
      for (const p of r.pieces) {
        if (p.i < 0) continue;
        this.m.compose(new THREE.Vector3(p.x, 1.1 + Math.sin(t * 4 + p.x) * 0.15, p.z), this.q, new THREE.Vector3(1, 1, 1));
        p.res.placer(p.i, this.m);
      }
    }
    this.piecesRes.mesh.instanceMatrix.needsUpdate = true;
    this.clesRes.mesh.instanceMatrix.needsUpdate = true;
    for (const b of ORDRE_BONUS) this.bonusRes[b].mesh.instanceMatrix.needsUpdate = true;
  }

  /** Mobilier renversé : l'instance disparaît (un débris prend le relais). */
  renverser(id: string): void {
    const p = this.propsVus.get(id);
    if (p) this.reserves[p.type].cacher(p.i);
  }

  ramasser(id: string): void {
    for (const r of this.blocs.values()) {
      const x = r.pieces.find((q) => q.id === id);
      if (x) {
        x.res.rendre(x.i);
        x.i = -1;
      }
    }
  }

  private liberer(r: BlocRendu): void {
    for (const o of r.objets) {
      this.groupe.remove(o);
      o.geometry.dispose();
    }
    for (const p of r.props) {
      this.reserves[p.type].rendre(p.i);
      this.propsVus.delete(p.id);
    }
    for (const p of r.pieces) {
      p.res.rendre(p.i);
    }
  }

  private construire(b: Bloc): BlocRendu {
    const r: BlocRendu = { bloc: b, objets: [], props: [], pieces: [] };
    const x0 = b.bi * BLOC, z0 = b.bj * BLOC;
    const ix0 = x0 + ROUTE, iz0 = z0 + ROUTE, ix1 = x0 + BLOC, iz1 = z0 + BLOC;
    const sol = new Maillage();

    // chaussée : carrefour et tronçons
    sol.sol(x0, z0, ix0, iz0, 0, ASPHALTE);
    if (b.routeOuest) {
      sol.sol(x0, iz0, ix0, iz1, 0, ASPHALTE);
      for (let z = iz0 + 3; z < iz1 - 3; z += 6) sol.sol(x0 + ROUTE / 2 - 0.12, z, x0 + ROUTE / 2 + 0.12, z + 3, 0.01, LIGNE);
      for (let x = x0 + 1; x < ix0 - 0.5; x += 1.4) {
        sol.sol(x, iz0 + 0.6, x + 0.7, iz0 + 2.6, 0.01, LIGNE);
        sol.sol(x, iz1 - 2.6, x + 0.7, iz1 - 0.6, 0.01, LIGNE);
      }
    } else sol.sol(x0, iz0, ix0, iz1, 0, HERBE);
    if (b.routeNord) {
      sol.sol(ix0, z0, ix1, iz0, 0, ASPHALTE);
      for (let x = ix0 + 3; x < ix1 - 3; x += 6) sol.sol(x, z0 + ROUTE / 2 - 0.12, x + 3, z0 + ROUTE / 2 + 0.12, 0.01, LIGNE);
      for (let z = z0 + 1; z < iz0 - 0.5; z += 1.4) {
        sol.sol(ix0 + 0.6, z, ix0 + 2.6, z + 0.7, 0.01, LIGNE);
        sol.sol(ix1 - 2.6, z, ix1 - 0.6, z + 0.7, 0.01, LIGNE);
      }
    } else sol.sol(ix0, z0, ix1, iz0, 0, HERBE);

    // trottoir surélevé, lots, sols particuliers
    sol.pave(ix0, 0, iz0, ix1, 0.15, iz1, BORDURE, false, TROTTOIR_C);
    sol.sol(ix0 + TROTTOIR, iz0 + TROTTOIR, ix1 - TROTTOIR, iz1 - TROTTOIR, 0.16, LOT[b.quartier]);
    for (const s of b.sols) {
      const y = s.type === 'chemin' ? 0.18 : s.x0 < ix0 || s.z0 < iz0 ? 0.005 : 0.17;
      const c = s.type === 'herbe' ? HERBE : s.type === 'parking' ? PARKING : s.type === 'place' ? PLACE : CHEMIN;
      sol.sol(s.x0, s.z0, s.x1, s.z1, y, c);
      if (s.type === 'parking' && s.x0 >= ix0) {
        const horiz = s.x1 - s.x0 > s.z1 - s.z0;
        if (horiz) for (let x = s.x0 + 1; x < s.x1; x += 2.8) sol.sol(x, s.z0 + 0.5, x + 0.1, s.z1 - 0.5, 0.18, 0xd8d8d0);
        else for (let z = s.z0 + 1; z < s.z1; z += 2.8) sol.sol(s.x0 + 0.5, z, s.x1 - 0.5, z + 0.1, 0.18, 0xd8d8d0);
      }
    }
    const meshSol = new THREE.Mesh(sol.construire(), this.matSol);
    meshSol.receiveShadow = true;
    this.ajouter(r, meshSol);

    // bâtiments
    const bat = new Maillage();
    for (const m of b.batiments) {
      const y0 = 0.15;
      switch (m.type) {
        case 'tour': {
          bat.pave(m.x0, y0, m.z0, m.x1, m.h, m.z1, m.couleur, true, assombrir(m.couleur, 0.75));
          bat.pave(m.x0 + 1, m.h, m.z0 + 1, m.x1 - 1, m.h + 1.2, m.z1 - 1, assombrir(m.couleur, 0.6), false, 0x7b7f88);
          const cx = (m.x0 + m.x1) / 2, cz = (m.z0 + m.z1) / 2;
          bat.pave(cx - 1.5, m.h + 1.2, cz - 1.2, cx + 1.5, m.h + 2.8, cz + 1.2, 0x9da2ab);
          if (m.h > 50) bat.pave(cx - 0.15, m.h + 2.8, cz - 0.15, cx + 0.15, m.h + 9, cz + 0.15, 0xd0d3d8);
          break;
        }
        case 'immeuble': {
          bat.pave(m.x0, y0, m.z0, m.x1, m.h, m.z1, m.couleur, true, 0x8d9099);
          // acrotère et petites machines sur le toit
          bat.pave(m.x0, m.h, m.z0, m.x1, m.h + 0.5, m.z0 + 0.4, assombrir(m.couleur, 0.8));
          bat.pave(m.x0, m.h, m.z1 - 0.4, m.x1, m.h + 0.5, m.z1, assombrir(m.couleur, 0.8));
          bat.pave(m.x0 + 1.5, m.h, m.z0 + 1.5, m.x0 + 3.5, m.h + 1.2, m.z0 + 3, 0xb5b8bf);
          break;
        }
        case 'maison': {
          bat.pave(m.x0, y0, m.z0, m.x1, m.h, m.z1, m.couleur, true);
          // toit à deux pans (prisme), faîtage nord-sud
          const w = m.x1 - m.x0, d = m.z1 - m.z0;
          const forme = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.3, 0), new THREE.Vector2(w / 2 + 0.3, 0), new THREE.Vector2(0, 1.8)]);
          const g = new THREE.ExtrudeGeometry(forme, { depth: d + 0.6, bevelEnabled: false });
          g.translate(0, 0, -(d + 0.6) / 2);
          bat.geo(g, m.toit, new THREE.Matrix4().makeTranslation((m.x0 + m.x1) / 2, m.h, (m.z0 + m.z1) / 2));
          break;
        }
        case 'entrepot': {
          bat.pave(m.x0, y0, m.z0, m.x1, m.h, m.z1, m.couleur, false, assombrir(m.couleur, 0.85));
          const cx = (m.x0 + m.x1) / 2;
          bat.pave(cx - 3, y0, m.z1, cx + 3, 4.5, m.z1 + 0.1, 0x4c525c);
          bat.pave(cx - 3, y0, m.z0 - 0.1, cx + 3, 4.5, m.z0, 0x4c525c);
          for (let x = m.x0 + 2; x < m.x1 - 2; x += 4) bat.pave(x, m.h, m.z0 + 1, x + 0.4, m.h + 0.3, m.z1 - 1, assombrir(m.couleur, 0.7));
          break;
        }
        case 'conteneur':
          bat.pave(m.x0, y0, m.z0, m.x1, m.h, m.z1, m.couleur, false, assombrir(m.couleur, 0.85));
          for (let z = m.z0 + 0.5; z < m.z1 - 0.3; z += 0.8) {
            bat.pave(m.x0 - 0.05, y0 + 0.2, z, m.x0, m.h - 0.2, z + 0.25, assombrir(m.couleur, 0.8));
            bat.pave(m.x1, y0 + 0.2, z, m.x1 + 0.05, m.h - 0.2, z + 0.25, assombrir(m.couleur, 0.8));
          }
          break;
        case 'fontaine': {
          const cx = (m.x0 + m.x1) / 2, cz = (m.z0 + m.z1) / 2, rr = (m.x1 - m.x0) / 2;
          bat.cylindre(rr, rr, 0.8, cx, y0, cz, m.couleur, 12);
          bat.cylindre(rr * 0.85, rr * 0.85, 0.05, cx, y0 + 0.8, cz, 0x5fb3e0, 12);
          bat.cylindre(0.4, 0.3, 1.8, cx, y0, cz, m.couleur, 8);
          bat.cylindre(1.1, 1.1, 0.15, cx, y0 + 1.8, cz, m.couleur, 10);
          break;
        }
        case 'kiosque': {
          const cx = (m.x0 + m.x1) / 2, cz = (m.z0 + m.z1) / 2, rr = (m.x1 - m.x0) / 2;
          bat.cylindre(rr, rr, 0.3, cx, y0, cz, m.couleur, 8);
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            bat.cylindre(0.1, 0.1, 2.6, cx + Math.cos(a) * rr * 0.8, y0 + 0.3, cz + Math.sin(a) * rr * 0.8, 0xf2f2f2, 5);
          }
          bat.cylindre(rr + 0.5, 0.2, 1.6, cx, y0 + 2.9, cz, m.toit, 8);
          break;
        }
      }
    }
    if (!bat.vide()) {
      const meshBat = new THREE.Mesh(bat.construire(), this.matBat);
      meshBat.castShadow = true;
      meshBat.receiveShadow = true;
      this.ajouter(r, meshBat);
    }

    // mobilier
    for (const p of b.props) {
      if (this.propsTombes.has(p.id)) continue;
      const y = p.x >= ix0 && p.z >= iz0 ? 0.15 : 0;
      this.q.setFromAxisAngle(this.haut, p.cap + (p.type === 'arbre' ? (p.x * 7.13) % 6.28 : 0));
      const s = p.type === 'arbre' ? 0.85 + ((p.x * 3.7 + p.z * 1.3) % 1 + 1) % 1 * 0.4 : 1;
      this.m.compose(new THREE.Vector3(p.x, y, p.z), this.q, new THREE.Vector3(s, s, s));
      const i = this.reserves[p.type].prendre(this.m, p.type === 'voiture' ? p.couleur : undefined);
      r.props.push({ type: p.type, i, id: p.id });
      this.propsVus.set(p.id, { type: p.type, i });
    }
    for (const o of b.objets) {
      if (this.objetsPris.has(o.id)) continue;
      const res = o.type === 'bonus' ? this.bonusRes[o.bonus!] : o.type === 'cle' ? this.clesRes : this.piecesRes;
      this.m.makeTranslation(o.x, 1.1, o.z);
      r.pieces.push({ i: res.prendre(this.m), id: o.id, x: o.x, z: o.z, res });
    }
    return r;
  }

  private ajouter(r: BlocRendu, o: THREE.Mesh): void {
    this.groupe.add(o);
    r.objets.push(o);
  }

  /** Matériau partagé du mobilier (pour les débris). */
  get materiauProps(): THREE.MeshStandardMaterial {
    return this.matProp;
  }

  dispose(): void {
    for (const r of this.blocs.values()) this.liberer(r);
    this.blocs.clear();
    this.groupe.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const mat = o.material as THREE.MeshStandardMaterial;
        mat.map?.dispose();
        mat.dispose();
      }
    });
  }
}

function assombrir(c: number, f: number): number {
  const r = ((c >> 16) & 255) * f, g = ((c >> 8) & 255) * f, b = (c & 255) * f;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}
