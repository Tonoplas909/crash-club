import type { VoitureId } from './types';

/**
 * Objets de la roulette : carrosseries (une autre voiture à l'écran, mais mêmes performances et même gabarit
 * que la voiture d'origine) et traînées, qui vont avec toutes les voitures. Rien ici ne change la partie.
 */

export type Rarete = 'commun' | 'rare' | 'epique' | 'legendaire';

export const RARETES: Record<Rarete, { nom: string; poids: number; couleur: string }> = {
  commun: { nom: 'Commun', poids: 55, couleur: '#8fa3bf' },
  rare: { nom: 'Rare', poids: 30, couleur: '#3aa0ff' },
  epique: { nom: 'Épique', poids: 12, couleur: '#b45cff' },
  legendaire: { nom: 'Légendaire', poids: 3, couleur: '#ffc62e' },
};
export const ORDRE_RARETES = Object.keys(RARETES) as Rarete[];

export type SkinId =
  | 'coccinelle' | 'fromage' | 'ovni'
  | 'ambulance' | 'hotdog' | 'requin'
  | 'tondeuse' | 'baignoire' | 'fusee'
  | 'tracteur' | 'pompier' | 'monster'
  | 'zebre' | 'hotrod' | 'cercueil'
  | 'pizza' | 'poubelles' | 'gateau'
  | 'londres' | 'train' | 'chenille'
  | 'formule' | 'futur' | 'lingot';

export type TraineeId = 'rose' | 'bleue' | 'bulles' | 'confettis' | 'feuilles' | 'flammes' | 'etincelles' | 'arcenciel';

export interface SkinDef { id: SkinId; nom: string; voiture: VoitureId; rarete: Rarete; couleur: number }

const s = (id: SkinId, nom: string, voiture: VoitureId, rarete: Rarete, couleur: number): SkinDef => ({ id, nom, voiture, rarete, couleur });

/** `couleur` sert aux éclats de carrosserie quand la voiture explose. */
export const SKINS: Record<SkinId, SkinDef> = {
  coccinelle: s('coccinelle', 'Coccinelle', 'citadine', 'commun', 0xe0322b),
  fromage: s('fromage', 'Part de fromage', 'citadine', 'rare', 0xffcf3d),
  ovni: s('ovni', 'Soucoupe volante', 'citadine', 'legendaire', 0xaeb8c6),
  ambulance: s('ambulance', 'Ambulance', 'taxi', 'commun', 0xf4f5f7),
  hotdog: s('hotdog', 'Hot-dog', 'taxi', 'rare', 0xd9944a),
  requin: s('requin', 'Requin', 'taxi', 'epique', 0x5f7f99),
  tondeuse: s('tondeuse', 'Tondeuse', 'kart', 'commun', 0xd9392b),
  baignoire: s('baignoire', 'Baignoire', 'kart', 'rare', 0xf2f6fa),
  fusee: s('fusee', 'Fusée', 'kart', 'epique', 0xf2f3f5),
  tracteur: s('tracteur', 'Tracteur', 'pickup', 'commun', 0x3f8f3a),
  pompier: s('pompier', 'Camion de pompiers', 'pickup', 'rare', 0xd8261c),
  monster: s('monster', 'Monster truck', 'pickup', 'epique', 0x7a3cff),
  zebre: s('zebre', 'Zèbre', 'muscle', 'commun', 0xf2f2f2),
  hotrod: s('hotrod', 'Hot rod', 'muscle', 'rare', 0x1f2126),
  cercueil: s('cercueil', 'Cercueil à moteur', 'muscle', 'epique', 0x5a3420),
  pizza: s('pizza', 'Camion à pizzas', 'glacier', 'commun', 0xc8372d),
  poubelles: s('poubelles', 'Camion-poubelle', 'glacier', 'rare', 0x4c9a4a),
  gateau: s('gateau', 'Gâteau d\'anniversaire', 'glacier', 'epique', 0xffb3d1),
  londres: s('londres', 'Bus à étage', 'bus', 'commun', 0xc8201c),
  train: s('train', 'Locomotive', 'bus', 'epique', 0x22433a),
  chenille: s('chenille', 'Chenille', 'bus', 'legendaire', 0x7bc943),
  formule: s('formule', 'Monoplace', 'super', 'rare', 0x1552d8),
  futur: s('futur', 'Prototype', 'super', 'epique', 0xb9c0c9),
  lingot: s('lingot', 'Lingot d\'or', 'super', 'legendaire', 0xffc62e),
};
export const ORDRE_SKINS = Object.keys(SKINS) as SkinId[];
export const skinsDe = (v: VoitureId): SkinDef[] => ORDRE_SKINS.map((i) => SKINS[i]).filter((k) => k.voiture === v);

export interface TraineeDef { id: TraineeId; nom: string; rarete: Rarete; couleurs: number[] }

export const TRAINEES: Record<TraineeId, TraineeDef> = {
  rose: { id: 'rose', nom: 'Fumée rose', rarete: 'commun', couleurs: [0xff7fb0, 0xff4f8b] },
  bleue: { id: 'bleue', nom: 'Fumée bleue', rarete: 'commun', couleurs: [0x7fc4ff, 0x3aa0ff] },
  bulles: { id: 'bulles', nom: 'Bulles', rarete: 'rare', couleurs: [0xd6f4ff, 0xa8e2ff, 0xffffff] },
  confettis: { id: 'confettis', nom: 'Confettis', rarete: 'rare', couleurs: [0xff4f8b, 0xffc62e, 0x2fd27a, 0x3aa0ff, 0xb45cff] },
  feuilles: { id: 'feuilles', nom: 'Feuilles mortes', rarete: 'rare', couleurs: [0xd9772b, 0xb8471f, 0xe0a83a] },
  flammes: { id: 'flammes', nom: 'Flammes', rarete: 'epique', couleurs: [0xff5a1a, 0xff9a1a, 0xffd23a] },
  etincelles: { id: 'etincelles', nom: 'Étincelles', rarete: 'epique', couleurs: [0xfff2b8, 0xffd23a] },
  arcenciel: { id: 'arcenciel', nom: 'Arc-en-ciel', rarete: 'legendaire', couleurs: [0xff3b3b, 0xff9a1a, 0xffe23a, 0x2fd27a, 0x3aa0ff, 0x8f5bff] },
};
export const ORDRE_TRAINEES = Object.keys(TRAINEES) as TraineeId[];

// ---------------------------------------------------------------- roulette

export type Lot = { type: 'skin'; id: SkinId } | { type: 'trainee'; id: TraineeId };

export const PRIX_TIRAGE = 40;

export const rareteDe = (l: Lot): Rarete => (l.type === 'skin' ? SKINS[l.id].rarete : TRAINEES[l.id].rarete);
export const nomDe = (l: Lot): string => (l.type === 'skin' ? SKINS[l.id].nom : TRAINEES[l.id].nom);

export interface Possessions { garage: VoitureId[]; skins: SkinId[]; trainees: TraineeId[] }

/** Lots encore à gagner : jamais de doublon, et seulement des carrosseries pour les voitures du garage. */
export function lotsRestants(p: Possessions): Lot[] {
  return [
    ...ORDRE_SKINS.filter((i) => p.garage.includes(SKINS[i].voiture) && !p.skins.includes(i)).map((id): Lot => ({ type: 'skin', id })),
    ...ORDRE_TRAINEES.filter((i) => !p.trainees.includes(i)).map((id): Lot => ({ type: 'trainee', id })),
  ];
}

/** Chance réelle de chaque rareté parmi les lots restants (la somme vaut 1). */
export function chances(lots: Lot[]): Record<Rarete, number> {
  const r: Record<Rarete, number> = { commun: 0, rare: 0, epique: 0, legendaire: 0 };
  const presentes = ORDRE_RARETES.filter((k) => lots.some((l) => rareteDe(l) === k));
  const total = presentes.reduce((t, k) => t + RARETES[k].poids, 0);
  for (const k of presentes) r[k] = RARETES[k].poids / total;
  return r;
}

/** Tire un lot : d'abord la rareté, puis un lot au hasard dans cette rareté. */
export function tirer(lots: Lot[], hasard: () => number): Lot | null {
  if (!lots.length) return null;
  const c = chances(lots);
  let x = hasard();
  let choix = ORDRE_RARETES.filter((k) => c[k] > 0).at(-1)!;
  for (const k of ORDRE_RARETES) {
    if (c[k] === 0) continue;
    x -= c[k];
    if (x < 0) { choix = k; break; }
  }
  const groupe = lots.filter((l) => rareteDe(l) === choix);
  return groupe[Math.floor(hasard() * groupe.length)];
}
