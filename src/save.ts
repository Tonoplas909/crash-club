import { ORDRE_AMELIORATIONS, niveau, type Niveaux } from './core/ameliorations';
import { ORDRE_SKINS, ORDRE_TRAINEES, SKINS, type SkinId, type TraineeId } from './core/skins';
import { ORDRE_VOITURES } from './core/vehicules';
import type { VoitureId } from './core/types';

/** Sauvegarde locale (navigateur) : garage, améliorations, lots de la roulette, missions, pièces, records et réglages. */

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
  ameliorations: Partial<Record<VoitureId, Niveaux>>;
  /** carrosseries gagnées, et celle portée par chaque voiture */
  skins: SkinId[];
  tenues: Partial<Record<VoitureId, SkinId>>;
  trainees: TraineeId[];
  trainee: TraineeId | '';
  /** date du dernier tirage gratuit */
  tirageGratuit: string;
  missions: number[];
  missionSuivante: number;
  missionsFaites: number;
}

const CLE = 'crash-club:v1';

function defaut(): Sauvegarde {
  return { voiture: 'citadine', garage: ['citadine'], pieces: 0, mode: 'libre', record: 0, recordJour: { date: '', score: 0 }, son: true, secousses: true, parties: 0,
    ameliorations: {}, skins: [], tenues: {}, trainees: [], trainee: '', tirageGratuit: '', missions: [0, 1, 2], missionSuivante: 3, missionsFaites: 0 };
}

export function charger(): Sauvegarde {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return defaut();
    const s = { ...defaut(), ...(JSON.parse(brut) as Partial<Sauvegarde>) };
    s.garage = s.garage.filter((v) => ORDRE_VOITURES.includes(v));
    if (!s.garage.includes('citadine')) s.garage.unshift('citadine');
    if (!s.garage.includes(s.voiture)) s.voiture = 'citadine';
    s.skins = [...new Set(s.skins)].filter((k) => ORDRE_SKINS.includes(k));
    s.trainees = [...new Set(s.trainees)].filter((k) => ORDRE_TRAINEES.includes(k));
    if (s.trainee && !s.trainees.includes(s.trainee)) s.trainee = '';
    for (const v of ORDRE_VOITURES) {
      const k = s.tenues[v];
      if (k && (!s.skins.includes(k) || SKINS[k].voiture !== v)) delete s.tenues[v];
      const n = s.ameliorations[v];
      if (n) for (const a of ORDRE_AMELIORATIONS) n[a] = niveau(n, a);
    }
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
