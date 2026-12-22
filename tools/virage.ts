// Mesure du rayon de virage à fond et du dérapage, pour chaque voiture du garage.
import { Monde } from '../src/core/monde';
import { avancer, creerVehicule, PAS } from '../src/core/physique';
import { ORDRE_VOITURES, VOITURES } from '../src/core/vehicules';

const m = { surHerbe: () => false } as unknown as Monde;
for (const id of ORDRE_VOITURES) {
  const v = creerVehicule(1, 'joueur', VOITURES[id], 1e5, 1e5, 0);
  for (let i = 0; i < 600; i++) avancer(v, { gaz: 1, frein: 0, direction: 0 }, m, PAS);
  const vit = Math.hypot(v.vx, v.vz);
  // quart de tour à fond
  let t = 0;
  const x0 = v.x, z0 = v.z;
  while (v.cap < Math.PI / 2 && t < 5) { avancer(v, { gaz: 1, frein: 0, direction: 1 }, m, PAS); t += PAS; }
  console.log(`${id.padEnd(9)} ${(vit * 3.6).toFixed(0)} km/h  quart de tour en ${t.toFixed(2)} s, déport ${(v.x - x0).toFixed(1)} m × ${(v.z - z0).toFixed(1)} m, vitesse ${(Math.hypot(v.vx, v.vz) * 3.6).toFixed(0)} km/h`);
}
