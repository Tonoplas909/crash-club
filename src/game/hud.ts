import * as THREE from 'three';
import type { Partie } from '../core/partie';

/**
 * Interface en course : étoiles de recherche, score et chrono, pièces, état de la voiture, jauge d'arrestation,
 * messages et flèches au bord de l'écran vers la police hors champ.
 */

const ETOILE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.2 6.8.8-5 4.7 1.3 6.7L12 17.6l-6 3.3 1.3-6.7-5-4.7 6.8-.8z"/></svg>';

export function formatTemps(s: number): string {
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}

export class Hud {
  racine: HTMLDivElement;
  private etoiles: HTMLElement[];
  private score: HTMLElement;
  private temps: HTMLElement;
  private pieces: HTMLElement;
  private vie: HTMLElement;
  private vieBloc: HTMLElement;
  private arrest: HTMLElement;
  private arrestNiveau: HTMLElement;
  private message: HTMLElement;
  private fleches: HTMLElement;
  private flechesEl: HTMLElement[] = [];
  private tactile: HTMLElement;
  private file: { texte: string; classe: string; duree: number }[] = [];
  private messageFin = 0;
  private v = new THREE.Vector3();

  constructor(conteneur: HTMLElement, record: number) {
    const r = document.createElement('div');
    r.className = 'hud';
    r.innerHTML = `
      <div class="hud-etoiles">${Array.from({ length: 6 }, () => `<i>${ETOILE}</i>`).join('')}</div>
      <div class="hud-centre">
        <div class="hud-score">0</div>
        <div class="hud-sous"><span class="hud-temps">0:00</span> · record ${record.toLocaleString('fr-FR')}</div>
      </div>
      <div class="hud-pieces"><span class="piece"></span><b>0</b></div>
      <div class="hud-vie"><span class="hud-vie-nom">Carrosserie</span><div class="hud-vie-barre"><i></i></div></div>
      <div class="hud-arrest"><span>Arrestation</span><div><i></i></div></div>
      <div class="hud-message"></div>
      <div class="hud-fleches"></div>
      <div class="hud-tactile"><span>◀</span><span>▶</span></div>`;
    conteneur.appendChild(r);
    this.racine = r;
    this.etoiles = [...r.querySelectorAll<HTMLElement>('.hud-etoiles i')];
    this.score = r.querySelector('.hud-score')!;
    this.temps = r.querySelector('.hud-temps')!;
    this.pieces = r.querySelector('.hud-pieces b')!;
    this.vie = r.querySelector('.hud-vie-barre i')!;
    this.vieBloc = r.querySelector('.hud-vie')!;
    this.arrest = r.querySelector('.hud-arrest')!;
    this.arrestNiveau = r.querySelector('.hud-arrest i')!;
    this.message = r.querySelector('.hud-message')!;
    this.fleches = r.querySelector('.hud-fleches')!;
    this.tactile = r.querySelector('.hud-tactile')!;
  }

  annoncer(texte: string, classe = '', duree = 1.6): void {
    // un seul message d'étoile à la fois, les autres attendent leur tour
    if (this.file.length > 3) this.file.shift();
    this.file.push({ texte, classe, duree });
  }

  maj(p: Partie, camera: THREE.Camera, dt: number, tactile: boolean): void {
    const j = p.joueur;
    this.etoiles.forEach((e, i) => e.classList.toggle('allumee', i < p.etoiles));
    this.score.textContent = p.score.toLocaleString('fr-FR');
    this.temps.textContent = formatTemps(p.temps);
    this.pieces.textContent = String(p.pieces);
    const vie = Math.max(0, j.vie / j.def.vie);
    this.vie.style.transform = `scaleX(${vie.toFixed(3)})`;
    this.vieBloc.classList.toggle('critique', vie < 0.3);
    this.arrest.classList.toggle('visible', p.arrestation > 0.02 && p.etat === 'course');
    this.arrestNiveau.style.transform = `scaleX(${p.arrestation.toFixed(3)})`;
    this.tactile.classList.toggle('visible', tactile && p.etat === 'course');

    // messages
    this.messageFin -= dt;
    if (this.messageFin <= 0) {
      const m = this.file.shift();
      if (m) {
        this.message.textContent = m.texte;
        this.message.className = `hud-message visible ${m.classe}`;
        this.messageFin = m.duree;
      } else this.message.classList.remove('visible');
    }

    // flèches vers la police hors champ
    const w = window.innerWidth, h = window.innerHeight;
    const flics = p.etat === 'course' ? p.vehicules.filter((v) => v.role === 'police' && !v.detruit) : [];
    let n = 0;
    for (const f of flics) {
      this.v.set(f.x, 0.5, f.z).project(camera);
      const sx = (this.v.x * 0.5 + 0.5) * w, sy = (-this.v.y * 0.5 + 0.5) * h;
      const marge = 30;
      if (sx > marge && sx < w - marge && sy > marge && sy < h - marge && this.v.z < 1) continue;
      const cx = w / 2, cy = h / 2;
      let dx = sx - cx, dy = sy - cy;
      if (this.v.z > 1) { dx = -dx; dy = -dy; }
      const k = Math.min((w / 2 - marge) / Math.max(1e-3, Math.abs(dx)), (h / 2 - marge) / Math.max(1e-3, Math.abs(dy)));
      let el = this.flechesEl[n];
      if (!el) {
        el = document.createElement('i');
        this.fleches.appendChild(el);
        this.flechesEl.push(el);
      }
      const d = Math.hypot(f.x - j.x, f.z - j.z);
      el.style.display = '';
      el.style.opacity = String(Math.max(0.35, 1 - d / 150));
      el.style.transform = `translate(${cx + dx * k}px, ${cy + dy * k}px) rotate(${Math.atan2(dy, dx)}rad)`;
      n++;
    }
    for (let i = n; i < this.flechesEl.length; i++) this.flechesEl[i].style.display = 'none';
  }

  retirer(): void {
    this.racine.remove();
  }
}
