/**
 * Types partagés de la logique du jeu (sans three.js ni DOM).
 *
 * Repère : le sol est le plan (x, z). Un cap `cap` vaut 0 quand le véhicule regarde vers +z ;
 * l'avant est (sin cap, cos cap). Vu de la caméra, +x va vers la droite de l'écran et +z vers le bas.
 */

/** Commandes d'un véhicule pour un pas de temps. `direction` > 0 tourne à gauche (pour le conducteur). */
export interface Entree {
  gaz: number;
  frein: number;
  direction: number;
  /** freine jusqu'à l'arrêt complet, sans repartir en marche arrière */
  arret?: boolean;
}

export type VoitureId = 'citadine' | 'taxi' | 'kart' | 'pickup' | 'muscle' | 'glacier' | 'bus' | 'super';
export type PoliceId = 'police' | 'quatre' | 'fourgon' | 'char';
export type ModeleId = VoitureId | PoliceId | 'civile' | 'banque';

export type Role = 'joueur' | 'police' | 'civil';

export interface VehiculeDef {
  id: ModeleId;
  nom: string;
  /** m/s */
  vitesseMax: number;
  /** m/s² */
  acceleration: number;
  /** vitesse de rotation maximale, rad/s */
  braquage: number;
  /** amortissement du glissement latéral, 1/s (plus haut = plus collé à la route) */
  adherence: number;
  /** kg */
  masse: number;
  vie: number;
  longueur: number;
  largeur: number;
  hauteur: number;
  couleur: number;
}

export interface VoitureDef extends VehiculeDef {
  id: VoitureId;
  classe: string;
  description: string;
  /** prix en pièces au garage */
  prix: number;
}

export interface Vehicule {
  uid: number;
  role: Role;
  def: VehiculeDef;
  /** teinte de la carrosserie (civils) */
  couleur: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  cap: number;
  /** vitesse de rotation, rad/s */
  vCap: number;
  /** masse et inertie effectives */
  masse: number;
  inertie: number;
  vie: number;
  detruit: boolean;
  /** secondes depuis la destruction (les épaves disparaissent) */
  depuisDetruit: number;
  /** 0..1, glissement latéral (traces de pneus, crissement) */
  glisse: number;
  surHerbe: boolean;
  /** braquage affiché des roues avant, -1..1 */
  braq: number;
  entree: Entree;
  // pilotage automatique
  bloque: number;
  marcheArriere: number;
  /** civils : direction de circulation (0 +x, 1 +z, 2 −x, 3 −z) et prochain carrefour */
  sens: number;
  carrefour: [number, number];
  virage: number;
  panique: boolean;
  /** moteur coupé par une impulsion, secondes restantes (police) */
  coupe: number;
  /** frôlement en cours avec le joueur : 0 rien, 1 passé tout près, 2 touché */
  frole: 0 | 1 | 2;
  /** dernier choc subi (pour ne pas compter deux fois le même) */
  dernierChoc: number;
}
