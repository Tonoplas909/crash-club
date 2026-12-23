import { clamp, wrapAngle } from './math';
import { BLOC, ROUTE, type Monde } from './monde';
import { avant, vitesseLong } from './physique';
import type { Entree, Vehicule } from './types';

/**
 * Pilotes automatiques.
 *
 * La police fonce sur le joueur en visant là où il sera, évite les murs avec trois rayons (devant, à gauche,
 * à droite) et recule quand elle reste coincée. Elle ne freine presque jamais : c'est ce qui la fait finir
 * dans les murs quand le joueur tourne au dernier moment.
 *
 * Les civils roulent à droite sur les routes et tournent au hasard aux carrefours.
 */

export function piloterPolice(v: Vehicule, cible: Vehicule, monde: Monde, dt: number, hasard: number): Entree {
  const vl = vitesseLong(v);
  // coincé : marche arrière en contre-braquant
  if (v.marcheArriere > 0) {
    v.marcheArriere -= dt;
    return { gaz: 0, frein: 1, direction: v.sens };
  }
  const dx0 = cible.x - v.x, dz0 = cible.z - v.z;
  const dist = Math.hypot(dx0, dz0);
  const anticipation = clamp(dist / 35, 0, 1.1);
  const tx = cible.x + cible.vx * anticipation, tz = cible.z + cible.vz * anticipation;
  const voulu = Math.atan2(tx - v.x, tz - v.z);
  let ecart = wrapAngle(voulu - v.cap);

  // évitement des bâtiments
  const L = 6 + Math.max(0, vl) * 0.65;
  const [fx, fz] = avant(v);
  const libreDevant = monde.rayon(v.x, v.z, fx, fz, L);
  let frein = 0;
  if (libreDevant < L && dist > libreDevant + 2) {
    const a = 0.55;
    const g = monde.rayon(v.x, v.z, Math.sin(v.cap + a), Math.cos(v.cap + a), L);
    const d = monde.rayon(v.x, v.z, Math.sin(v.cap - a), Math.cos(v.cap - a), L);
    const cote = Math.abs(g - d) < 1 ? (ecart >= 0 ? 1 : -1) : g > d ? 1 : -1;
    const urgence = 1 - libreDevant / L;
    ecart = ecart * (1 - urgence) + cote * 1.4 * urgence;
    if (libreDevant < 5 && vl > 14) frein = 1;
  }

  // détection de blocage
  if (Math.abs(vl) < 1.5) v.bloque += dt;
  else v.bloque = Math.max(0, v.bloque - dt * 2);
  if (v.bloque > 1.1) {
    v.bloque = 0;
    v.marcheArriere = 0.8 + hasard * 0.6;
    v.sens = ecart >= 0 ? -1 : 1;
  }
  const direction = clamp(ecart * 2.4, -1, 1);
  // joueur presque arrêté : on vient se coller à lui pour le bloquer, sans le percuter
  const vCible = Math.hypot(cible.vx, cible.vz);
  if (dist < 12 && vCible < 4) {
    if (vl > 5) return { gaz: 0, frein: 1, direction };
    return { gaz: dist > 5 ? 0.5 : 0, frein: 0, direction };
  }
  return { gaz: frein ? 0 : 1, frein, direction };
}

const DIRS: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const centreCarrefour = (ix: number, iz: number): [number, number] => [ix * BLOC + ROUTE / 2, iz * BLOC + ROUTE / 2];

/** Place un civil sur une voie : sens de circulation et carrefour visé. */
export function engagerCivil(v: Vehicule, sens: number): void {
  const [dx, dz] = DIRS[sens];
  v.sens = sens;
  v.cap = Math.atan2(dx, dz);
  // prochain carrefour dans le sens de la marche
  const ix = dx > 0 ? Math.floor((v.x - ROUTE / 2) / BLOC) + 1 : dx < 0 ? Math.ceil((v.x - ROUTE / 2) / BLOC) - 1 : Math.round((v.x - ROUTE / 2) / BLOC);
  const iz = dz > 0 ? Math.floor((v.z - ROUTE / 2) / BLOC) + 1 : dz < 0 ? Math.ceil((v.z - ROUTE / 2) / BLOC) - 1 : Math.round((v.z - ROUTE / 2) / BLOC);
  v.carrefour = [ix, iz];
  v.virage = -1;
}

/** Décalage vers la voie de droite. */
const VOIE = 3;
const droite = (sens: number): [number, number] => {
  const [dx, dz] = DIRS[sens];
  return [-dz, dx];
};

export function piloterCivil(v: Vehicule, monde: Monde, voisins: Vehicule[], hasard: () => number): Entree {
  if (v.panique || v.detruit) return { gaz: 0, frein: 1, direction: 0, arret: true };
  const [ix, iz] = v.carrefour;
  const [cx, cz] = centreCarrefour(ix, iz);
  const [dx, dz] = DIRS[v.sens];
  // distance restante jusqu'au centre du carrefour, le long de la route
  const reste = (cx - v.x) * dx + (cz - v.z) * dz;
  if (v.virage < 0 && reste < 14) {
    // choix de la sortie : tout droit de préférence, jamais demi-tour
    const options: number[] = [];
    for (const s of [v.sens, v.sens, v.sens, (v.sens + 1) & 3, (v.sens + 3) & 3]) if (monde.segment(ix, iz, s)) options.push(s);
    v.virage = options.length ? options[Math.floor(hasard() * options.length)] : (v.sens + 2) & 3;
  }
  let px: number, pz: number;
  if (v.virage >= 0 && reste < 9) {
    const [ox, oz] = DIRS[v.virage];
    const [rx, rz] = droite(v.virage);
    px = cx + ox * 10 + rx * VOIE;
    pz = cz + oz * 10 + rz * VOIE;
    // carrefour passé : on s'engage sur le nouveau tronçon
    const avance = (v.x - cx) * ox + (v.z - cz) * oz;
    if (v.virage === v.sens ? reste < -1.5 : avance > VOIE + 2.5) {
      v.sens = v.virage;
      v.carrefour = [ix + ox, iz + oz];
      v.virage = -1;
    }
  } else {
    const [rx, rz] = droite(v.sens);
    // point de visée 9 m devant, sur la voie de droite
    const base = (v.x - cx) * dx + (v.z - cz) * dz + 9;
    px = cx + dx * base + rx * VOIE;
    pz = cz + dz * base + rz * VOIE;
  }
  const voulu = Math.atan2(px - v.x, pz - v.z);
  const ecart = wrapAngle(voulu - v.cap);
  // ralentit en virage et derrière un véhicule
  const vl = vitesseLong(v);
  let vitesseVoulue = v.virage >= 0 && v.virage !== v.sens && reste < 16 ? 7 : v.def.vitesseMax;
  const [fx, fz] = avant(v);
  for (const o of voisins) {
    if (o === v) continue;
    const ox = o.x - v.x, oz = o.z - v.z;
    const devant = ox * fx + oz * fz;
    if (devant <= 0 || devant > 12) continue;
    const cote = Math.abs(ox * -fz + oz * fx);
    if (cote < 2.2) vitesseVoulue = Math.min(vitesseVoulue, (devant - 5) * 1.2);
  }
  const gaz = vl < vitesseVoulue ? 1 : 0;
  const frein = vl > vitesseVoulue + 2 ? 1 : 0;
  return { gaz, frein, direction: clamp(ecart * 2.5, -1, 1) };
}
