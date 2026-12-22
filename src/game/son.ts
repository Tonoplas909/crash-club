/**
 * Sons synthétisés (Web Audio), comme dans Race Club : moteur (deux oscillateurs filtrés qui suivent un régime
 * simulé), crissement des pneus, sirènes de police selon la distance, chocs, explosions, pièces et hélicoptère.
 * Démarre au premier clic (règle des navigateurs).
 */
export class Son {
  private ctx: AudioContext | null = null;
  private maitre!: GainNode;
  private osc1!: OscillatorNode;
  private osc2!: OscillatorNode;
  private filtre!: BiquadFilterNode;
  private gainMoteur!: GainNode;
  private gainPneus!: GainNode;
  private sirene!: OscillatorNode;
  private gainSirene!: GainNode;
  private gainHelico!: GainNode;
  private bruit!: AudioBuffer;
  private dernierChoc = 0;
  private dernierProp = 0;
  actif = true;

  demarrer(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.maitre = ctx.createGain();
    this.maitre.gain.value = this.actif ? 0.5 : 0;
    this.maitre.connect(ctx.destination);
    this.bruit = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.bruit.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // moteur
    this.filtre = ctx.createBiquadFilter();
    this.filtre.type = 'lowpass';
    this.filtre.Q.value = 3;
    this.gainMoteur = ctx.createGain();
    this.gainMoteur.gain.value = 0;
    this.osc1 = ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc2 = ctx.createOscillator();
    this.osc2.type = 'square';
    const g2 = ctx.createGain();
    g2.gain.value = 0.35;
    this.osc1.connect(this.filtre);
    this.osc2.connect(g2).connect(this.filtre);
    this.filtre.connect(this.gainMoteur).connect(this.maitre);
    this.osc1.start();
    this.osc2.start();

    // pneus
    const pneus = this.boucleBruit();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1300;
    bp.Q.value = 6;
    this.gainPneus = ctx.createGain();
    this.gainPneus.gain.value = 0;
    pneus.connect(bp).connect(this.gainPneus).connect(this.maitre);

    // sirène : un triangle dont la hauteur oscille (wail)
    this.sirene = ctx.createOscillator();
    this.sirene.type = 'triangle';
    this.sirene.frequency.value = 900;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.45;
    const prof = ctx.createGain();
    prof.gain.value = 320;
    lfo.connect(prof).connect(this.sirene.frequency);
    this.gainSirene = ctx.createGain();
    this.gainSirene.gain.value = 0;
    const lpS = ctx.createBiquadFilter();
    lpS.type = 'lowpass';
    lpS.frequency.value = 2400;
    this.sirene.connect(lpS).connect(this.gainSirene).connect(this.maitre);
    this.sirene.start();
    lfo.start();

    // hélicoptère : bruit grave haché
    const h = this.boucleBruit();
    const lpH = ctx.createBiquadFilter();
    lpH.type = 'lowpass';
    lpH.frequency.value = 180;
    const hache = ctx.createGain();
    hache.gain.value = 0.5;
    const lfoH = ctx.createOscillator();
    lfoH.type = 'square';
    lfoH.frequency.value = 13;
    const profH = ctx.createGain();
    profH.gain.value = 0.5;
    lfoH.connect(profH).connect(hache.gain);
    lfoH.start();
    this.gainHelico = ctx.createGain();
    this.gainHelico.gain.value = 0;
    h.connect(lpH).connect(hache).connect(this.gainHelico).connect(this.maitre);
  }

  private boucleBruit(): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.bruit;
    src.loop = true;
    src.start(0, Math.random() * 2);
    return src;
  }

  basculer(actif: boolean): void {
    this.actif = actif;
    if (this.ctx) this.maitre.gain.setTargetAtTime(actif ? 0.5 : 0, this.ctx.currentTime, 0.05);
  }

  silence(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const g of [this.gainMoteur, this.gainPneus, this.gainSirene, this.gainHelico]) g.gain.setTargetAtTime(0, t, 0.08);
  }

  /**
   * Sons continus. `vitesse` et `vmax` en m/s ; `sirene` 0..1 (proximité de la police) ; `helico` 0..1.
   */
  maj(vitesse: number, vmax: number, gaz: number, glisse: number, sirene: number, helico: number, gros: boolean): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // boîte automatique à 5 rapports
    const x = Math.min(0.999, Math.max(0, vitesse / vmax));
    const rapport = Math.floor(x * 5);
    const dansRapport = x * 5 - rapport;
    const regime = 1100 + (0.25 + dansRapport * 0.75) * (gros ? 3200 : 5200) + (rapport === 0 ? 0 : 400);
    const f = (regime / 60) * (gros ? 3 : 2);
    this.osc1.frequency.setTargetAtTime(f, t, 0.03);
    this.osc2.frequency.setTargetAtTime(f / 2, t, 0.03);
    this.filtre.frequency.setTargetAtTime(400 + gaz * 1800 + x * 1400, t, 0.04);
    this.gainMoteur.gain.setTargetAtTime(0.06 + gaz * 0.08, t, 0.05);
    this.gainPneus.gain.setTargetAtTime(glisse * Math.min(1, vitesse / 12) * 0.22, t, 0.05);
    this.gainSirene.gain.setTargetAtTime(sirene * 0.07, t, 0.15);
    this.gainHelico.gain.setTargetAtTime(helico * 0.5, t, 0.3);
  }

  private salve(duree: number, freq: number, volume: number, type: BiquadFilterType = 'lowpass'): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.bruit;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duree);
    src.connect(f).connect(g).connect(this.maitre);
    src.start(0, Math.random());
    src.stop(ctx.currentTime + duree + 0.05);
  }

  private bip(freq: number, debut: number, duree: number, volume: number, type: OscillatorType = 'sine'): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    const t0 = ctx.currentTime + debut;
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.setValueAtTime(volume, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + duree);
    o.connect(g).connect(this.maitre);
    o.start(t0);
    o.stop(t0 + duree + 0.05);
  }

  /** Choc, `force` en m/s, `distance` à la caméra. */
  choc(force: number, distance: number): void {
    if (!this.ctx || force < 2) return;
    const t = this.ctx.currentTime;
    if (t - this.dernierChoc < 0.06) return;
    this.dernierChoc = t;
    const v = Math.min(1, force / 18) * Math.max(0, 1 - distance / 70);
    if (v < 0.03) return;
    this.salve(0.35, 650, v * 0.9);
    this.salve(0.12, 3000, v * 0.25, 'highpass');
  }

  /** Mobilier percuté. */
  prop(lourd: boolean): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (t - this.dernierProp < 0.04) return;
    this.dernierProp = t;
    this.salve(lourd ? 0.25 : 0.12, lourd ? 900 : 2200, lourd ? 0.5 : 0.3, lourd ? 'lowpass' : 'bandpass');
  }

  explosion(distance: number, taille: number): void {
    if (!this.ctx) return;
    const v = Math.max(0, 1 - distance / 120) * Math.min(1, 0.6 * taille + 0.4);
    if (v < 0.03) return;
    this.salve(1.4, 320, v);
    this.salve(0.5, 1200, v * 0.4);
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(110, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(30, ctx.currentTime + 0.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(v * 0.6, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
    o.connect(g).connect(this.maitre);
    o.start();
    o.stop(ctx.currentTime + 0.75);
  }

  piece(): void {
    if (!this.ctx) return;
    this.bip(1319, 0, 0.08, 0.12, 'square');
    this.bip(1976, 0.06, 0.18, 0.1, 'square');
  }

  cle(): void {
    if (!this.ctx) return;
    [523, 659, 784, 1047].forEach((f, i) => this.bip(f, i * 0.07, 0.16, 0.1, 'triangle'));
  }

  /** Bonus ramassé. */
  bonus(): void {
    if (!this.ctx) return;
    [392, 587, 784, 1175].forEach((f, i) => this.bip(f, i * 0.05, 0.18, 0.1, 'square'));
  }

  finBonus(): void {
    if (!this.ctx) return;
    this.bip(587, 0, 0.1, 0.06, 'triangle');
    this.bip(392, 0.09, 0.16, 0.06, 'triangle');
  }

  /** Frôlement ou dérapage : la note monte avec le combo. */
  figure(combo: number): void {
    if (!this.ctx) return;
    this.bip(520 * 2 ** (Math.min(12, combo) / 12), 0, 0.14, 0.08, 'triangle');
  }

  /** Cran de la roulette. */
  cran(): void {
    if (!this.ctx) return;
    this.bip(1500, 0, 0.03, 0.05, 'square');
  }

  /** Lot gagné, plus long pour les lots rares (0 à 3). */
  lot(rarete: number): void {
    if (!this.ctx) return;
    [523, 659, 784, 1047, 1319, 1568, 2093].slice(0, 4 + rarete).forEach((f, i) => this.bip(f, i * 0.09, 0.3, 0.1, 'triangle'));
  }

  etoile(): void {
    if (!this.ctx) return;
    this.bip(740, 0, 0.12, 0.12, 'sawtooth');
    this.bip(988, 0.13, 0.25, 0.12, 'sawtooth');
  }

  alerte(): void {
    if (!this.ctx) return;
    this.bip(440, 0, 0.1, 0.07, 'square');
  }
}
