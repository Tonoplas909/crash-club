import type { PoliceId, VehiculeDef, VoitureDef, VoitureId } from './types';

/**
 * Le garage (voitures du joueur, achetées avec les pièces), la police et la circulation.
 * Vitesses en m/s : 30 m/s = 108 km/h.
 */

export const VOITURES: Record<VoitureId, VoitureDef> = {
  citadine: {
    id: 'citadine', nom: 'Citadine', classe: 'Départ', prix: 0,
    description: 'Petite, vive et pas chère. Elle encaisse mal les chocs, mais tourne bien.',
    vitesseMax: 30, acceleration: 14, braquage: 3.0, adherence: 7, masse: 1000, vie: 100,
    longueur: 3.7, largeur: 1.8, hauteur: 1.5, couleur: 0xff4f8b,
  },
  taxi: {
    id: 'taxi', nom: 'Taxi', classe: 'Berline', prix: 60,
    description: 'Une berline solide et un peu plus rapide. Les flics la connaissent bien.',
    vitesseMax: 32, acceleration: 14, braquage: 2.8, adherence: 6.5, masse: 1250, vie: 115,
    longueur: 4.4, largeur: 1.9, hauteur: 1.5, couleur: 0xffc62e,
  },
  kart: {
    id: 'kart', nom: 'Kart', classe: 'Agile', prix: 120,
    description: 'Colle au bitume et tourne sur place. Le moindre accrochage fait mal.',
    vitesseMax: 31, acceleration: 20, braquage: 3.9, adherence: 11, masse: 320, vie: 55,
    longueur: 2.3, largeur: 1.45, hauteur: 0.9, couleur: 0x2fd27a,
  },
  pickup: {
    id: 'pickup', nom: 'Pick-up', classe: 'Costaud', prix: 200,
    description: 'Lourd et increvable : il pousse les voitures de police dans le décor.',
    vitesseMax: 30, acceleration: 12, braquage: 2.5, adherence: 6, masse: 2100, vie: 170,
    longueur: 5.0, largeur: 2.1, hauteur: 1.8, couleur: 0x3aa0ff,
  },
  muscle: {
    id: 'muscle', nom: 'Muscle car', classe: 'Glisse', prix: 300,
    description: 'Énorme moteur et arrière baladeur : chaque virage se prend en dérapage.',
    vitesseMax: 38, acceleration: 17, braquage: 2.7, adherence: 4.2, masse: 1500, vie: 115,
    longueur: 4.7, largeur: 1.95, hauteur: 1.3, couleur: 0xff6a1a,
  },
  glacier: {
    id: 'glacier', nom: 'Camion de glaces', classe: 'Tank', prix: 400,
    description: 'Lent, haut perché, mais il faut beaucoup de flics pour l\'arrêter.',
    vitesseMax: 27, acceleration: 10, braquage: 2.2, adherence: 6, masse: 2800, vie: 220,
    longueur: 5.2, largeur: 2.2, hauteur: 2.8, couleur: 0xf4f1ea,
  },
  bus: {
    id: 'bus', nom: 'Bus scolaire', classe: 'Bélier', prix: 600,
    description: 'Dix mètres de tôle. Rien ne l\'arrête, surtout pas lui dans les virages serrés.',
    vitesseMax: 26, acceleration: 8, braquage: 1.9, adherence: 6, masse: 9000, vie: 340,
    longueur: 9.6, largeur: 2.5, hauteur: 3.0, couleur: 0xffb000,
  },
  super: {
    id: 'super', nom: 'Supercar', classe: 'Vitesse', prix: 800,
    description: 'La plus rapide du garage. À cette vitesse, un mur suffit à tout finir.',
    vitesseMax: 44, acceleration: 21, braquage: 3.0, adherence: 7.5, masse: 1300, vie: 95,
    longueur: 4.5, largeur: 2.0, hauteur: 1.15, couleur: 0xb45cff,
  },
};

export const ORDRE_VOITURES: VoitureId[] = ['citadine', 'taxi', 'kart', 'pickup', 'muscle', 'glacier', 'bus', 'super'];

export const POLICE: Record<PoliceId, VehiculeDef> = {
  police: {
    id: 'police', nom: 'Voiture de police',
    vitesseMax: 31, acceleration: 15, braquage: 2.7, adherence: 6.5, masse: 1300, vie: 60,
    longueur: 4.5, largeur: 1.9, hauteur: 1.5, couleur: 0xf2f3f5,
  },
  quatre: {
    id: 'quatre', nom: '4×4 de police',
    vitesseMax: 33, acceleration: 15, braquage: 2.5, adherence: 6, masse: 2300, vie: 110,
    longueur: 4.9, largeur: 2.1, hauteur: 1.9, couleur: 0x1d2433,
  },
  fourgon: {
    id: 'fourgon', nom: 'Fourgon blindé',
    vitesseMax: 29, acceleration: 12, braquage: 2.1, adherence: 6.5, masse: 4800, vie: 220,
    longueur: 5.8, largeur: 2.3, hauteur: 2.6, couleur: 0x2b3240,
  },
  char: {
    id: 'char', nom: 'Char',
    vitesseMax: 24, acceleration: 9, braquage: 1.8, adherence: 14, masse: 16000, vie: 650,
    longueur: 6.6, largeur: 3.3, hauteur: 2.4, couleur: 0x56603f,
  },
};

/** Points gagnés en détruisant chaque véhicule de police. */
export const POINTS_POLICE: Record<PoliceId, number> = { police: 100, quatre: 200, fourgon: 400, char: 1000 };

export const CIVILE: VehiculeDef = {
  id: 'civile', nom: 'Voiture',
  vitesseMax: 15, acceleration: 7, braquage: 2.2, adherence: 7, masse: 1100, vie: 45,
  longueur: 4.2, largeur: 1.85, hauteur: 1.45, couleur: 0x8b93a1,
};

/** Fourgon de la banque : circule comme un civil, mais ne s'arrête pas. Le détruire rapporte des pièces. */
export const BANQUE: VehiculeDef = {
  id: 'banque', nom: 'Fourgon de la banque',
  vitesseMax: 18, acceleration: 8, braquage: 2.2, adherence: 7, masse: 2400, vie: 70,
  longueur: 5.2, largeur: 2.1, hauteur: 2.3, couleur: 0x3f7a55,
};
export const PIECES_BANQUE = 15;

/** Teintes de la circulation. */
export const COULEURS_CIVILES = [0xd94f45, 0x3c6fd1, 0xe9e4d8, 0x2c2f36, 0x6c8f4e, 0xd9a43c, 0x8a5bb5, 0x5fa8b8, 0xb7bcc6];
