import * as THREE from 'three';
import { equipement } from '../core/ameliorations';
import { BONUS } from '../core/bonus';
import { clamp, hash2 } from '../core/math';
import { cloturer, mission, reussie, type Mission } from '../core/missions';
import { Monde, PROPS } from '../core/monde';
import { Partie, type Evenement } from '../core/partie';
import { PAS, avant, gauche, vitesse, vitesseLong } from '../core/physique';
import { lotsRestants, PRIX_TIRAGE, SKINS } from '../core/skins';
import type { Vehicule, VoitureDef } from '../core/types';
import type { Onglet } from '../ui/menu';
import type { Commandes } from '../input/commandes';
import { enregistrer, recordDuMode, aujourdhui, type Sauvegarde } from '../save';
import { Effets } from './effets';
import { Hud, formatTemps } from './hud';
import { creerHelico, creerModele, type Modele3D } from './modeles';
import type { Son } from './son';
import { Ville3D } from './ville3d';

/**
 * Une partie à l'écran : la scène three.js, la caméra vue de dessus qui suit la voiture, les effets, le son,
 * l'interface, la pause et l'écran de fin. La simulation (src/core) avance à pas fixe de 1/60 s.
 */

const MESSAGES_DETRUIT: Record<string, string> = {
  'Voiture de police': 'Voiture de police détruite',
  '4×4 de police': '4×4 de police détruit',
  'Fourgon blindé': 'Fourgon blindé détruit',
  Char: 'Char détruit !',
};

/** Heure de la ville, tirée de sa graine. */
const AMBIANCES = {
  jour: { ciel: 0xbcd6e6, hemi: 1.25, hemiC: 0xe3f0ff, soleil: 2.4, soleilC: 0xfff0d8, phares: 0 },
  soir: { ciel: 0xe8b79a, hemi: 1.15, hemiC: 0xd8d4f0, soleil: 2.1, soleilC: 0xffb98a, phares: 60 },
  nuit: { ciel: 0x18213a, hemi: 0.85, hemiC: 0x8fa8ff, soleil: 0.7, soleilC: 0x9db4ff, phares: 320 },
};
const MESSAGES_ETOILES: Record<number, string> = {
  2: 'Renforts en route',
  3: 'Les 4×4 entrent en jeu',
  4: 'Fourgons blindés',
  5: 'Hélicoptère en approche',
  6: 'Ils envoient les chars !',
};

interface Rendu {
  modele: Modele3D;
  brule: boolean;
  traces: [number, number][] | null;
  fumee: number;
}

export class Session {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 1, 600);
  private soleil: THREE.DirectionalLight;
  private monde: Monde;
  partie: Partie;
  private ville: Ville3D;
  private effets = new Effets();
  private hud: Hud;
  private rendus = new Map<number, Rendu>();
  private helico: ReturnType<typeof creerHelico> | null = null;
  private actif = true;
  private enPause = false;
  private finAffichee = false;
  private acc = 0;
  private t = 0;
  private dernier = performance.now();
  private visee = new THREE.Vector3();
  private secousse = 0;
  private hauteur = 60;
  private pause: HTMLDivElement;
  private fin: HTMLDivElement;
  private record: number;
  private encaisse = false;
  private faites: Mission[] = [];
  private annoncees = new Set<number>();
  private mines = new Map<number, THREE.Mesh>();
  private geoMine = new THREE.IcosahedronGeometry(0.55, 0);
  private matMine = new THREE.MeshStandardMaterial({ color: 0x22252c, roughness: 0.4, metalness: 0.4, flatShading: true, emissive: 0xff2a1a, emissiveIntensity: 0 });
  private bulle: THREE.Mesh<THREE.IcosahedronGeometry, THREE.MeshBasicMaterial>;
  private phare = new THREE.SpotLight(0xfff0cc, 0, 60, 0.55, 0.6, 1);
  private echelle = 1;
  private jetTrainee = 0;
  private derniereImage = 0;
  /** pilote automatique (essais, F2 en développement) */
  auto = false;

  constructor(
    private conteneur: HTMLElement,
    private renderer: THREE.WebGLRenderer,
    private save: Sauvegarde,
    voiture: VoitureDef,
    graine: number,
    private commandes: Commandes,
    private son: Son,
    private versMenu: (onglet?: Onglet) => void,
    private rejouer: () => void,
  ) {
    this.monde = new Monde(graine);
    this.partie = new Partie(this.monde, voiture, graine, equipement(save.ameliorations[save.voiture]));
    const skin = save.tenues[save.voiture];
    if (skin) this.partie.joueur.couleur = SKINS[skin].couleur;
    this.record = recordDuMode(save);

    const s = this.scene;
    const h = hash2(graine, 7, 3);
    const a = AMBIANCES[h < 0.5 ? 'jour' : h < 0.77 ? 'soir' : 'nuit'];
    s.background = new THREE.Color(a.ciel);
    s.fog = new THREE.Fog(a.ciel, 170, 330);
    s.add(new THREE.HemisphereLight(a.hemiC, 0x6b6a5c, a.hemi));
    this.phare.intensity = a.phares;
    if (a.phares) s.add(this.phare, this.phare.target);
    this.bulle = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: BONUS.bouclier.couleur, transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false }));
    this.bulle.visible = false;
    s.add(this.bulle);
    this.soleil = new THREE.DirectionalLight(a.soleilC, a.soleil);
    this.soleil.castShadow = true;
    this.soleil.shadow.mapSize.set(2048, 2048);
    const sc = this.soleil.shadow.camera;
    sc.left = -80; sc.right = 80; sc.top = 80; sc.bottom = -80; sc.near = 1; sc.far = 260;
    this.soleil.shadow.bias = -0.0004;
    this.soleil.shadow.normalBias = 0.5;
    s.add(this.soleil, this.soleil.target);

    this.ville = new Ville3D(this.monde, this.partie.propsTombes, this.partie.objetsPris);
    s.add(this.ville.groupe, this.effets.groupe);
    this.ville.maj(this.partie.joueur.x, this.partie.joueur.z, 0, true);
    this.visee.set(this.partie.joueur.x, 0, this.partie.joueur.z);

    this.hud = new Hud(conteneur, this.record);
    this.pause = this.creerPause();
    this.fin = document.createElement('div');
    this.fin.className = 'fin';
    conteneur.appendChild(this.fin);
    this.commandes.brancherTactile(renderer.domElement);

    window.addEventListener('resize', this.redimensionner);
    window.addEventListener('keydown', this.clavierDev);
    document.addEventListener('visibilitychange', this.cache);
    this.redimensionner();
    this.hud.annoncer('Sème la police !', 'etoile', 1.8);
    if (import.meta.env.DEV) (window as unknown as { __crash: unknown }).__crash = { session: this, THREE };
    requestAnimationFrame(this.image);
  }

  // ---------------------------------------------------------------- boucle

  private image = (t: number): void => {
    if (!this.actif) return;
    requestAnimationFrame(this.image);
    const dt = Math.min(0.1, (t - this.dernier) / 1000);
    this.dernier = t;
    this.actions();
    if (!this.actif) return;
    if (!this.enPause) this.avancerTemps(dt);
    this.renderer.render(this.scene, this.camera);
  };

  /** Fait avancer la simulation de `secondes` d'un coup (essais : `__crash.session.avancer(20)`). */
  avancer(secondes: number): void {
    for (let s = 0; s < secondes; s += 0.05) this.avancerTemps(0.05);
    this.renderer.render(this.scene, this.camera);
  }

  private avancerTemps(dt: number): void {
    const p = this.partie;
    const entree = this.auto ? this.piloteAuto() : this.commandes.lire(dt);
    this.acc += dt;
    let n = 0;
    while (this.acc >= PAS && n < 8) {
      p.pas(entree);
      this.acc -= PAS;
      n++;
    }
    if (n === 8) this.acc = 0;
    this.t += dt;
    for (const e of p.vider()) this.evenement(e);
    this.synchroniser(dt);
    this.effets.maj(dt);
    this.suivre(dt);
    this.ville.maj(this.visee.x, this.visee.z, this.t);
    this.sons();
    this.suivreMissions();
    this.hud.maj(p, this.camera, dt, this.commandes.tactile);
    if (p.etat === 'fin' && p.finDepuis > 1.8 && !this.finAffichee) this.afficherFin();
  }

  /** Pilote de démonstration : roule en évitant les murs (essais dans le navigateur). */
  private piloteAuto() {
    const j = this.partie.joueur;
    const [fx, fz] = avant(j);
    const L = 18;
    const devant = this.monde.rayon(j.x, j.z, fx, fz, L);
    const g = this.monde.rayon(j.x, j.z, Math.sin(j.cap + 0.6), Math.cos(j.cap + 0.6), L);
    const d = this.monde.rayon(j.x, j.z, Math.sin(j.cap - 0.6), Math.cos(j.cap - 0.6), L);
    let direction = Math.sin(this.t * 0.5) * 0.3;
    if (devant < L) direction = g >= d ? 1 : -1;
    return { gaz: 1, frein: devant < 5 && vitesseLong(j) > 12 ? 1 : 0, direction };
  }

  private actions(): void {
    const a = this.commandes.actions();
    if (this.finAffichee) {
      if (a.valider || a.recommencer) this.quitter(this.rejouer);
      else if (a.pause) this.quitter(this.versMenu);
      return;
    }
    if (a.recommencer) { this.quitter(this.rejouer); return; }
    if (a.pause && this.partie.etat === 'course') this.basculerPause(!this.enPause);
  }

  /** Onglet caché : pause automatique. */
  private cache = (): void => {
    if (document.hidden && !this.enPause && this.partie.etat === 'course' && !this.auto) this.basculerPause(true);
  };

  private clavierDev = (e: KeyboardEvent): void => {
    if (import.meta.env.DEV && e.code === 'F2') {
      e.preventDefault();
      this.auto = !this.auto;
    }
  };

  // ---------------------------------------------------------------- événements

  private evenement(e: Evenement): void {
    const j = this.partie.joueur;
    const dist = (x: number, z: number) => Math.hypot(x - j.x, z - j.z);
    switch (e.type) {
      case 'choc':
        this.effets.etincelles(e.x, e.z, e.force > 9 ? 14 : 5);
        this.son.choc(e.force, dist(e.x, e.z));
        if (e.joueur) this.secousse = Math.min(1.5, this.secousse + e.force * 0.035);
        break;
      case 'explosion': {
        const d = dist(e.x, e.z);
        const v = this.partie.vehicules.find((q) => q.detruit && Math.hypot(q.x - e.x, q.z - e.z) < 0.5);
        this.effets.exploser(e.x, e.z, e.taille, v?.couleur ?? 0x777777);
        this.son.explosion(d, e.taille);
        this.secousse = Math.min(2, this.secousse + (1.4 * e.taille) / (1 + d / 25));
        break;
      }
      case 'prop': {
        const pr = e.prop;
        this.ville.renverser(pr.id);
        const lourd = PROPS[pr.type].masse > 200;
        this.effets.projeter(this.ville.geoProps[pr.type], this.ville.materiauProps, pr.x, pr.z, pr.cap, e.vx, e.vz, pr.type === 'voiture' ? pr.couleur : undefined, !lourd);
        if (pr.type === 'borne') this.effets.geyser(pr.x, pr.z);
        if (pr.type === 'lampadaire' || pr.type === 'borne' || pr.type === 'voiture') this.effets.etincelles(pr.x, pr.z, 6, e.vx, e.vz);
        if (dist(pr.x, pr.z) < 50) this.son.prop(lourd);
        break;
      }
      case 'objet':
        this.ville.ramasser(e.objet.id);
        if (e.objet.type === 'piece') {
          this.son.piece();
          if (dist(e.objet.x, e.objet.z) > 5) this.effets.dorer(e.objet.x, e.objet.z, j.x, j.z, 5);
        } else if (e.objet.type === 'cle') {
          this.son.cle();
          this.hud.annoncer('Réparée !', 'bonus', 1.2);
        }
        break;
      case 'bonus':
        this.son.bonus();
        this.hud.annoncer(BONUS[e.bonus].nom, 'bonus', 1.1);
        if (e.bonus === 'impulsion') {
          this.effets.onde(j.x, j.z, 45, BONUS.impulsion.couleur);
          this.secousse = Math.min(1.5, this.secousse + 0.6);
        }
        break;
      case 'finBonus':
        this.son.finBonus();
        break;
      case 'points':
        this.son.figure(this.partie.combo);
        this.hud.gagner(`${e.nom} +${Math.round(e.points)}`);
        break;
      case 'banque':
        this.son.lot(1);
        this.effets.dorer(e.x, e.z, j.x, j.z, 40);
        this.hud.annoncer(`Fourgon dévalisé  +${e.pieces} pièces`, 'or', 1.8);
        break;
      case 'etoile':
        if (e.baisse) break;
        this.son.etoile();
        this.hud.annoncer(MESSAGES_ETOILES[e.etoiles] ?? `${e.etoiles} étoiles`, 'etoile', 2);
        break;
      case 'detruit':
        this.hud.annoncer(`${MESSAGES_DETRUIT[e.nom] ?? 'Détruit'}  +${Math.round(e.points)}`, 'points', 1.4);
        break;
      case 'fin':
        this.son.silence();
        break;
    }
  }

  // ---------------------------------------------------------------- rendu des véhicules

  private synchroniser(dt: number): void {
    const vus = new Set<number>();
    for (const v of this.partie.vehicules) {
      vus.add(v.uid);
      let r = this.rendus.get(v.uid);
      if (!r) {
        r = { modele: creerModele(v === this.partie.joueur ? this.partie.voiture : v.def, v.couleur, v === this.partie.joueur ? this.save.tenues[this.save.voiture] : undefined), brule: false, traces: null, fumee: 0 };
        this.scene.add(r.modele.groupe);
        this.rendus.set(v.uid, r);
      }
      r.modele.maj(v, this.t, dt);
      if (v.detruit && !r.brule) {
        r.brule = true;
        r.modele.epave();
      }
      this.fumees(v, r, dt);
      this.traces(v, r);
    }
    for (const [uid, r] of this.rendus) {
      if (vus.has(uid)) continue;
      this.scene.remove(r.modele.groupe);
      r.modele.dispose();
      this.rendus.delete(uid);
    }
    this.effetsJoueur(dt);
    this.poserMines();
    // hélicoptère
    const h = this.partie.helico;
    if (!h && this.helico) {
      this.scene.remove(this.helico.groupe);
      this.helico = null;
    }
    if (h && !this.helico) {
      this.helico = creerHelico();
      this.helico.groupe.scale.setScalar(0.7);
      this.scene.add(this.helico.groupe);
    }
    if (h && this.helico) {
      const g = this.helico.groupe;
      g.position.set(h.x, 22 + Math.sin(this.t * 1.3) * 0.5, h.z);
      g.rotation.y = h.cap;
      g.rotation.x = clamp(Math.hypot(h.vx, h.vz) * 0.006, 0, 0.25);
      this.helico.rotor.rotation.y += dt * 28;
      this.helico.queue.rotation.x += dt * 40;
      const j = this.partie.joueur;
      this.helico.projecteur.target.position.set(j.x - h.x, -22, j.z - h.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), -h.cap).divideScalar(0.7);
    }
  }

  /** Bouclier, taille, nitro, phares et traînée de la voiture du joueur. */
  private effetsJoueur(dt: number): void {
    const p = this.partie, j = p.joueur;
    const r = this.rendus.get(j.uid)!;
    this.echelle += (p.echelle - this.echelle) * Math.min(1, dt * 8);
    r.modele.groupe.scale.setScalar(this.echelle);

    const b = p.effets.bouclier;
    this.bulle.visible = !!b && p.etat === 'course';
    if (b) {
      this.bulle.position.set(j.x, j.def.hauteur * 0.5, j.z);
      this.bulle.rotation.y = j.cap;
      const k = 1 + Math.sin(this.t * 6) * 0.03;
      this.bulle.scale.set(j.def.largeur * 0.95 * k, j.def.hauteur * 0.95 * k, j.def.longueur * 0.68 * k);
      // clignote quand il s'épuise
      this.bulle.material.opacity = b.reste < 1.5 && Math.floor(this.t * 8) % 2 ? 0.08 : 0.28;
    }
    const [fx, fz] = avant(j);
    this.phare.position.set(j.x + fx * j.def.longueur * 0.4, 2.2, j.z + fz * j.def.longueur * 0.4);
    this.phare.target.position.set(j.x + fx * 24, 0, j.z + fz * 24);

    if (j.detruit || p.etat !== 'course') return;
    const ax = j.x - fx * j.def.longueur * 0.52, az = j.z - fz * j.def.longueur * 0.52;
    if (p.actif('nitro')) for (let i = 0; i < 3; i++) this.effets.nitro(ax, az, j.cap);
    const id = this.save.trainee;
    if (!id || vitesse(j) < 6) return;
    this.jetTrainee += dt * (id === 'arcenciel' ? vitesse(j) * 1.6 : 34);
    this.jetTrainee = Math.min(this.jetTrainee, 6);
    for (; this.jetTrainee >= 1; this.jetTrainee--) this.effets.trainer(id, ax - j.vx * dt * Math.random(), az - j.vz * dt * Math.random(), j.cap, j.def.largeur, this.t);
  }

  private poserMines(): void {
    const vues = new Set<number>();
    for (const m of this.partie.mines) {
      vues.add(m.id);
      if (this.mines.has(m.id)) continue;
      const mesh = new THREE.Mesh(this.geoMine, this.matMine);
      mesh.position.set(m.x, 0.35, m.z);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.mines.set(m.id, mesh);
    }
    for (const [id, mesh] of this.mines) {
      if (vues.has(id)) continue;
      this.scene.remove(mesh);
      this.mines.delete(id);
    }
    this.matMine.emissiveIntensity = Math.floor(this.t * 5) % 2 ? 2 : 0;
  }

  /** Annonce une mission dès qu'elle est réussie (elle est payée à la fin de la partie). */
  private suivreMissions(): void {
    if (this.partie.etat !== 'course') return;
    const s = this.partie.stats;
    for (const n of this.save.missions) {
      if (this.annoncees.has(n)) continue;
      const m = mission(n);
      if (!reussie(m, s)) continue;
      this.annoncees.add(n);
      this.son.lot(0);
      this.hud.annoncer(`Mission réussie  +${m.prime} pièces`, 'or', 2);
    }
  }

  private fumees(v: Vehicule, r: Rendu, dt: number): void {
    const etat = v.vie / v.def.vie;
    let taux = 0;
    if (v.detruit) taux = v.depuisDetruit < 12 ? 16 : 6;
    else if (etat < 0.55) taux = (0.55 - etat) * 30;
    if (!taux) return;
    r.fumee += taux * dt;
    const [fx, fz] = avant(v);
    const o = v.detruit ? 0 : v.def.longueur * 0.3;
    while (r.fumee >= 1) {
      r.fumee -= 1;
      this.effets.fumer(v.x + fx * o, v.def.hauteur * 0.8, v.z + fz * o, v.detruit || etat < 0.25 ? 1 : 0.2);
      if ((v.detruit && v.depuisDetruit < 10) || (!v.detruit && etat < 0.25)) this.effets.bruler(v.x + fx * o, v.def.hauteur * 0.6, v.z + fz * o);
    }
  }

  private traces(v: Vehicule, r: Rendu): void {
    if (v.def.id === 'char') {
      if (vitesse(v) < 1) { r.traces = null; return; }
    } else if (v.detruit || vitesse(v) < 4 || (v.glisse < 0.2 && !(v.entree.frein > 0 && vitesseLong(v) > 6))) {
      r.traces = null;
      return;
    }
    const [fx, fz] = avant(v);
    const [gx, gz] = gauche(v);
    const ar = v.def.longueur * 0.3, ec = v.def.largeur * 0.4;
    const pts: [number, number][] = [
      [v.x - fx * ar + gx * ec, v.z - fz * ar + gz * ec],
      [v.x - fx * ar - gx * ec, v.z - fz * ar - gz * ec],
    ];
    if (r.traces) for (let i = 0; i < 2; i++) this.effets.trace(r.traces[i][0], r.traces[i][1], pts[i][0], pts[i][1]);
    r.traces = pts;
  }

  // ---------------------------------------------------------------- caméra et son

  private suivre(dt: number): void {
    const j = this.partie.joueur;
    const v = vitesse(j);
    const lx = clamp(j.vx * 0.5, -14, 14), lz = clamp(j.vz * 0.5, -14, 14);
    const k = Math.min(1, dt * 3.5);
    this.visee.x += (j.x + lx - this.visee.x) * k;
    this.visee.z += (j.z + lz - this.visee.z) * k;
    const hCible = 52 + v * 0.55 + (this.partie.etat === 'fin' ? -8 : 0);
    // la nitro et le géant reculent la caméra
    this.hauteur += (hCible + (this.echelle - 1) * 14 - this.hauteur) * Math.min(1, dt * 1.5);
    const h = this.hauteur;
    this.secousse = Math.max(0, this.secousse - dt * 2.5);
    const s = this.save.secousses ? this.secousse : 0;
    const sx = (Math.random() - 0.5) * s, sz = (Math.random() - 0.5) * s;
    // caméra plongeante (environ 72°) : les tours masquent peu la voiture
    this.camera.position.set(this.visee.x + sx, h, this.visee.z + h * 0.32 + sz);
    this.camera.lookAt(this.visee.x + sx, 0, this.visee.z + sz);
    this.soleil.position.set(this.visee.x - 50, 110, this.visee.z - 35);
    this.soleil.target.position.set(this.visee.x, 0, this.visee.z);
    // rond transparent si un bâtiment cache l'avant, le milieu ou l'arrière de la voiture
    const c = this.camera.position, y = j.def.hauteur * 0.6, [fx, fz] = avant(j), o = j.def.longueur * 0.4;
    const cachee = [0, o, -o].some((d) => this.monde.masque(c.x, c.y, c.z, j.x + fx * d, y, j.z + fz * d));
    this.ville.percee.maj(cachee, j.x, y, j.z, this.echelle, this.camera, this.renderer, this.t, dt);
  }

  private sons(): void {
    const p = this.partie;
    const j = p.joueur;
    let proche = Infinity;
    for (const v of p.vehicules) {
      if (v.role !== 'police' || v.detruit) continue;
      proche = Math.min(proche, Math.hypot(v.x - j.x, v.z - j.z));
    }
    const sirene = p.etat === 'course' ? clamp(1 - proche / 100, 0, 1) ** 1.5 : 0;
    const helico = p.helico ? clamp(1 - Math.hypot(p.helico.x - j.x, p.helico.z - j.z) / 120, 0, 1) : 0;
    if (p.etat === 'course') this.son.maj(vitesse(j), j.def.vitesseMax, j.entree.gaz, j.glisse, sirene, helico, j.def.masse > 2500);
    if (p.etat === 'course' && p.arrestation > 0.05 && Math.floor(this.t * 4) !== this.derniereImage) this.son.alerte();
    this.derniereImage = Math.floor(this.t * 4);
  }

  // ---------------------------------------------------------------- écrans

  private creerPause(): HTMLDivElement {
    const d = document.createElement('div');
    d.className = 'pause';
    d.innerHTML = `
      <div class="pause-boite">
        <h2>Pause</h2>
        <p class="pause-info">Échap pour reprendre</p>
        <ul class="missions"></ul>
        <button class="principal" data-action="reprendre">Reprendre</button>
        <button data-action="recommencer">Recommencer <kbd>R</kbd></button>
        <button data-action="son">Son : ${this.save.son ? 'activé' : 'coupé'}</button>
        <button data-action="menu">Garage</button>
      </div>`;
    d.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      const a = b.dataset.action;
      if (a === 'reprendre') this.basculerPause(false);
      else if (a === 'recommencer') this.quitter(this.rejouer);
      else if (a === 'menu') this.quitter(this.versMenu);
      else if (a === 'son') {
        this.save.son = !this.save.son;
        this.son.basculer(this.save.son);
        enregistrer(this.save);
        b.textContent = `Son : ${this.save.son ? 'activé' : 'coupé'}`;
      }
    });
    this.conteneur.appendChild(d);
    return d;
  }

  private basculerPause(p: boolean): void {
    this.enPause = p;
    if (p) this.pause.querySelector('.missions')!.innerHTML = this.listeMissions();
    this.pause.classList.toggle('visible', p);
    if (p) this.son.silence();
    else this.dernier = performance.now();
  }

  private listeMissions(): string {
    const st = this.partie.stats;
    return this.save.missions.map((n) => {
      const m = mission(n), fait = Math.min(m.but, Math.floor(st[m.stat]));
      return `<li class="${fait >= m.but ? 'faite' : ''}"><span>${m.texte}</span><b>${fait.toLocaleString('fr-FR')} / ${m.but.toLocaleString('fr-FR')}</b></li>`;
    }).join('');
  }

  /** Verse les pièces, les missions et le record, une seule fois (fin de partie, ou départ en cours de route). */
  private encaisser(): void {
    if (this.encaisse) return;
    this.encaisse = true;
    const p = this.partie;
    const s = this.save;
    const score = p.score;
    const c = cloturer(s.missions, s.missionSuivante, p.stats);
    s.missions = c.actives;
    s.missionSuivante = c.suivante;
    s.missionsFaites += c.faites.length;
    this.faites = c.faites;
    s.pieces += p.pieces + c.faites.reduce((t, m) => t + m.prime, 0);
    s.parties++;
    if (s.mode === 'jour') {
      if (s.recordJour.date !== aujourdhui() || score > s.recordJour.score) s.recordJour = { date: aujourdhui(), score: Math.max(score, s.recordJour.date === aujourdhui() ? s.recordJour.score : 0) };
    } else s.record = Math.max(s.record, score);
    enregistrer(s);
  }

  private afficherFin(): void {
    this.finAffichee = true;
    this.encaisser();
    const p = this.partie;
    const s = this.save;
    const score = p.score;
    const nouveau = score > this.record;
    const lots = lotsRestants(s).length > 0;
    const gratuit = s.tirageGratuit !== aujourdhui();
    const roulette = lots && (gratuit || s.pieces >= PRIX_TIRAGE);
    const epave = p.raison === 'epave';
    this.fin.innerHTML = `
      <div class="fin-boite">
        <p class="fin-raison">${epave ? 'La voiture n\'a pas tenu' : 'La police t\'a coincé'}</p>
        <h2>${epave ? 'Épave' : 'Arrêté'}</h2>
        <div class="fin-score"><span>Score</span><b>${score.toLocaleString('fr-FR')}</b>${nouveau ? '<em>Nouveau record</em>' : `<small>record ${Math.max(this.record, score).toLocaleString('fr-FR')}</small>`}</div>
        <dl class="fin-stats">
          <div><dt>Temps</dt><dd>${formatTemps(p.temps)}</dd></div>
          <div><dt>Étoiles</dt><dd>${p.etoiles}</dd></div>
          <div><dt>Police détruite</dt><dd>${p.detruits}</dd></div>
          <div><dt>Mobilier renversé</dt><dd>${p.props}</dd></div>
          <div><dt>Meilleur combo</dt><dd>${p.comboMax}</dd></div>
          <div><dt>Frôlements</dt><dd>${p.frolements}</dd></div>
          <div><dt>Pièces gagnées</dt><dd>+${p.pieces}</dd></div>
          <div><dt>Au total</dt><dd>${s.pieces}</dd></div>
        </dl>
        ${this.faites.length ? `<ul class="missions">${this.faites.map((m) => `<li class="faite"><span>${m.texte}</span><b>+${m.prime} <i class="piece"></i></b></li>`).join('')}</ul>` : ''}
        <div class="fin-actions">
          <button class="principal" data-action="rejouer">Rejouer <kbd>Entrée</kbd></button>
          ${roulette ? `<button data-action="roulette">Roulette <small>${gratuit ? 'tirage gratuit' : `${PRIX_TIRAGE} pièces`}</small></button>` : ''}
          <button data-action="menu">Garage <kbd>Échap</kbd></button>
        </div>
      </div>`;
    this.fin.classList.add('visible');
    this.fin.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b?.dataset.action === 'rejouer') this.quitter(this.rejouer);
      else if (b?.dataset.action === 'menu') this.quitter(this.versMenu);
      else if (b?.dataset.action === 'roulette') this.quitter(() => this.versMenu('roulette'));
    };
  }

  private redimensionner = (): void => {
    const w = this.conteneur.clientWidth, h = this.conteneur.clientHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    // écran en hauteur (téléphone) : on voit plus loin devant en élargissant le champ
    this.camera.fov = w < h ? 58 : 38;
    this.camera.updateProjectionMatrix();
  };

  private quitter(suite: () => void): void {
    if (!this.actif) return;
    this.actif = false;
    this.encaisser();
    this.son.silence();
    window.removeEventListener('resize', this.redimensionner);
    window.removeEventListener('keydown', this.clavierDev);
    document.removeEventListener('visibilitychange', this.cache);
    this.hud.retirer();
    this.pause.remove();
    this.fin.remove();
    for (const r of this.rendus.values()) r.modele.dispose();
    this.effets.vider();
    this.geoMine.dispose();
    this.matMine.dispose();
    this.bulle.geometry.dispose();
    this.bulle.material.dispose();
    this.ville.dispose();
    this.renderer.renderLists.dispose();
    this.commandes.vider();
    suite();
  }
}
