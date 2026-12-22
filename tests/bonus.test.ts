import { describe, expect, it } from 'vitest';
import type { BonusId } from '../src/core/bonus';
import { ameliorer, equipement, NIVEAU_MAX, prixSuivant } from '../src/core/ameliorations';
import { cloturer, mission } from '../src/core/missions';
import { Monde } from '../src/core/monde';
import { Partie } from '../src/core/partie';
import { creerVehicule, vitesse } from '../src/core/physique';
import { chances, lotsRestants, ORDRE_SKINS, ORDRE_TRAINEES, rareteDe, skinsDe, tirer, type Possessions } from '../src/core/skins';
import { rng } from '../src/core/math';
import { BANQUE, ORDRE_VOITURES, POLICE, VOITURES } from '../src/core/vehicules';
import type { Vehicule, VehiculeDef } from '../src/core/types';

const DROIT = { gaz: 1, frein: 0, direction: 0 };

/** Partie avec un bonus posé sur la voiture et rien d'autre autour. */
function avec(bonus: BonusId | null): Partie {
  const p = new Partie(new Monde(5), VOITURES.citadine, 5);
  p.vehicules = [p.joueur];
  if (bonus) p.monde.bloc(0, 0).objets.push({ id: 'essai', type: 'bonus', bonus, x: p.joueur.x, z: p.joueur.z });
  return p;
}
function poser(p: Partie, def: VehiculeDef, role: Vehicule['role'], dx: number, dz: number): Vehicule {
  const v = creerVehicule(9000 + p.vehicules.length, role, def, p.joueur.x + dx, p.joueur.z + dz, 0);
  p.vehicules.push(v);
  return v;
}

describe('bonus', () => {
  it('la ville en contient, de tous les types', () => {
    const vus = new Set<string>();
    const m = new Monde(8);
    for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) for (const o of m.bloc(i, j).objets) {
      if (o.type !== 'bonus') continue;
      vus.add(o.bonus!);
      expect(m.estRoute(o.x, o.z)).toBe(true);
    }
    expect(vus.size).toBe(8);
  });

  it('la nitro va plus vite, puis s\'arrête', () => {
    const a = avec(null), b = avec('nitro');
    for (let i = 0; i < 90; i++) { a.pas(DROIT); b.pas(DROIT); }
    expect(vitesse(b.joueur)).toBeGreaterThan(vitesse(a.joueur) * 1.2);
    for (let i = 0; i < 60 * 5; i++) b.pas({ gaz: 0, frein: 1, direction: 0 });
    expect(b.actif('nitro')).toBe(false);
  });

  it('le bouclier empêche les dégâts', () => {
    const perte = (b: BonusId | null) => {
      const p = avec(b);
      p.pas(DROIT);
      const v = poser(p, POLICE.fourgon, 'police', 0, -8);
      v.vz = 30;
      for (let i = 0; i < 40; i++) p.pas({ gaz: 0, frein: 1, direction: 0 });
      return p.joueur.def.vie - p.joueur.vie;
    };
    expect(perte(null)).toBeGreaterThan(5);
    expect(perte('bouclier')).toBe(0);
  });

  it('le géant grossit puis reprend sa taille', () => {
    const p = avec('geant');
    p.pas(DROIT);
    expect(p.echelle).toBeGreaterThan(1.3);
    for (let i = 0; i < 60 * 9; i++) { p.joueur.vie = 100; p.arrestation = 0; p.pas({ gaz: 0, frein: 1, direction: 0 }); }
    expect(p.echelle).toBe(1);
    expect(p.joueur.masse).toBe(VOITURES.citadine.masse);
  });

  it('l\'impulsion coupe les moteurs de la police proche', () => {
    const p = avec('impulsion');
    const pres = poser(p, POLICE.police, 'police', 0, -25), loin = poser(p, POLICE.police, 'police', 0, -90);
    p.pas(DROIT);
    expect(pres.coupe).toBeGreaterThan(0);
    expect(loin.coupe).toBe(0);
  });

  it('les mines détruisent la police, pas le joueur', () => {
    const p = avec('mines');
    for (let i = 0; i < 60 * 2; i++) p.pas(DROIT);
    expect(p.mines.length).toBeGreaterThan(1);
    const vie = p.joueur.vie, m = p.mines[0];
    const v = poser(p, POLICE.police, 'police', m.x - p.joueur.x, m.z - p.joueur.z);
    p.pas(DROIT);
    p.pas(DROIT);
    expect(v.detruit).toBe(true);
    expect(p.detruits).toBe(1);
    expect(p.joueur.vie).toBe(vie);
  });

  it('les faux papiers retirent une étoile', () => {
    const p = avec('papiers');
    p.chaleur = 100;
    p.etoiles = 4;
    p.pas(DROIT);
    p.pas(DROIT);
    expect(p.etoiles).toBe(3);
  });

  it('l\'aimant ramasse les pièces à distance', () => {
    const p = avec('aimant');
    p.monde.bloc(0, 0).objets.push({ id: 'loin', type: 'piece', x: p.joueur.x + 12, z: p.joueur.z });
    p.pas(DROIT);
    p.pas(DROIT);
    expect(p.objetsPris.has('loin')).toBe(true);
  });

  it('le fourgon de la banque paie', () => {
    const p = avec(null);
    const v = poser(p, BANQUE, 'civil', 0, 20);
    v.vie = 0;
    p.pas(DROIT);
    expect(p.banques).toBe(1);
    expect(p.pieces).toBe(15);
  });

  it('un frôlement compte une fois et monte le combo', () => {
    const p = avec(null);
    p.joueur.vz = 28;
    const v = poser(p, POLICE.police, 'police', 2.8, 25);
    v.coupe = 99;
    for (let i = 0; i < 120; i++) p.pas(DROIT);
    expect(p.frolements).toBe(1);
    expect(p.comboMax).toBe(1);
  });
});

describe('roulette', () => {
  const debut = (): Possessions => ({ garage: ['citadine'], skins: [], trainees: [] });

  it('a trois carrosseries par voiture', () => {
    for (const v of ORDRE_VOITURES) expect(skinsDe(v).length).toBe(3);
    expect(ORDRE_SKINS.length).toBe(24);
  });

  it('ne donne que des lots utilisables, jamais deux fois', () => {
    const p = debut(), h = rng(3);
    let n = 0;
    for (;;) {
      const l = tirer(lotsRestants(p), h);
      if (!l) break;
      n++;
      if (l.type === 'skin') { expect(p.skins).not.toContain(l.id); p.skins.push(l.id); }
      else { expect(p.trainees).not.toContain(l.id); p.trainees.push(l.id); }
    }
    expect(n).toBe(3 + ORDRE_TRAINEES.length);
    p.garage.push('bus');
    expect(lotsRestants(p).length).toBe(3);
  });

  it('respecte les chances affichées', () => {
    const lots = lotsRestants({ garage: [...ORDRE_VOITURES], skins: [], trainees: [] });
    const c = chances(lots), h = rng(12), N = 40000;
    let leg = 0, com = 0;
    for (let i = 0; i < N; i++) {
      const r = rareteDe(tirer(lots, h)!);
      if (r === 'legendaire') leg++;
      if (r === 'commun') com++;
    }
    expect(leg / N).toBeCloseTo(c.legendaire, 2);
    expect(com / N).toBeCloseTo(c.commun, 1);
    expect(c.commun + c.rare + c.epique + c.legendaire).toBeCloseTo(1, 9);
  });
});

describe('améliorations et missions', () => {
  it('améliore sans toucher à la voiture d\'origine', () => {
    const avant = JSON.stringify(VOITURES.taxi);
    const v = ameliorer(VOITURES.taxi, { moteur: 4, pneus: 2, blindage: 99 });
    expect(v.vitesseMax).toBeCloseTo(32 * 1.12);
    expect(v.vie).toBe(Math.round(115 * 1.48));
    expect(JSON.stringify(VOITURES.taxi)).toBe(avant);
    expect(prixSuivant({ moteur: NIVEAU_MAX }, 'moteur')).toBeNull();
    expect(equipement({}).belier).toBe(1);
  });

  it('remplace les missions réussies', () => {
    const stats = { props: 45, temps: 10, pieces: 0, bonusPris: 0, detruits: 0, frolements: 0, derapage: 0, comboMax: 0, score: 0, banques: 0 };
    const r = cloturer([0, 1, 2], 3, stats);
    expect(r.faites.map((m) => m.n)).toEqual([0]);
    expect(r.actives).toEqual([3, 1, 2]);
    expect(mission(10).but).toBeGreaterThan(mission(0).but);
  });
});
