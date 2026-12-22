import * as THREE from 'three';
import { AMELIORATIONS, NIVEAU_MAX, ORDRE_AMELIORATIONS, ameliorer, niveau, prixSuivant, type AmeliorationId } from '../core/ameliorations';
import { BONUS, ORDRE_BONUS } from '../core/bonus';
import { mission } from '../core/missions';
import {
  ORDRE_RARETES, ORDRE_TRAINEES, PRIX_TIRAGE, RARETES, SKINS, TRAINEES, chances, lotsRestants, nomDe, rareteDe, skinsDe, tirer,
  type Lot, type SkinId, type TraineeId,
} from '../core/skins';
import { ORDRE_VOITURES, VOITURES } from '../core/vehicules';
import type { VoitureId } from '../core/types';
import { couleurCss, iconeBonus } from '../game/icones';
import type { Son } from '../game/son';
import { vignette } from '../game/vignettes';
import { creerModele, type Modele3D } from '../game/modeles';
import { creerVehicule } from '../core/physique';
import { aujourdhui, enregistrer, type Sauvegarde } from '../save';

/**
 * Menu principal, avec la voiture présentée en 3D sur un plateau tournant. Quatre onglets : les voitures (achat,
 * carrosserie, traînée, ville, réglages), l'atelier (améliorations), la roulette et les missions.
 */

const PIECE = '<span class="piece" aria-hidden="true"></span>';

export type Onglet = 'voitures' | 'atelier' | 'roulette' | 'missions';
const ONGLETS: [Onglet, string][] = [['voitures', 'Voitures'], ['atelier', 'Atelier'], ['roulette', 'Roulette'], ['missions', 'Missions']];
/** nombre de cartes du ruban de la roulette, et place du lot gagné */
const RUBAN = 46, GAGNANT = 40;
const DUREE_RUBAN = 4800;

/** Barres sur l'échelle des voitures au maximum de leurs améliorations. */
function caracteristiques(id: VoitureId, s: Sauvegarde): { nom: string; valeur: number }[] {
  const p = ameliorer(VOITURES[id], s.ameliorations[id]);
  const plein = { moteur: NIVEAU_MAX, pneus: NIVEAU_MAX, blindage: NIVEAU_MAX };
  const max = (f: (q: typeof p) => number) => Math.max(...ORDRE_VOITURES.map((v) => f(ameliorer(VOITURES[v], plein))));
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
  /** carrosserie montrée sur le plateau (peut être un aperçu pas encore gagné) */
  private vueSkin: SkinId | undefined;
  private ruban: { lot: Lot; cartes: Lot[] } | null = null;
  private gagne: Lot | null = null;
  private angle = 0.7;
  private actif = true;
  private dernier = performance.now();

  constructor(
    private conteneur: HTMLElement,
    private renderer: THREE.WebGLRenderer,
    private save: Sauvegarde,
    private son: Son,
    private lancer: () => void,
    private onglet: Onglet = 'voitures',
  ) {
    this.vue = save.voiture;
    this.vueSkin = save.tenues[this.vue];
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
    this.modele = creerModele(def, def.couleur, this.vueSkin);
    const v = creerVehicule(0, 'joueur', def, 0, 0, 0);
    v.braq = 0.6;
    this.modele.maj(v, 0, 1);
    this.modele.groupe.rotation.y = 0;
    // les grands véhicules reculent un peu
    const k = Math.max(1, def.longueur / 5);
    this.modele.groupe.scale.setScalar(1.05 / k);
    this.plateau.add(this.modele.groupe);
  }

  private image2(voiture: VoitureId, skin?: SkinId): string {
    return `<img src="${vignette(this.renderer, voiture, skin)}" alt="" width="176" height="112">`;
  }

  private pastilleTrainee(id: TraineeId): string {
    return `<span class="nuancier">${TRAINEES[id].couleurs.map((c) => `<i style="background:${couleurCss(c)}"></i>`).join('')}</span>`;
  }

  private visuel(l: Lot): string {
    return l.type === 'skin' ? this.image2(SKINS[l.id].voiture, l.id) : this.pastilleTrainee(l.id);
  }

  private dessiner(): void {
    const s = this.save;
    const p = VOITURES[this.vue];
    const possede = s.garage.includes(this.vue);
    const contenu = { voitures: () => this.ongletVoitures(), atelier: () => this.ongletAtelier(), roulette: () => this.ongletRoulette(), missions: () => this.ongletMissions() }[this.onglet]();
    const action = possede
      ? `<button class="en-route" data-action="lancer">En route <kbd>Entrée</kbd></button>`
      : s.pieces >= p.prix
        ? `<button class="en-route acheter" data-action="acheter">Acheter · ${p.prix} ${PIECE}</button>`
        : `<button class="en-route bloque" disabled>Il manque ${p.prix - s.pieces} ${PIECE}</button>`;
    const signal = { voitures: false, atelier: false, roulette: s.tirageGratuit !== aujourdhui() && lotsRestants(s).length > 0, missions: false };
    this.racine.innerHTML = `
      <header class="menu-titre">
        <div>
          <h1>Crash<span>Club</span></h1>
          <p>Course-poursuite en ville</p>
        </div>
        <div class="tresor" title="Pièces">${PIECE}<b>${s.pieces}</b></div>
      </header>
      <nav class="onglets">${ONGLETS.map(([id, nom]) => `<button data-onglet="${id}" ${id === this.onglet ? 'aria-current="page"' : ''}>${nom}${signal[id] ? '<i title="Tirage gratuit"></i>' : ''}</button>`).join('')}</nav>
      ${contenu}
      <div class="menu-action">
        ${action}
      </div>
      <div>
        <p class="touches">La voiture accélère seule. ← → pour tourner · ↓ ou Espace pour freiner et déraper · Échap pause<br>Au doigt : moitié gauche, moitié droite, les deux pour freiner</p>
      </div>
      <footer class="version">${__VERSION__}</footer>`;
    this.racine.onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (b) this.clic(b);
    };
    this.racine.onchange = (e) => {
      const i = e.target as HTMLInputElement;
      if (i.dataset.reglage === 'son') { s.son = i.checked; this.son.basculer(s.son); }
      if (i.dataset.reglage === 'secousses') s.secousses = i.checked;
      enregistrer(s);
    };
  }

  // ---------------------------------------------------------------- onglets

  private ongletVoitures(): string {
    const s = this.save;
    const p = VOITURES[this.vue];
    const possede = s.garage.includes(this.vue);
    const jour = aujourdhui();
    const recJour = s.recordJour.date === jour ? s.recordJour.score : 0;
    const tenues: (SkinId | undefined)[] = [undefined, ...skinsDe(this.vue).map((k) => k.id)];
    const apercu = this.vueSkin && !s.skins.includes(this.vueSkin) ? SKINS[this.vueSkin] : null;
    return `
      <section class="menu-bloc">
        <div class="choix-voitures">
          ${ORDRE_VOITURES.map((id) => {
            const v = VOITURES[id];
            const a = s.garage.includes(id);
            return `<button class="carte-choix ${id === this.vue ? 'choisi' : ''} ${a ? '' : 'verrou'}" data-voiture="${id}">
              ${this.image2(id, s.tenues[id])}<span class="classe">${v.classe}</span><span class="nom">${v.nom}</span>
              ${a ? '' : `<span class="prix">${v.prix} ${PIECE}</span>`}</button>`;
          }).join('')}
        </div>
        <p class="description">${p.description}</p>
        <dl class="caracs">
          ${caracteristiques(this.vue, s).map((c) => `<div><dt>${c.nom}</dt><dd><i style="transform:scaleX(${c.valeur.toFixed(2)})"></i></dd></div>`).join('')}
        </dl>
      </section>
      <section class="menu-bloc">
        <h2>Carrosserie</h2>
        <div class="tenues">
          ${tenues.map((k) => {
            const eu = !k || s.skins.includes(k);
            return `<button class="tenue ${k === this.vueSkin ? 'choisi' : ''} ${eu ? '' : 'verrou'}" data-skin="${k ?? ''}" ${k ? `style="--rarete:${RARETES[SKINS[k].rarete].couleur}"` : ''}>${this.image2(this.vue, k)}<span>${k ? SKINS[k].nom : 'D\'origine'}</span></button>`;
          }).join('')}
        </div>
        <p class="note">${apercu ? `Aperçu : à gagner à la roulette (${RARETES[apercu.rarete].nom.toLowerCase()}${possede ? '' : ', une fois la voiture achetée'}).` : 'Une carrosserie change le look, pas les performances.'}</p>
      </section>
      <section class="menu-bloc">
        <h2>Traînée</h2>
        <div class="trainees">
          <button class="trainee ${s.trainee ? '' : 'choisi'}" data-trainee=""><span class="nuancier vide"></span><span>Aucune</span></button>
          ${ORDRE_TRAINEES.map((t) => {
            const eu = s.trainees.includes(t);
            return `<button class="trainee ${s.trainee === t ? 'choisi' : ''} ${eu ? '' : 'verrou'}" data-trainee="${t}" ${eu ? '' : 'disabled title="À gagner à la roulette"'} style="--rarete:${RARETES[TRAINEES[t].rarete].couleur}">${this.pastilleTrainee(t)}<span>${TRAINEES[t].nom}</span></button>`;
          }).join('')}
        </div>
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
      </section>`;
  }

  private ongletAtelier(): string {
    const s = this.save;
    const possede = s.garage.includes(this.vue);
    const n = s.ameliorations[this.vue];
    return `
      <section class="menu-bloc">
        <h2>${VOITURES[this.vue].nom}</h2>
        ${possede ? '' : '<p class="note">Achète d\'abord cette voiture pour l\'améliorer.</p>'}
        <div class="ameliorations">
          ${ORDRE_AMELIORATIONS.map((a) => {
            const prix = prixSuivant(n, a), niv = niveau(n, a);
            return `<div class="amelioration"><div><b>${AMELIORATIONS[a].nom}</b><small>${AMELIORATIONS[a].effet}</small>
              <span class="crans" role="img" aria-label="Niveau ${niv} sur ${NIVEAU_MAX}">${Array.from({ length: NIVEAU_MAX }, (_, i) => `<i class="${i < niv ? 'plein' : ''}"></i>`).join('')}</span></div>
              ${prix === null ? '<span class="maxi">Au max</span>' : `<button data-ameliorer="${a}" ${possede && s.pieces >= prix ? '' : 'disabled'}>${prix} ${PIECE}</button>`}</div>`;
          }).join('')}
        </div>
        <dl class="caracs">
          ${caracteristiques(this.vue, s).map((c) => `<div><dt>${c.nom}</dt><dd><i style="transform:scaleX(${c.valeur.toFixed(2)})"></i></dd></div>`).join('')}
        </dl>
        <p class="note">Les améliorations restent sur cette voiture, quelle que soit sa carrosserie. Change de voiture dans l'onglet Voitures.</p>
      </section>`;
  }

  private ongletRoulette(): string {
    const s = this.save;
    const lots = lotsRestants(s);
    const gratuit = s.tirageGratuit !== aujourdhui();
    const c = chances(lots);
    const pct = (x: number) => (x * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
    const g = this.gagne;
    let haut: string;
    if (this.ruban) {
      haut = `<div class="ruban"><div class="ruban-piste">${this.ruban.cartes.map((l) => this.carteLot(l)).join('')}</div></div>`;
    } else if (g) {
      haut = `<div class="lot-gagne" style="--rarete:${RARETES[rareteDe(g)].couleur}">${this.visuel(g)}<div><small>${RARETES[rareteDe(g)].nom} · ${g.type === 'skin' ? `carrosserie pour ${VOITURES[SKINS[g.id].voiture].nom}` : 'traînée'}</small><b>${nomDe(g)}</b><button data-action="equiper">Équiper</button></div></div>`;
    } else {
      // vitrine : quelques lots encore à gagner
      haut = `<div class="ruban repos"><div class="ruban-piste">${[...lots].sort((a, b) => ORDRE_RARETES.indexOf(rareteDe(b)) - ORDRE_RARETES.indexOf(rareteDe(a))).slice(0, 5).map((l) => this.carteLot(l)).join('')}</div></div>`;
    }
    const prixTexte = gratuit ? 'Tirage gratuit du jour' : `Lancer · ${PRIX_TIRAGE} ${PIECE}`;
    const manque = !gratuit && s.pieces < PRIX_TIRAGE;
    return `
      <section class="menu-bloc">
        ${lots.length || this.ruban || g ? haut : ''}
        ${lots.length || this.ruban
          ? `<button class="lancer-roulette" data-action="tirer" ${this.ruban || manque ? 'disabled' : ''}>${this.ruban ? 'Ça tourne…' : manque ? `Il manque ${PRIX_TIRAGE - s.pieces} ${PIECE}` : prixTexte}</button>`
          : `<p class="note">Tu as tout gagné${s.garage.length < ORDRE_VOITURES.length ? ' pour ton garage. Achète une nouvelle voiture pour ajouter ses trois carrosseries à la roulette' : ', bravo'}.</p>`}
        <p class="note">Jamais de doublon : chaque tirage donne un lot nouveau, pour une voiture que tu possèdes. Un tirage gratuit par jour. Tout s'achète avec les pièces gagnées en jouant.</p>
      </section>
      ${lots.length && !this.ruban ? `<section class="menu-bloc">
        <h2>Chances du prochain tirage</h2>
        <ul class="chances">${ORDRE_RARETES.map((r) => `<li style="--rarete:${RARETES[r].couleur}"><span>${RARETES[r].nom}</span><b>${c[r] ? `${pct(c[r])} %` : 'tout gagné'}</b><small>${lots.filter((l) => rareteDe(l) === r).length} à gagner</small></li>`).join('')}</ul>
      </section>` : ''}
      <section class="menu-bloc">
        <h2>Collection · ${s.skins.length + s.trainees.length} / ${Object.keys(SKINS).length + ORDRE_TRAINEES.length}</h2>
        <div class="collection">${[
          ...ORDRE_VOITURES.flatMap((v) => skinsDe(v)).map((k): [Lot, boolean] => [{ type: 'skin', id: k.id }, s.skins.includes(k.id)]),
          ...ORDRE_TRAINEES.map((t): [Lot, boolean] => [{ type: 'trainee', id: t }, s.trainees.includes(t)]),
        ].map(([l, eu]) => this.carteLot(l, eu && !(this.ruban && this.ruban.lot.id === l.id))).join('')}</div>
      </section>`;
  }

  private carteLot(l: Lot, eu = true): string {
    return `<div class="lot ${eu ? '' : 'verrou'}" style="--rarete:${RARETES[rareteDe(l)].couleur}">${this.visuel(l)}<span>${nomDe(l)}</span></div>`;
  }

  private ongletMissions(): string {
    const s = this.save;
    return `
      <section class="menu-bloc">
        <h2>En cours · ${s.missionsFaites} réussie${s.missionsFaites > 1 ? 's' : ''}</h2>
        <ul class="missions grandes">${s.missions.map((n) => { const m = mission(n); return `<li><span>${m.texte}</span><b>+${m.prime} ${PIECE}</b></li>`; }).join('')}</ul>
        <p class="note">À réussir en une seule partie. Une mission réussie est remplacée par la suivante.</p>
      </section>
      <section class="menu-bloc">
        <h2>Bonus à ramasser en ville</h2>
        <ul class="aide-bonus">${ORDRE_BONUS.map((b) => `<li><span class="picto" style="background:${couleurCss(BONUS[b].couleur)}">${iconeBonus(b)}</span><span><b>${BONUS[b].nom}</b><small>${BONUS[b].effet}${BONUS[b].duree ? ` · ${BONUS[b].duree} s` : ''}</small></span></li>`).join('')}</ul>
      </section>
      <section class="menu-bloc">
        <h2>Marquer plus</h2>
        <p class="description">Détruire la police, frôler un véhicule à pleine vitesse et déraper font monter le combo, qui multiplie les points jusqu'à ×5. Il retombe après 5 secondes sans rien. Le fourgon vert de la banque, signalé par une flèche dorée, lâche 15 pièces quand il explose.</p>
      </section>`;
  }

  // ---------------------------------------------------------------- actions

  private clic(b: HTMLElement): void {
    const s = this.save;
    const d = b.dataset;
    this.son.demarrer();
    // le lot est déjà gagné et enregistré : on attend juste la fin du ruban
    if (this.ruban) return;
    if (d.onglet) {
      this.onglet = d.onglet as Onglet;
      this.gagne = null;
      this.vueSkin = s.tenues[this.vue];
      this.montrerVoiture();
      this.dessiner();
      this.racine.scrollTop = 0;
      return;
    }
    if (d.voiture) { this.choisirVoiture(d.voiture as VoitureId); return; }
    if (d.skin !== undefined) {
      this.vueSkin = (d.skin || undefined) as SkinId | undefined;
      if (!this.vueSkin) delete s.tenues[this.vue];
      else if (s.skins.includes(this.vueSkin)) s.tenues[this.vue] = this.vueSkin;
      this.montrerVoiture();
    } else if (d.trainee !== undefined) s.trainee = d.trainee as TraineeId | '';
    else if (d.mode) s.mode = d.mode as Sauvegarde['mode'];
    else if (d.ameliorer) {
      const a = d.ameliorer as AmeliorationId;
      const prix = prixSuivant(s.ameliorations[this.vue], a);
      if (prix === null || s.pieces < prix || !s.garage.includes(this.vue)) return;
      s.pieces -= prix;
      s.ameliorations[this.vue] = { ...s.ameliorations[this.vue], [a]: niveau(s.ameliorations[this.vue], a) + 1 };
      this.son.cle();
    } else if (d.action === 'acheter') {
      const prix = VOITURES[this.vue].prix;
      if (s.pieces < prix || s.garage.includes(this.vue)) return;
      s.pieces -= prix;
      s.garage.push(this.vue);
      s.voiture = this.vue;
      this.vueSkin = s.tenues[this.vue];
      this.montrerVoiture();
      this.son.lot(0);
    } else if (d.action === 'tirer') { this.tirage(); return; }
    else if (d.action === 'equiper' && this.gagne) {
      const g = this.gagne;
      if (g.type === 'skin') {
        s.voiture = this.vue = SKINS[g.id].voiture;
        s.tenues[this.vue] = this.vueSkin = g.id;
        this.montrerVoiture();
      } else s.trainee = g.id;
      this.gagne = null;
      this.onglet = 'voitures';
    } else if (d.action === 'lancer') { this.fermer(); return; }
    enregistrer(s);
    this.redessiner();
  }

  private choisirVoiture(id: VoitureId): void {
    const s = this.save;
    this.vue = id;
    this.vueSkin = s.tenues[id];
    if (s.garage.includes(id)) { s.voiture = id; enregistrer(s); }
    this.redessiner();
    this.montrerVoiture();
  }

  /** Le lot est tiré, payé et enregistré avant l'animation : fermer la page ne fait rien perdre. */
  private tirage(): void {
    const s = this.save;
    const lots = lotsRestants(s);
    const gratuit = s.tirageGratuit !== aujourdhui();
    if (!gratuit && s.pieces < PRIX_TIRAGE) return;
    const lot = tirer(lots, Math.random);
    if (!lot) return;
    if (gratuit) s.tirageGratuit = aujourdhui();
    else s.pieces -= PRIX_TIRAGE;
    if (lot.type === 'skin') s.skins.push(lot.id);
    else s.trainees.push(lot.id);
    enregistrer(s);
    // les autres cartes suivent les mêmes chances que le vrai tirage
    const cartes = Array.from({ length: RUBAN }, (_, i) => (i === GAGNANT ? lot : tirer(lots, Math.random)!));
    this.ruban = { lot, cartes };
    this.gagne = null;
    this.dessiner();
    this.racine.scrollTop = 0;
    this.tourner();
  }

  private tourner(): void {
    const piste = this.racine.querySelector<HTMLElement>('.ruban-piste')!;
    const cadre = piste.parentElement!;
    const cartes = [...piste.children] as HTMLElement[];
    const pas = cartes[1].offsetLeft - cartes[0].offsetLeft;
    const but = cartes[GAGNANT].offsetLeft + cartes[GAGNANT].offsetWidth * (0.5 + (Math.random() - 0.5) * 0.7) - cadre.clientWidth / 2;
    const duree = matchMedia('(prefers-reduced-motion: reduce)').matches ? 250 : DUREE_RUBAN;
    piste.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-but}px)` }], { duration: duree, easing: 'cubic-bezier(0.1, 0.7, 0.12, 1)', fill: 'forwards' });
    let cran = 0;
    const suivre = () => {
      if (!this.ruban || !this.actif) return;
      const x = -new DOMMatrixReadOnly(getComputedStyle(piste).transform).m41 + cadre.clientWidth / 2;
      const i = Math.floor(x / pas);
      if (i !== cran) { cran = i; this.son.cran(); }
      requestAnimationFrame(suivre);
    };
    requestAnimationFrame(suivre);
    setTimeout(() => {
      if (!this.actif || !this.ruban) return;
      const lot = this.ruban.lot;
      this.ruban = null;
      this.gagne = lot;
      this.son.lot(ORDRE_RARETES.indexOf(rareteDe(lot)));
      if (lot.type === 'skin') {
        this.vue = SKINS[lot.id].voiture;
        this.vueSkin = lot.id;
        this.montrerVoiture();
      }
      this.redessiner();
    }, duree + 350);
  }

  private redessiner(): void {
    const defil = this.racine.scrollTop;
    this.dessiner();
    this.racine.scrollTop = defil;
  }

  private clavier = (e: KeyboardEvent): void => {
    if (this.ruban) return;
    // un bouton ciblé au clavier garde sa propre action
    if (document.activeElement instanceof HTMLButtonElement && this.racine.contains(document.activeElement)) return;
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault();
      if (this.save.garage.includes(this.vue)) this.fermer();
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      const i = ORDRE_VOITURES.indexOf(this.vue) + (e.code === 'ArrowLeft' ? -1 : 1);
      this.gagne = null;
      this.choisirVoiture(ORDRE_VOITURES[(i + ORDRE_VOITURES.length) % ORDRE_VOITURES.length]);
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
    // on part toujours avec une voiture du garage
    const s = this.save;
    if (s.garage.includes(this.vue)) s.voiture = this.vue;
    // la carrosserie montrée est celle qu'on conduit, même gagnée à l'instant
    if (this.vueSkin && s.skins.includes(this.vueSkin)) s.tenues[this.vue] = this.vueSkin;
    enregistrer(this.save);
    this.lancer();
  }
}
