import { describe, expect, it } from 'vitest';
import { Monde } from '../src/core/monde';
import { Partie } from '../src/core/partie';
import { creerVehicule, vitesse } from '../src/core/physique';
import { CIVILE, POLICE, VOITURES } from '../src/core/vehicules';

const GAZ = { gaz: 1, frein: 0, direction: 0 };
const seule = (): Partie => {
  const p = new Partie(new Monde(5), VOITURES.citadine, 5);
  p.vehicules = [p.joueur];
  return p;
};

describe('arrêt', () => {
  it('l\'épave du joueur s\'arrête vite et ne repart pas', () => {
    const p = seule(), j = p.joueur;
    j.vz = 26;
    j.vie = 0;
    const z0 = j.z;
    for (let i = 0; i < 90; i++) p.pas(GAZ);
    expect(p.etat).toBe('fin');
    expect(vitesse(j)).toBeLessThan(0.1);
    expect(Math.abs(j.z - z0)).toBeLessThan(15);
    const [x, z] = [j.x, j.z];
    p.vehicules = [j];
    for (let i = 0; i < 300; i++) { p.pas(GAZ); p.vehicules = [j]; }
    expect(Math.hypot(j.x - x, j.z - z)).toBeLessThan(0.2);
  });

  it('un civil paniqué et une police coupée ne reculent pas', () => {
    const p = seule(), j = p.joueur;
    const c = creerVehicule(901, 'civil', CIVILE, j.x, j.z + 40, 0), f = creerVehicule(902, 'police', POLICE.police, j.x, j.z + 60, 0);
    c.panique = true;
    f.coupe = 60;
    p.vehicules.push(c, f);
    for (let i = 0; i < 60; i++) p.pas({ gaz: 0, frein: 0, direction: 0 });
    expect(vitesse(c)).toBeLessThan(0.1);
    expect(vitesse(f)).toBeLessThan(0.1);
  });
});

describe('ligne de vue', () => {
  it('est coupée par un bâtiment, pas par-dessus son toit', () => {
    const m = new Monde(5);
    const b = [0, 1, 2, 3].flatMap((i) => m.bloc(i, 1).batiments).find((q) => q.h > 8)!;
    const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
    expect(m.masque(x, b.h + 60, z, x, 1, z)).toBe(true);
    expect(m.masque(x, b.h + 60, z, x, b.h + 5, z)).toBe(false);
  });
});
