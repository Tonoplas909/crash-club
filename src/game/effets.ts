import * as THREE from 'three';
import { TRAINEES, type TraineeId } from '../core/skins';

/**
 * Effets : particules (fumée, feu, étincelles, eau, éclats), débris du mobilier, traces de pneus et éclairs
 * des explosions. Les particules sont des cubes dans deux InstancedMesh (éclairés pour la fumée et les éclats,
 * lumineux pour le feu) : deux appels de dessin pour tout.
 */

interface Particule {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  rx: number; ry: number; vr: number;
  age: number; vie: number;
  taille: number; croissance: number;
  gravite: number;
  couleur: THREE.Color;
  rebond: boolean;
}

class Nuage {
  mesh: THREE.InstancedMesh;
  private ps: Particule[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();

  constructor(mat: THREE.Material, private capacite: number, ombre: boolean) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, capacite);
    this.mesh.castShadow = ombre;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.setColorAt(0, new THREE.Color());
  }

  ajouter(p: Particule): void {
    if (this.ps.length >= this.capacite) this.ps.shift();
    this.ps.push(p);
  }

  maj(dt: number): void {
    let n = 0;
    const garde: Particule[] = [];
    for (const p of this.ps) {
      p.age += dt;
      if (p.age >= p.vie) continue;
      p.vy -= p.gravite * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const fr = Math.exp(-1.2 * dt);
      p.vx *= fr; p.vz *= fr;
      if (p.y < 0.1 && p.rebond) {
        p.y = 0.1;
        p.vy = Math.abs(p.vy) * 0.3;
        p.vx *= 0.6; p.vz *= 0.6; p.vr *= 0.6;
      }
      p.rx += p.vr * dt; p.ry += p.vr * 0.7 * dt;
      const k = p.age / p.vie;
      const taille = Math.max(0.001, (p.taille + p.croissance * p.age) * (k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1));
      this.e.set(p.rx, p.ry, 0);
      this.q.setFromEuler(this.e);
      this.p.set(p.x, p.y, p.z);
      this.s.set(taille, taille, taille);
      this.m.compose(this.p, this.q, this.s);
      this.mesh.setMatrixAt(n, this.m);
      this.mesh.setColorAt(n, p.couleur);
      n++;
      garde.push(p);
    }
    this.ps = garde;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  vider(): void {
    this.ps = [];
    this.mesh.count = 0;
  }
}

interface Debris {
  mesh: THREE.Mesh;
  vx: number; vy: number; vz: number;
  vr: THREE.Vector3;
  age: number;
  pose: boolean;
}

interface Jet {
  x: number; z: number; t: number;
}

const r = (a: number, b: number) => a + Math.random() * (b - a);

export class Effets {
  groupe = new THREE.Group();
  private fumee: Nuage;
  private feu: Nuage;
  private debris: Debris[] = [];
  private jets: Jet[] = [];
  private ondes: { mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; t: number; portee: number }[] = [];
  private traces: THREE.InstancedMesh;
  private traceIndex = 0;
  private flashs: THREE.PointLight[] = [];
  private mats = new Map<number, THREE.MeshStandardMaterial>();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();

  constructor() {
    this.fumee = new Nuage(new THREE.MeshLambertMaterial({ color: 0xffffff }), 1400, false);
    this.feu = new Nuage(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 900, false);
    this.groupe.add(this.fumee.mesh, this.feu.mesh);
    const geoTrace = new THREE.PlaneGeometry(0.3, 1);
    geoTrace.rotateX(-Math.PI / 2);
    this.traces = new THREE.InstancedMesh(
      geoTrace,
      new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      2400,
    );
    this.traces.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < 2400; i++) this.traces.setMatrixAt(i, zero);
    this.groupe.add(this.traces);
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffa040, 0, 40, 1.6);
      this.flashs.push(l);
      this.groupe.add(l);
    }
  }

  /** Bout de trace de pneu entre deux points. */
  trace(x0: number, z0: number, x1: number, z1: number, y = 0.03): void {
    const L = Math.hypot(x1 - x0, z1 - z0);
    if (L < 0.05 || L > 4) return;
    this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(x1 - x0, z1 - z0));
    this.m.compose(new THREE.Vector3((x0 + x1) / 2, y, (z0 + z1) / 2), this.q, new THREE.Vector3(1, 1, L));
    this.traces.setMatrixAt(this.traceIndex, this.m);
    this.traceIndex = (this.traceIndex + 1) % 2400;
    this.traces.instanceMatrix.needsUpdate = true;
  }

  fumer(x: number, y: number, z: number, noire: number, force = 1): void {
    const g = 0.55 - noire * 0.45 + Math.random() * 0.12;
    this.fumee.ajouter({
      x: x + r(-0.3, 0.3), y, z: z + r(-0.3, 0.3), vx: r(-0.5, 0.5), vy: r(1.5, 3) * force, vz: r(-0.5, 0.5),
      rx: r(0, 3), ry: r(0, 3), vr: r(-2, 2), age: 0, vie: r(1.2, 2.2), taille: r(0.35, 0.6), croissance: 0.9, gravite: -0.3,
      couleur: new THREE.Color(g, g, g * 1.02), rebond: false,
    });
  }

  bruler(x: number, y: number, z: number): void {
    const c = new THREE.Color().setHSL(r(0.02, 0.12), 1, r(0.5, 0.62));
    this.feu.ajouter({
      x: x + r(-0.5, 0.5), y, z: z + r(-0.5, 0.5), vx: r(-0.4, 0.4), vy: r(2, 4), vz: r(-0.4, 0.4),
      rx: r(0, 3), ry: r(0, 3), vr: r(-3, 3), age: 0, vie: r(0.35, 0.7), taille: r(0.4, 0.8), croissance: -0.3, gravite: -1,
      couleur: c, rebond: false,
    });
  }

  etincelles(x: number, z: number, n: number, vx = 0, vz = 0): void {
    for (let i = 0; i < n; i++) {
      this.feu.ajouter({
        x, y: r(0.3, 0.9), z, vx: vx * 0.3 + r(-6, 6), vy: r(2, 6), vz: vz * 0.3 + r(-6, 6),
        rx: 0, ry: 0, vr: 0, age: 0, vie: r(0.2, 0.45), taille: r(0.08, 0.16), croissance: 0, gravite: 18,
        couleur: new THREE.Color().setHSL(r(0.1, 0.15), 1, 0.65), rebond: true,
      });
    }
  }

  exploser(x: number, z: number, taille: number, couleur: number): void {
    for (let i = 0; i < 40 * taille; i++) {
      const a = Math.random() * Math.PI * 2, v = r(3, 11) * taille;
      this.feu.ajouter({
        x, y: r(0.5, 1.5), z, vx: Math.cos(a) * v, vy: r(2, 9), vz: Math.sin(a) * v,
        rx: r(0, 3), ry: r(0, 3), vr: r(-4, 4), age: 0, vie: r(0.4, 0.9), taille: r(0.7, 1.6) * taille, croissance: -0.8, gravite: 2,
        couleur: new THREE.Color().setHSL(r(0.02, 0.13), 1, r(0.5, 0.65)), rebond: false,
      });
    }
    for (let i = 0; i < 26 * taille; i++) this.fumer(x + r(-2, 2), r(0.5, 2), z + r(-2, 2), 0.8, 1.6);
    // éclats de carrosserie
    const c = new THREE.Color(couleur);
    for (let i = 0; i < 14 * taille; i++) {
      const a = Math.random() * Math.PI * 2, v = r(4, 12);
      this.fumee.ajouter({
        x, y: 1, z, vx: Math.cos(a) * v, vy: r(5, 12), vz: Math.sin(a) * v,
        rx: r(0, 3), ry: r(0, 3), vr: r(-10, 10), age: 0, vie: r(2.5, 4), taille: r(0.25, 0.55), croissance: 0, gravite: 20,
        couleur: i % 3 ? c : new THREE.Color(0x222222), rebond: true,
      });
    }
    const l = this.flashs.find((f) => f.intensity < 50) ?? this.flashs[0];
    l.position.set(x, 3, z);
    l.intensity = 900 * taille;
  }

  /** Traînée gagnée à la roulette, émise derrière la voiture. `t` : temps, pour l'arc-en-ciel. */
  trainer(id: TraineeId, x: number, z: number, cap: number, largeur: number, t: number): void {
    const c = TRAINEES[id].couleurs;
    const une = (couleur: number, dx: number, o: Partial<Particule>, lumineux: boolean) => (lumineux ? this.feu : this.fumee).ajouter({
      x: x + Math.cos(cap) * dx, y: 0.5, z: z - Math.sin(cap) * dx, vx: r(-0.6, 0.6), vy: r(0.6, 1.6), vz: r(-0.6, 0.6),
      rx: r(0, 3), ry: r(0, 3), vr: r(-3, 3), age: 0, vie: r(0.8, 1.3), taille: r(0.3, 0.55), croissance: 0.7, gravite: -0.2,
      couleur: new THREE.Color(couleur), rebond: false, ...o,
    });
    const hasard = c[Math.floor(Math.random() * c.length)], cote = r(-0.4, 0.4) * largeur;
    switch (id) {
      case 'rose': case 'bleue': une(hasard, cote, {}, false); break;
      case 'bulles': une(hasard, cote, { vy: r(1.5, 3.5), taille: r(0.15, 0.45), croissance: 0.1, gravite: -0.8, vr: 0 }, true); break;
      case 'confettis': une(hasard, cote, { vx: r(-3, 3), vz: r(-3, 3), vy: r(3, 7), taille: r(0.14, 0.24), croissance: 0, gravite: 9, vr: r(-12, 12), vie: r(1, 1.8), rebond: true }, true); break;
      case 'feuilles': une(hasard, cote, { vx: r(-2, 2), vz: r(-2, 2), vy: r(1, 4), taille: r(0.2, 0.34), croissance: 0, gravite: 4, vr: r(-6, 6), vie: r(1.4, 2.4), rebond: true }, false); break;
      case 'flammes': une(hasard, cote, { taille: r(0.4, 0.8), croissance: -0.6, vie: r(0.35, 0.65), gravite: -2 }, true); break;
      case 'etincelles': une(hasard, cote, { vx: r(-5, 5), vz: r(-5, 5), vy: r(2, 5), taille: r(0.08, 0.17), croissance: 0, gravite: 14, vie: r(0.35, 0.7), rebond: true }, true); break;
      case 'arcenciel':
        // six bandes côte à côte, qui restent posées au sol
        c.forEach((k, i) => une(k, ((i - 2.5) / 6) * largeur * 1.1, { vx: 0, vz: 0, vy: 0, y: 0.18 + Math.sin(t * 9) * 0.03, taille: largeur * 0.2, croissance: 0, gravite: 0, vr: 0, rx: 0, ry: cap, vie: 0.9 }, true));
        break;
    }
  }

  /** Flammes de la nitro. */
  nitro(x: number, z: number, cap: number): void {
    const v = r(4, 9);
    this.feu.ajouter({
      x: x + r(-0.3, 0.3), y: 0.5, z: z + r(-0.3, 0.3), vx: -Math.sin(cap) * v, vy: r(0, 1), vz: -Math.cos(cap) * v,
      rx: r(0, 3), ry: r(0, 3), vr: 0, age: 0, vie: r(0.15, 0.35), taille: r(0.4, 0.8), croissance: -1.4, gravite: 0,
      couleur: new THREE.Color().setHSL(Math.random() < 0.3 ? 0.55 : r(0.05, 0.12), 1, 0.6), rebond: false,
    });
  }

  /** Éclats dorés qui filent de (x, z) vers (vx, vz) : pièces attirées, fourgon de la banque. */
  dorer(x: number, z: number, versX: number, versZ: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const vie = r(0.25, 0.4);
      this.feu.ajouter({
        x: x + r(-0.4, 0.4), y: r(0.8, 1.4), z: z + r(-0.4, 0.4), vx: ((versX - x) / vie) * 1.15 + r(-2, 2), vy: r(1, 4), vz: ((versZ - z) / vie) * 1.15 + r(-2, 2),
        rx: r(0, 3), ry: r(0, 3), vr: r(-8, 8), age: 0, vie, taille: r(0.2, 0.35), croissance: 0, gravite: 8,
        couleur: new THREE.Color(i % 3 ? 0xffc62e : 0xffe27a), rebond: false,
      });
    }
  }

  /** Onde circulaire au sol (impulsion). */
  onde(x: number, z: number, portee: number, couleur: number): void {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 64), new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.6, z);
    this.groupe.add(mesh);
    this.ondes.push({ mesh, t: 0, portee });
  }

  /** Bouche d'incendie arrachée : un geyser pendant quelques secondes. */
  geyser(x: number, z: number): void {
    this.jets.push({ x, z, t: 0 });
  }

  /** Mobilier projeté : un débris physique qui retombe et reste un moment au sol. */
  projeter(geo: THREE.BufferGeometry, mat: THREE.MeshStandardMaterial, x: number, z: number, cap: number, vx: number, vz: number, couleur?: number, legere = true): void {
    let materiau = mat;
    if (couleur !== undefined) {
      materiau = this.mats.get(couleur) ?? mat.clone();
      materiau.color.setHex(couleur);
      this.mats.set(couleur, materiau);
    }
    const mesh = new THREE.Mesh(geo, materiau);
    mesh.position.set(x, 0.15, z);
    mesh.rotation.y = cap;
    mesh.castShadow = true;
    this.groupe.add(mesh);
    const v = Math.hypot(vx, vz);
    const f = legere ? 1 : 0.5;
    this.debris.push({
      mesh, vx: vx * f + r(-1.5, 1.5), vy: Math.min(14, 3 + v * 0.35) * f, vz: vz * f + r(-1.5, 1.5),
      vr: new THREE.Vector3(r(-1, 1), r(-1, 1), r(-1, 1)).multiplyScalar(4 + v * 0.3), age: 0, pose: false,
    });
    if (this.debris.length > 90) this.retirerDebris(this.debris.shift()!);
  }

  private retirerDebris(d: Debris): void {
    this.groupe.remove(d.mesh);
  }

  maj(dt: number): void {
    this.fumee.maj(dt);
    this.feu.maj(dt);
    for (const l of this.flashs) l.intensity *= Math.exp(-dt * 9);
    // débris
    const garde: Debris[] = [];
    for (const d of this.debris) {
      d.age += dt;
      if (d.age > 9) { this.retirerDebris(d); continue; }
      if (!d.pose) {
        d.vy -= 22 * dt;
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt;
        d.mesh.position.z += d.vz * dt;
        d.mesh.rotation.x += d.vr.x * dt;
        d.mesh.rotation.y += d.vr.y * dt;
        d.mesh.rotation.z += d.vr.z * dt;
        if (d.mesh.position.y < 0.1) {
          d.mesh.position.y = 0.1;
          d.vy = -d.vy * 0.25;
          d.vx *= 0.5; d.vz *= 0.5;
          d.vr.multiplyScalar(0.4);
          if (Math.abs(d.vy) < 1.2 && Math.hypot(d.vx, d.vz) < 1) {
            d.pose = true;
            // couché sur le flanc
            d.mesh.rotation.x = Math.round(d.mesh.rotation.x / (Math.PI / 2)) * (Math.PI / 2);
            d.mesh.rotation.z = Math.round(d.mesh.rotation.z / (Math.PI / 2)) * (Math.PI / 2);
            d.mesh.position.y = 0.2;
          }
        }
      }
      if (d.age > 7.5) d.mesh.scale.setScalar(Math.max(0.01, (9 - d.age) / 1.5));
      garde.push(d);
    }
    this.debris = garde;
    this.ondes = this.ondes.filter((o) => {
      o.t += dt / 0.6;
      const k = 1 - (1 - Math.min(1, o.t)) ** 2;
      o.mesh.scale.setScalar(Math.max(0.01, k * o.portee));
      o.mesh.material.opacity = 0.8 * (1 - k);
      if (o.t < 1) return true;
      this.groupe.remove(o.mesh);
      o.mesh.geometry.dispose();
      o.mesh.material.dispose();
      return false;
    });
    // geysers
    this.jets = this.jets.filter((j) => {
      j.t += dt;
      for (let i = 0; i < 3; i++) {
        this.feu.ajouter({
          x: j.x + r(-0.15, 0.15), y: 0.6, z: j.z + r(-0.15, 0.15), vx: r(-1, 1), vy: r(9, 13), vz: r(-1, 1),
          rx: 0, ry: 0, vr: 0, age: 0, vie: r(0.8, 1.2), taille: r(0.15, 0.3), croissance: 0.3, gravite: 14,
          couleur: new THREE.Color().setHSL(0.56, 0.7, r(0.65, 0.85)), rebond: false,
        });
      }
      return j.t < 6;
    });
  }

  vider(): void {
    this.fumee.vider();
    this.feu.vider();
    for (const d of this.debris) this.retirerDebris(d);
    this.debris = [];
    this.jets = [];
  }
}
