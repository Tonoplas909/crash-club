import * as THREE from 'three';
import { ORDRE_VOITURES, VOITURES } from '../core/vehicules';
import type { VoitureId } from '../core/types';
import { creerModele, type Modele3D } from '../game/modeles';
import { creerVehicule } from '../core/physique';
import { aujourdhui, enregistrer, type Sauvegarde } from '../save';

/**
 * Menu principal, le garage : choix (et achat) de la voiture, présentée en 3D sur un plateau tournant,
 * choix de la ville (au hasard ou ville du jour) et réglages.
 */

const PIECE = '<span class="piece" aria-hidden="true"></span>';

function caracteristiques(id: VoitureId): { nom: string; valeur: number }[] {
  const p = VOITURES[id];
  const max = (f: (q: typeof p) => number) => Math.max(...ORDRE_VOITURES.map((v) => f(VOITURES[v])));
  return [
    { nom: 'Vitesse', valeur: p.vitesseMax / max((q) => q.vitesseMax) },
    { nom: 'Reprise', valeur: p.acceleration / max((q) => q.acceleration) },
    { nom: 'Maniabilité', valeur: (p.braquage * Math.sqrt(p.adherence)) / max((q) => q.braquage * Math.sqrt(q.adherence)) },
    { nom: 'Solidité', valeur: Math.sqrt(p.vie / max((q) => q.vie)) },
    { nom: 'Poids', valeur: Math.sqrt(p.masse / max((q) => q.masse)) },
  ];
}

export class Menu {
  private racine: HTMLDivElement;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  private plateau = new THREE.Group();
  private modele: Modele3D | null = null;
  private vue: VoitureId;
  private angle = 0.7;
  private actif = true;
  private dernier = performance.now();

  constructor(
    private conteneur: HTMLElement,
    private renderer: THREE.WebGLRenderer,
    private save: Sauvegarde,
    private lancer: () => void,
  ) {
    this.vue = save.voiture;
    this.racine = document.createElement('div');
    this.racine.className = 'menu';
    conteneur.appendChild(this.racine);
    this.construireScene();
    this.dessiner();
    this.montrerVoiture();
    window.addEventListener('resize', this.redimensionner);
    window.addEventListener('keydown', this.clavier);
    this.redimensionner();
    requestAnimationFrame(this.image);
  }

  private construireScene(): void {
    const s = this.scene;
    s.background = new THREE.Color(0x111318);
    s.fog = new THREE.Fog(0x111318, 22, 50);
    s.add(new THREE.HemisphereLight(0xbfd4ff, 0x202024, 1.3));
    const cle = new THREE.SpotLight(0xffffff, 260, 40, 0.6, 0.5);
    cle.position.set(5, 11, 6);
    cle.castShadow = true;
    cle.shadow.mapSize.set(1024, 1024);
    s.add(cle);
    const rouge = new THREE.PointLight(0xff2a2a, 60, 30);
    rouge.position.set(-7, 3, -4);
    const bleu = new THREE.PointLight(0x2a6bff, 60, 30);
    bleu.position.set(7, 3, -4);
    s.add(rouge, bleu);
    const sol = new THREE.Mesh(new THREE.CircleGeometry(6.5, 64), new THREE.MeshStandardMaterial({ color: 0x1d2027, roughness: 0.5, metalness: 0.3 }));
    sol.rotation.x = -Math.PI / 2;
    sol.receiveShadow = true;
    this.plateau.add(sol);
    const anneau = new THREE.Mesh(new THREE.RingGeometry(6.4, 6.55, 64), new THREE.MeshBasicMaterial({ color: 0xff4f8b }));
    anneau.rotation.x = -Math.PI / 2;
    anneau.position.y = 0.005;
    this.plateau.add(anneau);
    const fond = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.9 }));
    fond.rotation.x = -Math.PI / 2;
    fond.position.y = -0.01;
    fond.receiveShadow = true;
    s.add(fond, this.plateau);
    this.camera.position.set(0, 4.5, 19);
    this.camera.lookAt(0, 0.9, 0);
    // gyrophares du garage
    const t0 = performance.now();
    const clignote = () => {
      if (!this.actif) return;
      const ph = Math.floor((performance.now() - t0) / 400) % 2;
      rouge.intensity = ph ? 80 : 15;
      bleu.intensity = ph ? 15 : 80;
      setTimeout(clignote, 400);
    };
    clignote();
  }

  private montrerVoiture(): void {
    if (this.modele) {
      this.plateau.remove(this.modele.groupe);
      this.modele.dispose();
    }
    const def = VOITURES[this.vue];
    this.modele = creerModele(def);
    const v = creerVehicule(0, 'joueur', def, 0, 0, 0);
    v.braq = 0.6;
    this.modele.maj(v, 0, 1);
    this.modele.groupe.rotation.y = 0;
    // les grands véhicules reculent un peu
    const k = Math.max(1, def.longueur / 5);
    this.modele.groupe.scale.setScalar(1.05 / k);
    this.plateau.add(this.modele.groupe);
  }

  private dessiner(): void {
    const s = this.save;
    const p = VOITURES[this.vue];
    const possede = s.garage.includes(this.vue);
    const jour = aujourdhui();
    const recJour = s.recordJour.date === jour ? s.recordJour.score : 0;
    const action = possede
      ? `<button class="en-route" data-action="lancer">En route <kbd>Entrée</kbd></button>`
      : s.pieces >= p.prix
        ? `<button class="en-route acheter" data-action="acheter">Acheter · ${p.prix} ${PIECE}</button>`
        : `<button class="en-route bloque" disabled>Il manque ${p.prix - s.pieces} ${PIECE}</button>`;
    this.racine.innerHTML = `
      <header class="menu-titre">
        <div>
          <h1>Crash<span>Club</span></h1>
          <p>Course-poursuite en ville</p>
        </div>
        <div class="tresor" title="Pièces">${PIECE}<b>${s.pieces}</b></div>
      </header>
      <section class="menu-bloc">
        <h2>Garage</h2>
        <div class="choix-voitures">
          ${ORDRE_VOITURES.map((id) => {
            const v = VOITURES[id];
            const a = s.garage.includes(id);
            return `<button class="carte-choix ${id === this.vue ? 'choisi' : ''} ${a ? '' : 'verrou'}" data-voiture="${id}">
              <span class="classe">${v.classe}</span><span class="nom">${v.nom}</span>
              ${a ? '' : `<span class="prix">${v.prix} ${PIECE}</span>`}</button>`;
          }).join('')}
        </div>
        <p class="description">${p.description}</p>
        <dl class="caracs">
          ${caracteristiques(this.vue).map((c) => `<div><dt>${c.nom}</dt><dd><i style="transform:scaleX(${c.valeur.toFixed(2)})"></i></dd></div>`).join('')}
        </dl>
      </section>
      <section class="menu-bloc">
        <h2>Ville</h2>
        <div class="choix-ville">
          <button class="pastille ${s.mode === 'libre' ? 'choisi' : ''}" data-mode="libre"><b>Au hasard</b><small>record ${s.record.toLocaleString('fr-FR')}</small></button>
          <button class="pastille ${s.mode === 'jour' ? 'choisi' : ''}" data-mode="jour"><b>Ville du jour</b><small>${recJour ? `record ${recJour.toLocaleString('fr-FR')}` : 'la même pour tout le monde'}</small></button>
        </div>
      </section>
      <section class="menu-bloc">
        <h2>Réglages</h2>
        <div class="aides">
          <label class="interrupteur"><input type="checkbox" data-reglage="son" ${s.son ? 'checked' : ''}><span class="bascule"></span><span><b>Son</b><small>moteur, sirènes et chocs</small></span></label>
          <label class="interrupteur"><input type="checkbox" data-reglage="secousses" ${s.secousses ? 'checked' : ''}><span class="bascule"></span><span><b>Secousses</b><small>la caméra tremble aux chocs et aux explosions</small></span></label>
        </div>
      </section>
      <div class="menu-action">
        ${action}
        <p class="touches">La voiture accélère seule. ← → pour tourner · ↓ ou Espace pour freiner et déraper · Échap pause<br>Au doigt : moitié gauche, moitié droite, les deux pour freiner</p>
      </div>
      <footer class="version">${__VERSION__}</footer>`;
    this.racine.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      if (b.dataset.voiture) {
        this.vue = b.dataset.voiture as VoitureId;
        if (s.garage.includes(this.vue)) { s.voiture = this.vue; enregistrer(s); }
        this.redessiner();
        this.montrerVoiture();
      } else if (b.dataset.mode) {
        s.mode = b.dataset.mode as Sauvegarde['mode'];
        enregistrer(s);
        this.redessiner();
      } else if (b.dataset.action === 'acheter') {
        if (s.pieces >= p.prix && !s.garage.includes(this.vue)) {
          s.pieces -= p.prix;
          s.garage.push(this.vue);
          s.voiture = this.vue;
          enregistrer(s);
          this.redessiner();
        }
      } else if (b.dataset.action === 'lancer') this.fermer();
    };
    this.racine.onchange = (e) => {
      const i = e.target as HTMLInputElement;
      if (i.dataset.reglage === 'son') s.son = i.checked;
      if (i.dataset.reglage === 'secousses') s.secousses = i.checked;
      enregistrer(s);
    };
  }

  private redessiner(): void {
    const defil = this.racine.scrollTop;
    this.dessiner();
    this.racine.scrollTop = defil;
  }

  private clavier = (e: KeyboardEvent): void => {
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault();
      if (this.save.garage.includes(this.vue)) this.fermer();
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      const i = ORDRE_VOITURES.indexOf(this.vue) + (e.code === 'ArrowLeft' ? -1 : 1);
      this.vue = ORDRE_VOITURES[(i + ORDRE_VOITURES.length) % ORDRE_VOITURES.length];
      if (this.save.garage.includes(this.vue)) { this.save.voiture = this.vue; enregistrer(this.save); }
      this.redessiner();
      this.montrerVoiture();
    }
  };

  private redimensionner = (): void => {
    const w = this.conteneur.clientWidth, h = this.conteneur.clientHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    // la voiture se place dans la partie droite (le menu occupe la gauche sur grand écran)
    this.camera.setViewOffset(w, h, w > 900 ? -w * 0.2 : 0, w > 900 ? 0 : h * 0.2, w, h);
    this.camera.updateProjectionMatrix();
  };

  private image = (t: number): void => {
    if (!this.actif) return;
    const dt = Math.min(0.1, (t - this.dernier) / 1000);
    this.dernier = t;
    this.angle += dt * 0.35;
    this.plateau.rotation.y = this.angle;
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this.image);
  };

  private fermer(): void {
    if (!this.actif) return;
    this.actif = false;
    window.removeEventListener('resize', this.redimensionner);
    window.removeEventListener('keydown', this.clavier);
    this.camera.clearViewOffset();
    this.modele?.dispose();
    this.racine.remove();
    this.lancer();
  }
}
