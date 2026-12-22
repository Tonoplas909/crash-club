# Crash Club — consignes pour Claude

## Rappels

- Textes du jeu et commentaires en français.
- `src/core/**` reste pur : pas de three.js, pas de DOM, pas de `Math.random`, `Date` ni `performance` (le hasard passe par `rng` et `hash2` de `src/core/math.ts`). Une même graine et les mêmes commandes donnent la même partie.
- Après un changement de physique, d'IA ou de génération : `npx vitest run`.
- Après un changement de maniabilité : `npx vite-node tools/virage.ts` (une citadine doit prendre un carrefour, route de 12 m, sans trop déborder).
- Avant de livrer : `npx vitest run`, `npx tsc --noEmit`, `npm run build`.
- Version : `package.json` (affichée en bas du garage).

## Essais dans le navigateur

En développement, `window.__crash.session` donne accès à la partie en cours : `__crash.session.avancer(20)` fait avancer la simulation de 20 s indépendamment de la cadence d'affichage (utile quand le panneau du navigateur est caché), `__crash.session.auto = true` (ou F2) met un pilote automatique, et `__crash.session.partie.chaleur = 200` donne directement six étoiles.
