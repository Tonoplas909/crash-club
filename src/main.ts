import * as THREE from 'three';
import './style.css';
import { ameliorer } from './core/ameliorations';
import { graineTexte } from './core/math';
import { VOITURES } from './core/vehicules';
import { Commandes } from './input/commandes';
import { Session } from './game/session';
import { Son } from './game/son';
import { Menu, type Onglet } from './ui/menu';
import { aujourdhui, charger } from './save';

const conteneur = document.getElementById('jeu')!;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
conteneur.appendChild(renderer.domElement);

const save = charger();
const commandes = new Commandes();
const son = new Son();
son.actif = save.son;

function partie(): void {
  son.demarrer();
  son.basculer(save.son);
  commandes.vider();
  const graine = save.mode === 'jour' ? graineTexte(`crash-club:${aujourdhui()}`) : Math.floor(Math.random() * 2 ** 31);
  new Session(conteneur, renderer, save, ameliorer(VOITURES[save.voiture], save.ameliorations[save.voiture]), graine, commandes, son, menu, partie);
}

function menu(onglet: Onglet = 'voitures'): void {
  son.basculer(save.son);
  new Menu(conteneur, renderer, save, son, partie, onglet);
}
menu();
