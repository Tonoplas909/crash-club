import type { Equipement } from './ameliorations';
import { BONUS, type BonusId } from './bonus';
import { clamp, rng, wrapAngle } from './math';
import type { Stats } from './missions';
import { PROPS, type Monde, type Objet, type Prop } from './monde';
import { engagerCivil, piloterCivil, piloterPolice } from './ia';
import { PAS, avancer, cercles, collisionVehicules, collisionsMonde, creerVehicule, souffle, vitesse } from './physique';
import { BANQUE, CIVILE, PIECES_BANQUE, COULEURS_CIVILES, POINTS_POLICE, POLICE } from './vehicules';
import type { Entree, PoliceId, Vehicule, VehiculeDef, VoitureDef } from './types';

/**
 * Une partie : le joueur, la police qui monte en puissance, la circulation, le mobilier renversé et les pièces.
 * Les bonus agissent dès qu'on les ramasse. Détruire, frôler et déraper font monter un combo, qui multiplie les points.
 * Tout est déterministe : même ville, même voiture et mêmes commandes donnent la même partie.
 *
 * Le niveau de recherche (1 à 6 étoiles) monte avec le temps et les voitures de police détruites.
 * Il décide du nombre de poursuivants et de leur type : voitures, 4×4, fourgons, hélicoptère puis chars.
 * La partie finit quand la voiture est une épave, ou quand la police l'immobilise (arrestation).
 */

export type Evenement =
  | { type: 'choc'; x: number; z: number; force: number; joueur: boolean }
  | { type: 'explosion'; x: number; z: number; taille: number }
  | { type: 'prop'; prop: Prop; vx: number; vz: number; joueur: boolean }
  | { type: 'objet'; objet: Objet }
  | { type: 'etoile'; etoiles: number; baisse: boolean }
  | { type: 'bonus'; bonus: BonusId }
  | { type: 'finBonus'; bonus: BonusId }
  | { type: 'points'; nom: string; points: number }
  | { type: 'banque'; x: number; z: number; pieces: number }
  | { type: 'detruit'; nom: string; points: number }
  | { type: 'fin'; raison: 'epave' | 'arrete' };

export interface Helico {
  x: number;
  z: number;
  vx: number;
  vz: number;
  cap: number;
}

export interface Mine {
  id: number;
  x: number;
  z: number;
  age: number;
}

/** Combo : un cran de multiplicateur toutes les 2 actions, perdu après DUREE_COMBO secondes sans rien. */
export const DUREE_COMBO = 5;
const MULTI_MAX = 5;
const PORTEE_AIMANT = 17;
const PORTEE_IMPULSION = 45;
const DUREE_COUPURE = 5;

/** Chaleur nécessaire pour chaque étoile au-delà de la première. */
export const SEUILS_ETOILES = [22, 50, 90, 135, 190];
const MAX_POLICE = [2, 3, 4, 6, 8, 10];
const MAX_CIVILS = 12;

export class Partie {
  temps = 0;
  chaleur = 0;
  etoiles = 1;
  bonus = 0;
  pieces = 0;
  detruits = 0;
  props = 0;
  arrestation = 0;
  bonusPris = 0;
  frolements = 0;
  derapage = 0;
  banques = 0;
  combo = 0;
  comboReste = 0;
  comboMax = 0;
  /** bonus actifs : secondes restantes et durée totale */
  effets: Partial<Record<BonusId, { reste: number; duree: number }>> = {};
  mines: Mine[] = [];
  etat: 'course' | 'fin' = 'course';
  raison: 'epave' | 'arrete' | null = null;
  /** secondes depuis la fin (la scène continue de vivre derrière l'écran de fin) */
  finDepuis = 0;
  joueur: Vehicule;
  vehicules: Vehicule[] = [];
  helico: Helico | null = null;
  propsTombes = new Set<string>();
  objetsPris = new Set<string>();
  private evenements: Evenement[] = [];
  private uid = 1;
  private hasard: () => number;
  private prochainFlic = 2;
  private prochainCivil = 0;
  private prochaineBanque = 15;
  private prochaineMine = 0;
  private derive = 0;
  private deriveFin = 0;

  constructor(readonly monde: Monde, readonly voiture: VoitureDef, graine: number, private equip: Equipement = { belier: 1, gadgets: 1 }) {
    this.hasard = rng(graine ^ 0x5bd1e995);
    this.joueur = creerVehicule(this.uid++, 'joueur', voiture, 6, 24, 0);
    this.vehicules.push(this.joueur);
    // un peu de circulation dès le départ
    for (let k = 0; k < 6; k++) this.apparitionCivil(30, 90);
  }

  get score(): number {
    return Math.floor(this.temps * 10 + this.bonus);
  }

  /** Multiplicateur de points du combo. */
  get multi(): number {
    return Math.min(MULTI_MAX, 1 + Math.floor(this.combo / 2));
  }

  /** Taille du joueur par rapport à la normale (bonus géant). */
  get echelle(): number {
    return this.joueur.def.longueur / this.voiture.longueur;
  }

  get stats(): Stats {
    return {
      props: this.props, temps: this.temps, pieces: this.pieces, bonusPris: this.bonusPris, detruits: this.detruits,
      frolements: this.frolements, derapage: this.derapage, comboMax: this.comboMax, score: this.score, banques: this.banques,
    };
  }

  actif(b: BonusId): boolean {
    return (this.effets[b]?.reste ?? 0) > 0;
  }

  /** Événements depuis le dernier appel (pour le son, les effets et l'interface). */
  vider(): Evenement[] {
    const e = this.evenements;
    this.evenements = [];
    return e;
  }

  pas(entree: Entree): void {
    const dt = PAS;
    const j = this.joueur;
    if (this.etat === 'course') {
      this.temps += dt;
      this.chaleur += dt;
      if (this.actif('double')) this.bonus += 10 * dt;
      const e = 1 + SEUILS_ETOILES.filter((s) => this.chaleur >= s).length;
      if (e !== this.etoiles) {
        this.evenements.push({ type: 'etoile', etoiles: e, baisse: e < this.etoiles });
        this.etoiles = e;
      }
      this.gererEffets(dt);
      this.comboReste -= dt;
      if (this.comboReste <= 0) this.combo = 0;
    } else {
      this.finDepuis += dt;
    }

    this.gererPolice(dt);
    this.gererCivils(dt);
    this.gererHelico(dt);

    // pilotage puis mouvement
    const boostBase = 0.65 + 0.35 * (j.def.vitesseMax / 30);
    for (const v of this.vehicules) {
      let e: Entree;
      let vmax = v.def.vitesseMax;
      if (v === j) {
        e = this.etat === 'course' ? entree : { gaz: 0, frein: 1, direction: 0, arret: true };
        if (this.etat === 'course' && this.actif('nitro') && e.frein === 0) {
          vmax *= 1.4;
          if (vitesse(j) < vmax * 0.95) {
            j.vx += Math.sin(j.cap) * 14 * dt;
            j.vz += Math.cos(j.cap) * 14 * dt;
          }
        }
      } else if (v.coupe > 0) {
        v.coupe -= dt;
        e = { gaz: 0, frein: 0.3, direction: 0, arret: true };
      } else if (v.role === 'police') {
        e = this.etat === 'course' ? piloterPolice(v, j, this.monde, dt, this.hasard()) : { gaz: 0, frein: 0.8, direction: 0, arret: true };
        const d = Math.hypot(v.x - j.x, v.z - j.z);
        vmax *= boostBase * (1 + clamp((d - 45) / 120, 0, 0.3) + (this.helico ? 0.06 : 0) + (this.etoiles - 1) * 0.015);
      } else e = piloterCivil(v, this.monde, this.vehicules, this.hasard);
      avancer(v, e, this.monde, dt, vmax);
      if (v.detruit) v.depuisDetruit += dt;
    }

    // chocs contre les bâtiments
    for (const v of this.vehicules) {
      const c = collisionsMonde(v, this.monde);
      if (!c) continue;
      this.degats(v, c.force, 1);
      if (c.force > 3) this.evenements.push({ type: 'choc', x: c.x, z: c.z, force: c.force, joueur: v === j });
    }
    // chocs entre véhicules
    const n = this.vehicules.length;
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        const va = this.vehicules[a], vb = this.vehicules[b];
        const c = collisionVehicules(va, vb);
        if (!c) continue;
        const somme = va.masse + vb.masse;
        this.degats(va, c.force, ((2 * vb.masse) / somme) * (vb === j ? this.percussion : 1));
        this.degats(vb, c.force, ((2 * va.masse) / somme) * (va === j ? this.percussion : 1));
        if (va === j) vb.frole = 2;
        else if (vb === j) va.frole = 2;
        if (c.force > 2) {
          if (va.def.id === 'civile') va.panique = true;
          if (vb.def.id === 'civile') vb.panique = true;
        }
        if (c.force > 2.5) this.evenements.push({ type: 'choc', x: c.x, z: c.z, force: c.force, joueur: va === j || vb === j });
      }
    }

    this.sauterMines(dt);
    this.renverser();
    this.ramasser();
    if (this.etat === 'course') {
      this.froler();
      this.deraper(dt);
    }
    this.exploser();
    this.arreter(dt);
    // épaves et véhicules trop loin : retirés
    this.vehicules = this.vehicules.filter((v) => {
      if (v === j) return true;
      const d = Math.hypot(v.x - j.x, v.z - j.z);
      if (v.detruit) return v.depuisDetruit < 25 && !(v.depuisDetruit > 10 && d > 60);
      return d < (v.role === 'police' ? 170 : 140);
    });
  }

  private degats(v: Vehicule, force: number, facteur: number): void {
    if (v.detruit) return;
    const role = v.role === 'joueur' ? 0.6 : v.role === 'police' ? 1.25 : 1;
    this.blesser(v, Math.max(0, force - 4.5) * 2.6 * facteur * role);
  }

  /** Retire de la vie, sauf bouclier ; le géant encaisse mieux. */
  private blesser(v: Vehicule, montant: number): void {
    if (v === this.joueur) {
      if (this.actif('bouclier')) return;
      if (this.actif('geant')) montant *= 0.3;
    }
    v.vie -= montant;
  }

  /** Multiplicateur des dégâts infligés par le joueur. */
  private get percussion(): number {
    return this.equip.belier * (this.actif('geant') ? 3 : this.actif('nitro') ? 1.5 : 1);
  }

  /** Points avec le combo et les points doublés. Renvoie ce qui a été ajouté. */
  private marquer(points: number): number {
    const p = points * this.multi * (this.actif('double') ? 2 : 1);
    this.bonus += p;
    return p;
  }

  private monterCombo(): void {
    this.combo++;
    this.comboMax = Math.max(this.comboMax, this.combo);
    this.comboReste = DUREE_COMBO;
  }

  // ---------------------------------------------------------------- bonus

  private declencher(b: BonusId): void {
    const j = this.joueur;
    this.bonusPris++;
    const duree = BONUS[b].duree * this.equip.gadgets;
    if (duree > 0) this.effets[b] = { reste: duree, duree };
    if (b === 'geant') this.grandir(true);
    else if (b === 'mines') this.prochaineMine = 0;
    else if (b === 'impulsion') {
      for (const v of this.vehicules) {
        if (v.role === 'police' && !v.detruit && Math.hypot(v.x - j.x, v.z - j.z) < PORTEE_IMPULSION) v.coupe = DUREE_COUPURE * this.equip.gadgets;
      }
      this.arrestation = 0;
    } else if (b === 'papiers') {
      // retour au début de l'étoile précédente
      this.chaleur = this.etoiles >= 3 ? SEUILS_ETOILES[this.etoiles - 3] : 0;
    }
    this.evenements.push({ type: 'bonus', bonus: b });
  }

  private grandir(oui: boolean): void {
    const j = this.joueur, d = this.voiture;
    const k = oui ? Math.min(1.6, Math.max(1.15, 11 / d.longueur)) : 1;
    j.def = oui ? { ...d, longueur: d.longueur * k, largeur: d.largeur * k, hauteur: d.hauteur * k } : d;
    j.masse = d.masse * (oui ? 5 : 1);
    j.inertie = (j.masse * (j.def.longueur ** 2 + j.def.largeur ** 2)) / 12;
  }

  private gererEffets(dt: number): void {
    for (const [b, e] of Object.entries(this.effets) as [BonusId, { reste: number; duree: number }][]) {
      e.reste -= dt;
      if (b === 'mines') {
        this.prochaineMine -= dt;
        if (this.prochaineMine <= 0) {
          this.prochaineMine = 0.55;
          const j = this.joueur, o = j.def.longueur / 2 + 1;
          this.mines.push({ id: this.uid++, x: j.x - Math.sin(j.cap) * o, z: j.z - Math.cos(j.cap) * o, age: 0 });
        }
      }
      if (e.reste > 0) continue;
      delete this.effets[b];
      if (b === 'geant') this.grandir(false);
      this.evenements.push({ type: 'finBonus', bonus: b });
    }
  }

  /** Les mines sautent au passage de la police et des civils, jamais du joueur. */
  private sauterMines(dt: number): void {
    this.mines = this.mines.filter((m) => {
      m.age += dt;
      const touche = this.vehicules.some((v) => v !== this.joueur && !v.detruit && cercles(v).some((c) => (c.x - m.x) ** 2 + (c.z - m.z) ** 2 < (c.r + 0.8) ** 2));
      if (!touche) return m.age < 25;
      this.evenements.push({ type: 'explosion', x: m.x, z: m.z, taille: 0.7 });
      for (const v of this.vehicules) {
        if (v === this.joueur) continue;
        const f = souffle(v, m.x, m.z, 8, 7);
        if (f > 0 && !v.detruit) this.blesser(v, 170 * f);
      }
      return false;
    });
  }

  // ---------------------------------------------------------------- figures

  /** Passer tout près d'un véhicule en roulant vite, sans le toucher. */
  private froler(): void {
    const j = this.joueur;
    const vj = vitesse(j);
    const cj = cercles(j);
    for (const v of this.vehicules) {
      if (v === j || v.detruit) continue;
      const d = Math.hypot(v.x - j.x, v.z - j.z);
      if (d > (v.def.longueur + j.def.longueur) / 2 + 4) {
        if (v.frole === 1) {
          this.frolements++;
          this.monterCombo();
          this.evenements.push({ type: 'points', nom: 'Frôlement', points: this.marquer(25) });
        }
        v.frole = 0;
        continue;
      }
      if (v.frole !== 0 || vj < 14 || Math.hypot(v.vx - j.vx, v.vz - j.vz) < 10) continue;
      if (cercles(v).some((a) => cj.some((b) => Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r < 1.3))) v.frole = 1;
    }
  }

  /** Dérapage : les points s'accumulent tant que ça glisse et tombent une fois la voiture redressée. */
  private deraper(dt: number): void {
    const j = this.joueur;
    if (j.glisse > 0.3 && vitesse(j) > 10) {
      this.derive += j.glisse * vitesse(j) * dt;
      this.deriveFin = 0.35;
      return;
    }
    this.deriveFin -= dt;
    if (this.deriveFin > 0 || this.derive === 0) return;
    if (this.derive > 6) {
      this.monterCombo();
      const points = this.marquer(Math.round(this.derive * 2));
      this.derapage += points;
      this.evenements.push({ type: 'points', nom: 'Dérapage', points });
    }
    this.derive = 0;
  }

  /** Mobilier percuté : il tombe (et ralentit un peu le véhicule). */
  private renverser(): void {
    for (const v of this.vehicules) {
      if (Math.abs(v.vx) + Math.abs(v.vz) < 0.5) continue;
      const cs = cercles(v);
      for (const b of this.monde.autour(v.x, v.z)) {
        for (const p of b.props) {
          if (this.propsTombes.has(p.id)) continue;
          const pr = PROPS[p.type];
          const touche = cs.some((c) => (c.x - p.x) ** 2 + (c.z - p.z) ** 2 < (c.r + pr.rayon) ** 2);
          if (!touche) continue;
          this.propsTombes.add(p.id);
          const f = v.masse / (v.masse + pr.masse * 1.6);
          this.evenements.push({ type: 'prop', prop: p, vx: v.vx * 1.15, vz: v.vz * 1.15, joueur: v === this.joueur });
          v.vx *= f;
          v.vz *= f;
          if (v === this.joueur && this.etat === 'course') {
            this.props++;
            this.marquer(5);
          }
        }
      }
    }
  }

  private ramasser(): void {
    if (this.etat !== 'course') return;
    const j = this.joueur;
    for (const b of this.monde.autour(j.x, j.z)) {
      for (const o of b.objets) {
        if (this.objetsPris.has(o.id)) continue;
        const portee2 = (j.def.largeur / 2 + (o.type === 'bonus' ? 2.3 : 1.6)) ** 2 + (j.def.longueur / 2) ** 2 * 0.5;
        const d2 = (o.x - j.x) ** 2 + (o.z - j.z) ** 2;
        if (d2 > portee2 && !(o.type === 'piece' && this.actif('aimant') && d2 < PORTEE_AIMANT ** 2)) continue;
        this.objetsPris.add(o.id);
        if (o.type === 'piece') {
          this.pieces++;
          this.marquer(10);
        } else if (o.type === 'bonus') {
          this.declencher(o.bonus!);
        } else {
          j.vie = Math.min(j.def.vie, j.vie + j.def.vie * 0.4);
        }
        this.evenements.push({ type: 'objet', objet: o });
      }
    }
  }

  private exploser(): void {
    for (const v of this.vehicules) {
      if (v.detruit || v.vie > 0) continue;
      v.detruit = true;
      v.vie = 0;
      const taille = v.def.masse > 10000 ? 2 : 1;
      this.evenements.push({ type: 'explosion', x: v.x, z: v.z, taille });
      for (const o of this.vehicules) {
        if (o === v) continue;
        const f = souffle(o, v.x, v.z, 9 * taille, 9 * taille);
        if (f > 0 && !o.detruit) this.blesser(o, 22 * f * (o.role === 'joueur' ? 0.6 : 1));
      }
      if (v.role === 'police' && this.etat === 'course') {
        this.monterCombo();
        const pts = this.marquer(POINTS_POLICE[v.def.id as PoliceId] ?? 100);
        this.detruits++;
        this.pieces += 2;
        this.chaleur += 5;
        this.evenements.push({ type: 'detruit', nom: v.def.nom, points: pts });
      }
      if (v.def.id === 'banque' && this.etat === 'course' && Math.hypot(v.x - this.joueur.x, v.z - this.joueur.z) < 60) {
        this.monterCombo();
        this.banques++;
        this.pieces += PIECES_BANQUE;
        this.marquer(300);
        this.evenements.push({ type: 'banque', x: v.x, z: v.z, pieces: PIECES_BANQUE });
      }
      if (v === this.joueur && this.etat === 'course') this.finir('epave');
    }
  }

  /** Arrestation : immobilisé avec la police collée à la voiture. */
  private arreter(dt: number): void {
    if (this.etat !== 'course') return;
    const j = this.joueur;
    let proches = 0;
    for (const v of this.vehicules) {
      if (v.role !== 'police' || v.detruit || v.coupe > 0) continue;
      if ((v.x - j.x) ** 2 + (v.z - j.z) ** 2 < 8 ** 2) proches++;
    }
    if (proches > 0 && vitesse(j) < 3.5 && !this.actif('bouclier')) this.arrestation += (dt / 2.6) * Math.min(2, proches);
    else this.arrestation = Math.max(0, this.arrestation - dt * 0.9);
    if (this.arrestation >= 1) {
      this.arrestation = 1;
      this.finir('arrete');
    }
  }

  private finir(raison: 'epave' | 'arrete'): void {
    this.etat = 'fin';
    this.raison = raison;
    this.evenements.push({ type: 'fin', raison });
  }

  // ---------------------------------------------------------------- apparitions

  private typePolice(): PoliceId {
    const r = this.hasard();
    const chars = this.vehicules.filter((v) => v.def.id === 'char' && !v.detruit).length;
    switch (this.etoiles) {
      case 1: case 2: return 'police';
      case 3: return r < 0.7 ? 'police' : 'quatre';
      case 4: return r < 0.5 ? 'police' : r < 0.8 ? 'quatre' : 'fourgon';
      case 5: return r < 0.35 ? 'police' : r < 0.7 ? 'quatre' : 'fourgon';
      default: return r < 0.15 && chars < 2 ? 'char' : r < 0.45 ? 'police' : r < 0.75 ? 'quatre' : 'fourgon';
    }
  }

  private gererPolice(dt: number): void {
    if (this.etat !== 'course') return;
    this.prochainFlic -= dt;
    if (this.prochainFlic > 0) return;
    const actifs = this.vehicules.filter((v) => v.role === 'police' && !v.detruit).length;
    if (actifs >= MAX_POLICE[this.etoiles - 1]) return;
    const p = this.pointLibre(60, 95);
    if (!p) { this.prochainFlic = 0.2; return; }
    const id = this.typePolice();
    // sur l'axe de la route, tourné vers le joueur
    const versJoueur = Math.atan2(this.joueur.x - p.x, this.joueur.z - p.z);
    const cap = Math.abs(wrapAngle(versJoueur - p.cap)) < Math.PI / 2 ? p.cap : p.cap + Math.PI;
    this.vehicules.push(creerVehicule(this.uid++, 'police', POLICE[id], p.x, p.z, cap));
    this.prochainFlic = Math.max(0.6, 2.2 - this.etoiles * 0.25) + this.hasard();
  }

  private gererCivils(dt: number): void {
    this.prochaineBanque -= dt;
    if (this.prochaineBanque <= 0 && this.etat === 'course') {
      const present = this.vehicules.some((v) => v.def.id === 'banque' && !v.detruit);
      this.prochaineBanque = present || this.apparitionCivil(60, 100, BANQUE) ? 25 + this.hasard() * 20 : 1;
    }
    this.prochainCivil -= dt;
    if (this.prochainCivil > 0) return;
    this.prochainCivil = 0.6;
    const n = this.vehicules.filter((v) => v.role === 'civil').length;
    if (n < MAX_CIVILS) this.apparitionCivil(60, 110);
  }

  private apparitionCivil(dmin: number, dmax: number, def: VehiculeDef = CIVILE): boolean {
    const p = this.pointLibre(dmin, dmax);
    if (!p) return false;
    const vertical = Math.abs(Math.sin(p.cap)) < 0.5;
    const sens = vertical ? (this.hasard() < 0.5 ? 1 : 3) : this.hasard() < 0.5 ? 0 : 2;
    // voie de droite
    const dirs: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    const [dx, dz] = dirs[sens];
    const x = p.x - dz * 3, z = p.z + dx * 3;
    if (!this.monde.libre(x, z, 2.5)) return false;
    const couleur = def !== CIVILE ? def.couleur : COULEURS_CIVILES[Math.floor(this.hasard() * COULEURS_CIVILES.length)];
    const v = creerVehicule(this.uid++, 'civil', def, x, z, 0, couleur);
    engagerCivil(v, sens);
    const [fx, fz] = [Math.sin(v.cap), Math.cos(v.cap)];
    v.vx = fx * 9;
    v.vz = fz * 9;
    this.vehicules.push(v);
    return true;
  }

  /** Point de route libre à une certaine distance du joueur, loin des autres véhicules. */
  private pointLibre(dmin: number, dmax: number): { x: number; z: number; cap: number } | null {
    const j = this.joueur;
    for (let essai = 0; essai < 6; essai++) {
      const a = this.hasard() * Math.PI * 2, d = dmin + this.hasard() * (dmax - dmin);
      const p = this.monde.pointRoute(j.x + Math.cos(a) * d, j.z + Math.sin(a) * d);
      if (!p) continue;
      const dj = Math.hypot(p.x - j.x, p.z - j.z);
      if (dj < dmin * 0.8) continue;
      if (!this.monde.libre(p.x, p.z, 3)) continue;
      if (this.vehicules.some((v) => (v.x - p.x) ** 2 + (v.z - p.z) ** 2 < 49)) continue;
      return p;
    }
    return null;
  }

  private gererHelico(dt: number): void {
    const j = this.joueur;
    if (this.etoiles >= 5 && !this.helico && this.etat === 'course') {
      this.helico = { x: j.x - 90, z: j.z - 60, vx: 0, vz: 0, cap: 0 };
    }
    const h = this.helico;
    if (!h) return;
    // recherche retombée sous cinq étoiles : il s'éloigne et disparaît
    const part = this.etoiles < 5;
    if (part && Math.hypot(h.x - j.x, h.z - j.z) > 110) { this.helico = null; return; }
    const tx = part ? h.x - 60 : j.x + j.vx * 0.6, tz = part ? h.z - 60 : j.z + j.vz * 0.6;
    const dx = tx - h.x, dz = tz - h.z;
    const d = Math.hypot(dx, dz);
    const vmax = 46;
    const vx = d > 0.1 ? (dx / d) * Math.min(vmax, d * 1.4) : 0, vz = d > 0.1 ? (dz / d) * Math.min(vmax, d * 1.4) : 0;
    h.vx += (vx - h.vx) * Math.min(1, dt * 1.5);
    h.vz += (vz - h.vz) * Math.min(1, dt * 1.5);
    h.x += h.vx * dt;
    h.z += h.vz * dt;
    if (Math.hypot(h.vx, h.vz) > 3) h.cap += wrapAngle(Math.atan2(h.vx, h.vz) - h.cap) * Math.min(1, dt * 2);
  }
}
