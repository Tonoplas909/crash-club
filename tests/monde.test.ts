import { describe, expect, it } from 'vitest';
import { BLOC, Monde, ROUTE } from '../src/core/monde';

describe('ville', () => {
  it('est la même pour la même graine', () => {
    const a = new Monde(42), b = new Monde(42);
    for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
      expect(JSON.stringify(a.bloc(i, j))).toBe(JSON.stringify(b.bloc(i, j)));
    }
  });

  it('a tous les quartiers et des routes coupées', () => {
    const m = new Monde(7);
    const vus = new Map<string, number>();
    let coupes = 0, total = 0;
    for (let i = -30; i <= 30; i++) for (let j = -30; j <= 30; j++) {
      const q = m.quartier(i, j);
      vus.set(q, (vus.get(q) ?? 0) + 1);
      total++;
      if (!m.segmentOuest(i, j)) coupes++;
    }
    for (const q of ['centre', 'ville', 'banlieue', 'parc', 'zone']) expect(vus.get(q) ?? 0, q).toBeGreaterThan(total * 0.05);
    expect(coupes).toBeGreaterThan(total * 0.04);
    expect(coupes).toBeLessThan(total * 0.25);
  });

  it('ne met ni bâtiment ni mobilier sur la chaussée', () => {
    const m = new Monde(3);
    for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) {
      const b = m.bloc(i, j);
      for (const bat of b.batiments) {
        expect(bat.x0).toBeGreaterThanOrEqual(i * BLOC + ROUTE);
        expect(bat.z0).toBeGreaterThanOrEqual(j * BLOC + ROUTE);
        expect(bat.x1).toBeLessThanOrEqual((i + 1) * BLOC);
        expect(bat.z1).toBeLessThanOrEqual((j + 1) * BLOC);
      }
      for (const o of b.objets) {
        expect(m.libre(o.x, o.z, 0.5)).toBe(true);
      }
    }
  });

  it('lance des rayons contre les bâtiments', () => {
    const m = new Monde(3);
    const b = m.bloc(4, 4).batiments[0] ?? m.bloc(5, 5).batiments[0];
    const cz = (b.z0 + b.z1) / 2;
    const d = m.rayon(b.x0 - 10, cz, 1, 0, 30);
    expect(d).toBeCloseTo(10, 5);
    expect(m.rayon(b.x0 - 10, cz, -1, 0, 5)).toBe(5);
  });
});
