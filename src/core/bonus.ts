/**
 * Bonus à ramasser en course. Ils se déclenchent tout de suite : on n'a que la direction à gérer.
 * `duree` en secondes (0 = effet immédiat) ; `poids` : fréquence relative d'apparition.
 */

export type BonusId = 'nitro' | 'bouclier' | 'impulsion' | 'aimant' | 'geant' | 'double' | 'mines' | 'papiers';

export interface BonusDef {
  id: BonusId;
  nom: string;
  effet: string;
  duree: number;
  poids: number;
  couleur: number;
}

export const BONUS: Record<BonusId, BonusDef> = {
  nitro: { id: 'nitro', nom: 'Nitro', effet: 'Bien plus rapide que la police', duree: 5, poids: 20, couleur: 0xff7a1a },
  bouclier: { id: 'bouclier', nom: 'Bouclier', effet: 'Aucun dégât, arrestation impossible', duree: 7, poids: 16, couleur: 0x3aa0ff },
  aimant: { id: 'aimant', nom: 'Aimant', effet: 'Attire les pièces autour de la voiture', duree: 14, poids: 16, couleur: 0xe8403a },
  double: { id: 'double', nom: 'Points doublés', effet: 'Tous les points comptent double', duree: 14, poids: 14, couleur: 0xffc62e },
  mines: { id: 'mines', nom: 'Mines', effet: 'Sème des mines derrière la voiture', duree: 4, poids: 12, couleur: 0x6b7280 },
  impulsion: { id: 'impulsion', nom: 'Impulsion', effet: 'Coupe les moteurs de police proches', duree: 0, poids: 10, couleur: 0x8f5bff },
  geant: { id: 'geant', nom: 'Géant', effet: 'La voiture grossit et écrase tout', duree: 8, poids: 7, couleur: 0x2fd27a },
  papiers: { id: 'papiers', nom: 'Faux papiers', effet: 'Une étoile de recherche en moins', duree: 0, poids: 5, couleur: 0x25c2c9 },
};

export const ORDRE_BONUS = Object.keys(BONUS) as BonusId[];

/** Tire un type de bonus, `r` dans [0, 1[. */
export function choisirBonus(r: number): BonusId {
  let reste = r * ORDRE_BONUS.reduce((s, b) => s + BONUS[b].poids, 0);
  for (const b of ORDRE_BONUS) {
    reste -= BONUS[b].poids;
    if (reste < 0) return b;
  }
  return 'nitro';
}
