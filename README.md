# 🚓 Crash Club

Course-poursuite vue de dessus, jouable dans le navigateur. Même famille que *Drift Club*, *Rallye Club* et *Race Club* : ici, la voiture accélère toute seule, on ne fait que tourner, et il faut tenir le plus longtemps possible face à une police de plus en plus nombreuse, dans une ville sans fin.

## Lancer le jeu

```powershell
npm install
npm run dev
```

Puis ouvrir l'adresse affichée (http://localhost:5176 avec la configuration `.claude/launch.json`).

## Commandes

| Action | Clavier | Manette | Tactile |
|---|---|---|---|
| Tourner | ← → / Q D / A D | Stick gauche, croix | Moitié gauche / droite de l'écran |
| Freiner, déraper, reculer | ↓ / S / Espace | Gâchette gauche, X, B | Les deux moitiés à la fois |
| Pause | Échap / P | Start | |
| Recommencer | R / Retour arrière | Select | |

Freiner à pleine vitesse fait décrocher l'arrière : c'est le dérapage qui permet de prendre les carrefours sans ralentir.

## Contenu

- **Une ville infinie**, générée par blocs à partir d'une graine : centre-ville et ses tours, quartiers d'immeubles et de parkings, banlieue pavillonnaire, parcs et zones industrielles (entrepôts, conteneurs). Des tronçons de route sont fermés par des barrières, et les tours laissent des ruelles où seuls les petits véhicules passent.
- **Ville du jour** : la même ville pour tout le monde, tirée de la date, avec son propre record. Ou une ville au hasard à chaque partie.
- **Tout se renverse** : lampadaires, arbres, bancs, poubelles, haies, barrières, cônes, caisses, voitures garées. Les bouches d'incendie arrachées font un geyser.
- **Six étoiles de recherche** : elles montent avec le temps et les voitures de police détruites. Voitures de police, puis 4×4, fourgons blindés, hélicoptère (projecteur, et la police roule plus vite) et enfin les chars.
- **La police fonce** sur la voiture en visant là où elle va : la faire finir dans un mur ou contre une autre voiture de police la détruit. Une voiture immobilisée au contact de la police est arrêtée.
- **Circulation** : les civils roulent à droite et tournent aux carrefours ; percutés, ils s'arrêtent.
- **Pièces** sur la chaussée et dans les parcs (et 2 par voiture de police détruite), **clés** qui réparent la carrosserie.
- **Garage de 8 voitures** à acheter avec les pièces : citadine, taxi, kart, pick-up, muscle car, camion de glaces, bus scolaire et supercar. Chacune a sa vitesse, sa reprise, sa maniabilité, sa solidité et son poids (un bus pousse tout, un kart tourne sur place mais casse vite).
- **Bonus en ville**, déclenchés dès qu'on les touche : nitro, bouclier, aimant, points doublés, mines, impulsion (coupe les moteurs de police proches), géant et faux papiers (une étoile de moins).
- **Atelier** : cinq améliorations par voiture (moteur, pneus, blindage, pare-buffle, électronique), quatre niveaux chacune.
- **Roulette** : 24 carrosseries (coccinelle, hot-dog, soucoupe volante, chenille…) et 8 traînées, purement visuelles. 40 pièces le tirage, un gratuit par jour, jamais de doublon, chances affichées. Seules les carrosseries des voitures possédées sont en jeu. Que des pièces gagnées en jouant.
- **Combo** : police détruite, frôlements et dérapages multiplient les points jusqu'à ×5.
- **Fourgon de la banque**, signalé par une flèche dorée : 15 pièces si on le détruit.
- **Missions** : trois en cours, remplacées au fur et à mesure, payées en pièces.
- **Jour, soir ou nuit** selon la ville.
- **Vue à travers les bâtiments** : quand un immeuble cache la voiture, un rond s'ouvre dedans en fondu (`src/game/percee.ts`).
- **Score** : 10 points par seconde tenue, plus les voitures de police détruites, le mobilier renversé et les pièces. Record sauvegardé dans le navigateur (`localStorage`).
- **Son synthétisé** (Web Audio, rien à télécharger) : moteur, pneus, sirènes qui se rapprochent, hélicoptère, chocs et explosions.

## Code

- `src/core/` : logique pure (sans three.js ni DOM), testée et déterministe.
  - `monde.ts` : génération de la ville (blocs, quartiers, bâtiments, mobilier, pièces), requêtes (chaussée, herbe, lancer de rayon).
  - `physique.ts` : conduite d'arcade (adhérence latérale, dérapage au frein) et chocs à deux cercles par véhicule (un choc décentré fait pivoter).
  - `ia.ts` : pilotes de la police (anticipation, évitement des murs, marche arrière quand elle est coincée) et des civils (voies, carrefours).
  - `partie.ts` : la partie (étoiles, apparitions, dégâts, explosions, arrestation, score), qui émet des événements pour le son et les effets.
  - `bonus.ts`, `ameliorations.ts`, `skins.ts` (lots, raretés et tirage de la roulette), `missions.ts`.
  - `vehicules.ts` : le garage, la police et la circulation.
- `src/game/` : rendu three.js. `ville3d.ts` construit les blocs autour du joueur (sol et bâtiments fusionnés par bloc, mobilier et pièces en `InstancedMesh`), `modeles.ts` les véhicules et le mobilier en low-poly, `carrosseries.ts` les carrosseries de la roulette, `vignettes.ts` leurs petites images, `effets.ts` les particules, débris et traces de pneus, `session.ts` la partie à l'écran (caméra, interface, pause, fin).
- `src/ui/menu.ts` : le garage (voitures, atelier, roulette, missions).
- `tests/` : `npx vitest run`.
- `tools/virage.ts` : rayon de virage de chaque voiture, `npx vite-node tools/virage.ts`.
- `tools/equilibre.ts` : durée, pièces et bonus moyens avec un pilote automatique, `npx vite-node tools/equilibre.ts citadine taxi`.
