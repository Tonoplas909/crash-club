import { describe, expect, it } from 'vitest';
import { Monde } from '../src/core/monde';
import { Partie } from '../src/core/partie';
import { avancer, creerVehicule, collisionsMonde, PAS } from '../src/core/physique';
import { VOITURES } from '../src/core/vehicules';
import type { Entree } from '../src/core/types';

describe('physique', () => {
  it('atteint sa vitesse de pointe en ligne droite', () => {
    const m = new Monde(1);
    const v = creerVehicule(1, 'joueur', VOITURES.citadine, 6, 24, 0);
    for (let i = 0; i < 60 * 3; i++) avancer(v, { gaz: 1, frein: 0, direction: 0 }, m, PAS);
    expect(v.vz).toBeGreaterThan(20);
    expect(Math.abs(v.vx)).toBeLessThan(0.01);
  });

  it('ne traverse pas les murs', () => {
    const m = new Monde(1);
    // on fonce plein est depuis l'axe d'une route : le bloc d'en face a des bâtiments
    for (let essai = 0; essai < 20; essai++) {
      const bat = m.bloc(essai, 1).batiments[0];
      if (!bat) continue;
      const z = (bat.z0 + bat.z1) / 2;
      const v = creerVehicule(1, 'joueur', VOITURES.super, bat.x0 - 30, z, Math.PI / 2);
      v.vx = 40;
      for (let i = 0; i < 120; i++) {
        avancer(v, { gaz: 1, frein: 0, direction: 0 }, m, PAS);
        collisionsMonde(v, m);
        expect(v.x).toBeLessThan(bat.x0);
      }
      return;
    }
    throw new Error('pas de bâtiment trouvé');
  });
});

/** Pilote simple : roule en zigzag pour que la police ait du travail. */
function zigzag(t: number): Entree {
  return { gaz: 1, frein: 0, direction: Math.sin(t * 0.7) > 0.3 ? 0.7 : Math.sin(t * 0.7) < -0.3 ? -0.7 : 0 };
}

describe('partie', () => {
  it('est déterministe', () => {
    const jouer = () => {
      const p = new Partie(new Monde(5), VOITURES.pickup, 5);
      for (let i = 0; i < 60 * 40; i++) p.pas(zigzag(i * PAS));
      return [p.joueur.x, p.joueur.z, p.joueur.vie, p.score, p.vehicules.length].join(';');
    };
    expect(jouer()).toBe(jouer());
  });

  it('envoie la police, qui finit par avoir le joueur', () => {
    const p = new Partie(new Monde(9), VOITURES.citadine, 9);
    let flics = 0;
    for (let i = 0; i < 60 * 240 && p.etat === 'course'; i++) {
      p.pas(zigzag(i * PAS));
      flics = Math.max(flics, p.vehicules.filter((v) => v.role === 'police').length);
      for (const v of p.vehicules) {
        expect(Number.isFinite(v.x) && Number.isFinite(v.z)).toBe(true);
      }
    }
    expect(flics).toBeGreaterThanOrEqual(2);
    expect(p.etat).toBe('fin');
  });

  it('un joueur immobile se fait arrêter', () => {
    const p = new Partie(new Monde(11), VOITURES.citadine, 11);
    for (let i = 0; i < 60 * 60 && p.etat === 'course'; i++) p.pas({ gaz: 0, frein: 0, direction: 0 });
    expect(p.raison).toBe('arrete');
  });
});

describe('circulation', () => {
  it('les civils roulent sur la chaussée et avancent', () => {
    const p = new Partie(new Monde(21), VOITURES.bus, 21);
    p.joueur.vie = 1e9;
    let surRoute = 0, total = 0, vitesses = 0;
    for (let i = 0; i < 60 * 40; i++) {
      // le joueur reste garé : les civils circulent autour
      p.pas({ gaz: 0, frein: 1, direction: 0 });
      p.arrestation = 0;
      if (i % 30) continue;
      for (const v of p.vehicules) {
        if (v.role !== 'civil' || v.panique) continue;
        total++;
        if (p.monde.estRoute(v.x, v.z)) surRoute++;
        vitesses += Math.hypot(v.vx, v.vz);
      }
    }
    expect(total).toBeGreaterThan(100);
    expect(surRoute / total).toBeGreaterThan(0.95);
    expect(vitesses / total).toBeGreaterThan(6);
  });
});
