/**
 * Missions : trois à la fois, à réussir en une seule partie. Une mission réussie paie et laisse la place à la
 * suivante. La liste ne finit jamais : après un tour complet, les objectifs et les primes montent.
 */

export type StatMission = 'props' | 'temps' | 'pieces' | 'bonusPris' | 'detruits' | 'frolements' | 'derapage' | 'comboMax' | 'score' | 'banques';

export type Stats = Record<StatMission, number>;

const MODELES: { stat: StatMission; but: number; plus: number; prime: number; texte: (n: number) => string }[] = [
  { stat: 'props', but: 40, plus: 40, prime: 15, texte: (n) => `Renverser ${n} éléments du décor` },
  { stat: 'bonusPris', but: 3, plus: 2, prime: 15, texte: (n) => `Ramasser ${n} bonus` },
  { stat: 'temps', but: 60, plus: 30, prime: 20, texte: (n) => `Tenir ${n} secondes` },
  { stat: 'frolements', but: 4, plus: 3, prime: 20, texte: (n) => `Frôler ${n} véhicules` },
  { stat: 'pieces', but: 25, plus: 15, prime: 20, texte: (n) => `Ramasser ${n} pièces` },
  { stat: 'detruits', but: 4, plus: 4, prime: 25, texte: (n) => `Détruire ${n} véhicules de police` },
  { stat: 'derapage', but: 300, plus: 250, prime: 25, texte: (n) => `Marquer ${n} points de dérapage` },
  { stat: 'score', but: 2500, plus: 2500, prime: 30, texte: (n) => `Atteindre ${n.toLocaleString('fr-FR')} points` },
  { stat: 'banques', but: 1, plus: 1, prime: 30, texte: (n) => (n === 1 ? 'Détruire un fourgon de la banque' : `Détruire ${n} fourgons de la banque`) },
  { stat: 'comboMax', but: 6, plus: 3, prime: 30, texte: (n) => `Enchaîner un combo de ${n}` },
];

export interface Mission { n: number; stat: StatMission; but: number; prime: number; texte: string }

export function mission(n: number): Mission {
  const m = MODELES[n % MODELES.length];
  const tour = Math.floor(n / MODELES.length);
  const but = m.but + m.plus * tour;
  return { n, stat: m.stat, but, prime: m.prime + 10 * tour, texte: m.texte(but) };
}

export const reussie = (m: Mission, s: Stats): boolean => s[m.stat] >= m.but;

/** Encaisse les missions réussies et les remplace. `suivante` : numéro de la prochaine mission à donner. */
export function cloturer(actives: number[], suivante: number, s: Stats): { actives: number[]; suivante: number; faites: Mission[] } {
  const faites: Mission[] = [];
  const apres = actives.map((n) => {
    const m = mission(n);
    if (!reussie(m, s)) return n;
    faites.push(m);
    return suivante++;
  });
  return { actives: apres, suivante, faites };
}
