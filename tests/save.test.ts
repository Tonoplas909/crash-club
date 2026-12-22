import { beforeEach, describe, expect, it, vi } from 'vitest';
import { charger, enregistrer } from '../src/save';

const memoire = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => memoire.get(k) ?? null, setItem: (k: string, v: string) => memoire.set(k, v) });
const CLE = 'crash-club:v1';

describe('sauvegarde', () => {
  beforeEach(() => memoire.clear());

  it('reprend une sauvegarde de la version 0.1 sans rien perdre', () => {
    memoire.set(CLE, JSON.stringify({ voiture: 'taxi', garage: ['citadine', 'taxi'], pieces: 87, mode: 'jour', record: 3200, recordJour: { date: '2026-01-01', score: 9 }, son: false, secousses: true, parties: 12 }));
    const s = charger();
    expect(s).toMatchObject({ voiture: 'taxi', garage: ['citadine', 'taxi'], pieces: 87, record: 3200, son: false, parties: 12 });
    expect(s).toMatchObject({ skins: [], trainees: [], ameliorations: {}, missions: [0, 1, 2], missionSuivante: 3, tirageGratuit: '' });
  });

  it('écarte les lots inconnus et les tenues non possédées', () => {
    memoire.set(CLE, JSON.stringify({ skins: ['ovni', 'ovni', 'licorne'], tenues: { citadine: 'ovni', taxi: 'hotdog' }, trainee: 'flammes', ameliorations: { citadine: { moteur: 99 } } }));
    const s = charger();
    expect(s.skins).toEqual(['ovni']);
    expect(s.tenues).toEqual({ citadine: 'ovni' });
    expect(s.trainee).toBe('');
    expect(s.ameliorations.citadine!.moteur).toBe(4);
  });

  it('relit ce qu\'elle a écrit', () => {
    const s = charger();
    s.pieces = 40;
    s.skins.push('hotdog');
    enregistrer(s);
    expect(charger()).toEqual(s);
  });
});
