import { ORDRE_VOITURES } from './core/vehicules';
import type { VoitureId } from './core/types';

/** Sauvegarde locale (navigateur) : garage, pièces, records et réglages. */

export type Mode = 'libre' | 'jour';

export interface Sauvegarde {
  voiture: VoitureId;
  garage: VoitureId[];
  pieces: number;
  mode: Mode;
  /** meilleur score en ville au hasard */
  record: number;
  /** meilleur score sur la ville du jour */
  recordJour: { date: string; score: number };
  son: boolean;
  secousses: boolean;
  parties: number;
}

const CLE = 'crash-club:v1';

function defaut(): Sauvegarde {
  return { voiture: 'citadine', garage: ['citadine'], pieces: 0, mode: 'libre', record: 0, recordJour: { date: '', score: 0 }, son: true, secousses: true, parties: 0 };
}

export function charger(): Sauvegarde {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return defaut();
    const s = { ...defaut(), ...(JSON.parse(brut) as Partial<Sauvegarde>) };
    s.garage = s.garage.filter((v) => ORDRE_VOITURES.includes(v));
    if (!s.garage.includes('citadine')) s.garage.unshift('citadine');
    if (!s.garage.includes(s.voiture)) s.voiture = 'citadine';
    return s;
  } catch {
    return defaut();
  }
}

export function enregistrer(s: Sauvegarde): void {
  try {
    localStorage.setItem(CLE, JSON.stringify(s));
  } catch {
    // stockage plein ou interdit : on continue sans sauvegarder
  }
}

/** Date du jour (heure locale), qui sert de graine à la ville du jour. */
export function aujourdhui(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function recordDuMode(s: Sauvegarde): number {
  return s.mode === 'jour' ? (s.recordJour.date === aujourdhui() ? s.recordJour.score : 0) : s.record;
}
