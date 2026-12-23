import { clamp } from './math';
import type { Monde } from './monde';
import type { Entree, Role, Vehicule, VehiculeDef } from './types';

/**
 * Physique d'arcade vue de dessus.
 *
 * La voiture garde sa vitesse dans le repère du monde ; à chaque pas, la part latérale (perpendiculaire au cap)
 * est amortie par l'adhérence. Freiner fort à haute vitesse baisse l'adhérence : l'arrière décroche et la voiture
 * glisse. Pour les chocs, chaque véhicule est approché par deux cercles (avant et arrière) : un choc décentré
 * fait pivoter la voiture.
 */

export const PAS = 1 / 60;

export function creerVehicule(uid: number, role: Role, def: VehiculeDef, x: number, z: number, cap: number, couleur = def.couleur): Vehicule {
  return {
    uid, role, def, couleur, x, z, vx: 0, vz: 0, cap, vCap: 0,
    masse: def.masse,
    inertie: (def.masse * (def.longueur ** 2 + def.largeur ** 2)) / 12,
    vie: def.vie, detruit: false, depuisDetruit: 0, glisse: 0, surHerbe: false, braq: 0,
    entree: { gaz: 0, frein: 0, direction: 0 },
    bloque: 0, marcheArriere: 0, sens: 0, carrefour: [0, 0], virage: -1, panique: false, coupe: 0, frole: 0, dernierChoc: -1,
  };
}

/** Avant du véhicule. */
export const avant = (v: Vehicule): [number, number] => [Math.sin(v.cap), Math.cos(v.cap)];
/** Gauche du conducteur. */
export const gauche = (v: Vehicule): [number, number] => [Math.cos(v.cap), -Math.sin(v.cap)];
export const vitesse = (v: Vehicule): number => Math.hypot(v.vx, v.vz);
export const vitesseLong = (v: Vehicule): number => v.vx * Math.sin(v.cap) + v.vz * Math.cos(v.cap);

/** Avance d'un pas. `vmax` permet de moduler la vitesse de pointe (police). */
export function avancer(v: Vehicule, e: Entree, monde: Monde, dt: number, vmax = v.def.vitesseMax): void {
  const d = v.def;
  const [fx, fz] = avant(v);
  const [gx, gz] = gauche(v);
  let vl = v.vx * fx + v.vz * fz;
  let vt = v.vx * gx + v.vz * gz;
  v.surHerbe = monde.surHerbe(v.x, v.z);
  if (v.detruit) e = { gaz: 0, frein: v.role === 'joueur' ? 1.6 : 0.6, direction: 0, arret: true };
  v.entree = e;

  const herbe = v.surHerbe && d.masse < 10000;
  const pointe = vmax * (herbe ? 0.72 : 1);
  if (e.arret) {
    vl -= Math.sign(vl) * Math.min(Math.abs(vl), 20 * e.frein * dt);
  } else if (e.frein > 0) {
    if (vl > 0.8) vl = Math.max(0, vl - 20 * e.frein * dt);
    else vl = Math.max(-pointe * 0.35, vl - d.acceleration * 0.6 * e.frein * dt);
  } else if (e.gaz > 0) {
    if (vl < 0) vl = Math.min(0, vl + 20 * dt);
    else vl += d.acceleration * e.gaz * Math.max(0, 1 - (vl / pointe) ** 2) * dt;
  }
  // au-delà de la vitesse de pointe (herbe, choc) : freinage progressif ; frottements
  if (vl > pointe) vl -= (vl - pointe) * 2 * dt;
  vl -= vl * (herbe ? 0.5 : 0.12) * dt;
  if (Math.abs(vl) < 0.05 && e.gaz === 0) vl = 0;

  // adhérence latérale : coup de frein à haute vitesse = dérapage
  const derapage = e.frein > 0 && vl > 9;
  const grip = d.adherence * (herbe ? 0.6 : 1) * (derapage ? 0.28 : 1) * (v.detruit ? 0.6 : 1);
  vt *= Math.exp(-grip * dt);
  v.glisse = clamp((Math.abs(vt) - 1.5) / 5, 0, 1);

  // direction : rotation proportionnelle à la vitesse, un peu moins vive à fond
  const sens = vl >= 0 ? 1 : -1;
  const facteur = clamp(Math.abs(vl) / 6, 0, 1) * (1 - 0.2 * clamp(Math.abs(vl) / Math.max(1, d.vitesseMax), 0, 1));
  const cible = e.direction * d.braquage * facteur * sens * (derapage ? 1.25 : 1);
  v.vCap += (cible - v.vCap) * Math.min(1, dt * (v.detruit ? 2 : 9));
  v.braq += (e.direction - v.braq) * Math.min(1, dt * 12);

  v.vx = fx * vl + gx * vt;
  v.vz = fz * vl + gz * vt;
  v.cap += v.vCap * dt;
  v.x += v.vx * dt;
  v.z += v.vz * dt;
}

/** Les deux cercles de collision : centres et rayon. */
export function cercles(v: Vehicule): { x: number; z: number; ox: number; oz: number; r: number }[] {
  const r = v.def.largeur / 2;
  const o = Math.max(0, v.def.longueur / 2 - r);
  const [fx, fz] = avant(v);
  return [
    { x: v.x + fx * o, z: v.z + fz * o, ox: fx * o, oz: fz * o, r },
    { x: v.x - fx * o, z: v.z - fz * o, ox: -fx * o, oz: -fz * o, r },
  ];
}

/** Bras de levier du point (ox, oz) pour la normale (nx, nz), avec la convention du cap. */
const levier = (ox: number, oz: number, nx: number, nz: number): number => oz * nx - ox * nz;

export interface Choc {
  x: number;
  z: number;
  /** vitesse d'impact (normale), m/s */
  force: number;
}

/** Chocs contre les bâtiments. Renvoie le plus violent (ou null). */
export function collisionsMonde(v: Vehicule, monde: Monde): Choc | null {
  let pire: Choc | null = null;
  for (let iter = 0; iter < 2; iter++) {
    for (const c of cercles(v)) {
      for (const b of monde.autour(c.x, c.z)) {
        for (const m of b.batiments) {
          const px = clamp(c.x, m.x0, m.x1), pz = clamp(c.z, m.z0, m.z1);
          let nx = c.x - px, nz = c.z - pz;
          let dist = Math.hypot(nx, nz);
          let pen: number;
          if (dist > 1e-6) {
            if (dist >= c.r) continue;
            nx /= dist; nz /= dist;
            pen = c.r - dist;
          } else {
            // centre dans le bâtiment : sortie par le côté le plus proche
            const g = c.x - m.x0, dr = m.x1 - c.x, h = c.z - m.z0, bas = m.z1 - c.z;
            const mini = Math.min(g, dr, h, bas);
            nx = mini === g ? -1 : mini === dr ? 1 : 0;
            nz = mini === h ? -1 : mini === bas ? 1 : 0;
            dist = 0;
            pen = mini + c.r;
          }
          v.x += nx * pen;
          v.z += nz * pen;
          const k = levier(c.ox, c.oz, nx, nz);
          const vn = v.vx * nx + v.vz * nz + v.vCap * k;
          if (vn < 0) {
            const e = 0.25;
            const j = (-(1 + e) * vn) / (1 / v.masse + (k * k) / v.inertie);
            v.vx += (j * nx) / v.masse;
            v.vz += (j * nz) / v.masse;
            v.vCap += (j * k) / v.inertie;
            // frottement contre le mur
            const tx = -nz, tz = nx;
            const vt = v.vx * tx + v.vz * tz;
            const jt = clamp(-vt * v.masse, -0.35 * j, 0.35 * j);
            v.vx += (jt * tx) / v.masse;
            v.vz += (jt * tz) / v.masse;
            if (!pire || -vn > pire.force) pire = { x: px, z: pz, force: -vn };
          }
        }
      }
    }
  }
  return pire;
}

/** Choc entre deux véhicules. Renvoie la vitesse d'impact (0 s'il n'y a pas contact). */
export function collisionVehicules(a: Vehicule, b: Vehicule): Choc | null {
  const portee = (a.def.longueur + b.def.longueur) / 2 + 0.5;
  if (Math.abs(a.x - b.x) > portee || Math.abs(a.z - b.z) > portee) return null;
  let pire: Choc | null = null;
  for (const ca of cercles(a)) {
    for (const cb of cercles(b)) {
      let nx = ca.x - cb.x, nz = ca.z - cb.z;
      const dist = Math.hypot(nx, nz);
      const rr = ca.r + cb.r;
      if (dist >= rr || dist < 1e-6) continue;
      nx /= dist; nz /= dist;
      const pen = rr - dist;
      const ia = 1 / a.masse, ib = 1 / b.masse;
      a.x += nx * pen * (ia / (ia + ib));
      a.z += nz * pen * (ia / (ia + ib));
      b.x -= nx * pen * (ib / (ia + ib));
      b.z -= nz * pen * (ib / (ia + ib));
      // point de contact, vu de chaque centre
      const px = cb.x + nx * cb.r, pz = cb.z + nz * cb.r;
      const oax = px - a.x, oaz = pz - a.z, obx = px - b.x, obz = pz - b.z;
      const ka = levier(oax, oaz, nx, nz), kb = levier(obx, obz, nx, nz);
      const vn = a.vx * nx + a.vz * nz + a.vCap * ka - (b.vx * nx + b.vz * nz + b.vCap * kb);
      if (vn >= 0) continue;
      const e = 0.35;
      const j = (-(1 + e) * vn) / (ia + ib + (ka * ka) / a.inertie + (kb * kb) / b.inertie);
      a.vx += j * nx * ia; a.vz += j * nz * ia; a.vCap += (j * ka) / a.inertie;
      b.vx -= j * nx * ib; b.vz -= j * nz * ib; b.vCap -= (j * kb) / b.inertie;
      if (!pire || -vn > pire.force) pire = { x: px, z: pz, force: -vn };
    }
  }
  return pire;
}

/** Souffle d'une explosion : pousse et fait tourner. */
export function souffle(v: Vehicule, x: number, z: number, puissance: number, portee: number): number {
  const dx = v.x - x, dz = v.z - z;
  const d = Math.hypot(dx, dz);
  if (d > portee || d < 1e-3) return 0;
  const f = 1 - d / portee;
  const dv = (puissance * f * 1500) / Math.max(800, v.masse);
  v.vx += (dx / d) * dv;
  v.vz += (dz / d) * dv;
  v.vCap += (((v.uid % 2) * 2 - 1) * dv) / 4;
  return f;
}
