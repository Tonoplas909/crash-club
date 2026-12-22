import type { VoitureDef } from './types';

/** Améliorations achetées à l'atelier, voiture par voiture. */

export type AmeliorationId = 'moteur' | 'pneus' | 'blindage' | 'belier' | 'gadgets';
export type Niveaux = Partial<Record<AmeliorationId, number>>;

export const AMELIORATIONS: Record<AmeliorationId, { nom: string; effet: string }> = {
  moteur: { nom: 'Moteur', effet: '+3 % de vitesse et +6 % de reprise par niveau' },
  pneus: { nom: 'Pneus', effet: '+4 % de braquage et +8 % d\'adhérence par niveau' },
  blindage: { nom: 'Blindage', effet: '+12 % de carrosserie par niveau' },
  belier: { nom: 'Pare-buffle', effet: '+20 % de dégâts infligés en percutant par niveau' },
  gadgets: { nom: 'Électronique', effet: 'Les bonus durent 12 % de plus par niveau' },
};
export const ORDRE_AMELIORATIONS = Object.keys(AMELIORATIONS) as AmeliorationId[];

/** Prix de chaque niveau, en pièces. */
export const PRIX_NIVEAUX = [15, 35, 70, 120];
export const NIVEAU_MAX = PRIX_NIVEAUX.length;

export const niveau = (n: Niveaux | undefined, id: AmeliorationId): number => Math.max(0, Math.min(NIVEAU_MAX, Math.floor(n?.[id] ?? 0) || 0));

/** Prix du niveau suivant, ou null au maximum. */
export function prixSuivant(n: Niveaux | undefined, id: AmeliorationId): number | null {
  return PRIX_NIVEAUX[niveau(n, id)] ?? null;
}

/** La voiture avec ses améliorations (la définition d'origine n'est pas modifiée). */
export function ameliorer(def: VoitureDef, n: Niveaux | undefined): VoitureDef {
  const m = niveau(n, 'moteur'), p = niveau(n, 'pneus'), b = niveau(n, 'blindage');
  return {
    ...def,
    vitesseMax: def.vitesseMax * (1 + 0.03 * m),
    acceleration: def.acceleration * (1 + 0.06 * m),
    braquage: def.braquage * (1 + 0.04 * p),
    adherence: def.adherence * (1 + 0.08 * p),
    vie: Math.round(def.vie * (1 + 0.12 * b)),
  };
}

export interface Equipement {
  /** multiplicateur des dégâts infligés en percutant */
  belier: number;
  /** multiplicateur de la durée des bonus */
  gadgets: number;
}

export function equipement(n: Niveaux | undefined): Equipement {
  return { belier: 1 + 0.2 * niveau(n, 'belier'), gadgets: 1 + 0.12 * niveau(n, 'gadgets') };
}
