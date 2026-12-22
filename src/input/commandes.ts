import type { Entree } from '../core/types';

/**
 * Commandes : la voiture accélère toute seule, on ne fait que tourner (et freiner pour déraper ou reculer).
 * Clavier (flèches, QD/AD, espace), manette (stick, croix, gâchettes) et tactile (moitié gauche / moitié
 * droite de l'écran ; les deux à la fois = frein et marche arrière).
 */

export interface Actions {
  pause: boolean;
  recommencer: boolean;
  valider: boolean;
}

const TOUCHES = {
  gauche: ['ArrowLeft', 'KeyA', 'KeyQ'],
  droite: ['ArrowRight', 'KeyD'],
  frein: ['ArrowDown', 'KeyS', 'Space'],
  pause: ['Escape', 'KeyP'],
  recommencer: ['KeyR', 'Backspace'],
  valider: ['Enter', 'NumpadEnter'],
};

const ZONE_MORTE = 0.15;

export class Commandes {
  private bas = new Set<string>();
  private appuis = new Set<string>();
  private manettePrec: boolean[] = [];
  private doigts = new Map<number, 'g' | 'd'>();
  private direction = 0;
  private branches = new WeakSet<HTMLElement>();
  /** un écran tactile a servi : on affiche les zones */
  tactile = false;

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.bas.add(e.code);
      this.appuis.add(e.code);
      if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Backspace') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.bas.delete(e.code));
    window.addEventListener('blur', () => { this.bas.clear(); this.doigts.clear(); });
  }

  /** Branche le tactile sur la zone de jeu. */
  brancherTactile(el: HTMLElement): void {
    if (this.branches.has(el)) return;
    this.branches.add(el);
    const pose = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      this.tactile = true;
      this.doigts.set(e.pointerId, e.clientX < window.innerWidth / 2 ? 'g' : 'd');
    };
    const leve = (e: PointerEvent) => this.doigts.delete(e.pointerId);
    el.addEventListener('pointerdown', pose);
    el.addEventListener('pointermove', (e) => { if (this.doigts.has(e.pointerId)) pose(e); });
    el.addEventListener('pointerup', leve);
    el.addEventListener('pointercancel', leve);
  }

  private touche(liste: string[]): boolean {
    return liste.some((k) => this.bas.has(k));
  }

  private manette(): Gamepad | null {
    for (const g of navigator.getGamepads?.() ?? []) if (g && g.connected) return g;
    return null;
  }

  lire(dt: number): Entree {
    const doigts = [...this.doigts.values()];
    const tg = doigts.includes('g'), td = doigts.includes('d');
    let g = this.touche(TOUCHES.gauche), d = this.touche(TOUCHES.droite);
    let frein = this.touche(TOUCHES.frein) ? 1 : 0;
    if (tg && td) frein = 1;
    else { g ||= tg; d ||= td; }
    const cible = (g ? 1 : 0) - (d ? 1 : 0);
    // rampe rapide (0,1 s), retour immédiat
    if (cible === 0 || cible * this.direction < 0) this.direction = 0;
    else this.direction += Math.sign(cible) * Math.min(Math.abs(cible - this.direction), dt / 0.1);
    let direction = this.direction;
    const gp = this.manette();
    if (gp) {
      const x = gp.axes[0] ?? 0;
      const ax = Math.abs(x);
      const stick = ax < ZONE_MORTE ? 0 : -Math.sign(x) * Math.pow((ax - ZONE_MORTE) / (1 - ZONE_MORTE), 1.4);
      const croix = (gp.buttons[14]?.pressed ? 1 : 0) - (gp.buttons[15]?.pressed ? 1 : 0);
      if (direction === 0) direction = stick !== 0 ? stick : croix;
      const fr = Math.max(gp.buttons[6]?.value ?? 0, gp.buttons[2]?.pressed ? 1 : 0, gp.buttons[1]?.pressed ? 1 : 0);
      if (fr > 0.1) frein = Math.max(frein, fr);
    }
    return { gaz: frein ? 0 : 1, frein, direction };
  }

  actions(): Actions {
    const a: Actions = { pause: false, recommencer: false, valider: false };
    for (const k of this.appuis) {
      if (TOUCHES.pause.includes(k)) a.pause = true;
      if (TOUCHES.recommencer.includes(k)) a.recommencer = true;
      if (TOUCHES.valider.includes(k)) a.valider = true;
    }
    this.appuis.clear();
    const gp = this.manette();
    if (gp) {
      const b = gp.buttons.map((x) => x.pressed);
      const front = (i: number) => b[i] && !this.manettePrec[i];
      if (front(9)) a.pause = true;
      if (front(8)) a.recommencer = true;
      if (front(0)) a.valider = true;
      this.manettePrec = b;
    }
    return a;
  }

  vider(): void {
    this.appuis.clear();
    this.bas.clear();
    this.doigts.clear();
  }
}
