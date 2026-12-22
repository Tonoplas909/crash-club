// Mesure des parties jouées par un pilote automatique simple : durée, pièces, bonus, combos.
//   npx vite-node tools/equilibre.ts citadine taxi   (toutes les voitures sans argument, plus long)
import { ameliorer, equipement, type Niveaux } from '../src/core/ameliorations';
import { Monde } from '../src/core/monde';
import { Partie } from '../src/core/partie';
import { PAS, vitesseLong } from '../src/core/physique';
import { ORDRE_VOITURES, VOITURES } from '../src/core/vehicules';

const MAX: Niveaux = { moteur: 4, pneus: 4, blindage: 4, belier: 4, gadgets: 4 };
const N = 6;
const choix = ORDRE_VOITURES.filter((v) => process.argv.length < 3 || process.argv.includes(v));
for (const id of choix) for (const n of [undefined, MAX]) {
  const s = { temps: 0, pieces: 0, bonus: 0, detruits: 0, frol: 0, derap: 0, combo: 0, banques: 0, score: 0 };
  for (let g = 1; g <= N; g++) {
    const m = new Monde(g * 77);
    const p = new Partie(m, ameliorer(VOITURES[id], n), g * 77, equipement(n));
    for (let i = 0; i < 60 * 300 && p.etat === 'course'; i++) {
      const j = p.joueur, L = 20, r = (a: number) => m.rayon(j.x, j.z, Math.sin(j.cap + a), Math.cos(j.cap + a), L);
      const devant = r(0);
      const direction = devant < L ? (r(0.6) >= r(-0.6) ? 1 : -1) : Math.sin(i * PAS * 0.5) * 0.3;
      p.pas({ gaz: 1, frein: devant < 6 && vitesseLong(j) > 12 ? 1 : 0, direction });
    }
    s.temps += p.temps; s.pieces += p.pieces; s.bonus += p.bonusPris; s.detruits += p.detruits; s.frol += p.frolements;
    s.derap += p.derapage; s.combo += p.comboMax; s.banques += p.banques; s.score += p.score;
  }
  console.log(`${id.padEnd(9)} ${n ? 'max ' : 'base'} ` + Object.entries(s).map(([k, v]) => `${k} ${(v / N).toFixed(k === 'banques' ? 1 : 0)}`).join('  '));
}
