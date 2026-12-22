import * as THREE from 'three';

/**
 * Assemblage de géométries à facettes, couleur par sommet : tout un bloc de ville ou tout un véhicule
 * tient ainsi dans une seule géométrie (un seul appel de dessin).
 *
 * Les UV des murs sont en mètres (÷ PAS_FENETRE) pour répéter la texture de fenêtres ; les faces sans
 * fenêtres pointent sur un coin uni de la texture.
 */

export const PAS_FENETRE = 3.2;
const UNI: [number, number] = [0.02, 0.02];

const tmp = new THREE.Color();

export class Maillage {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];

  private sommet(x: number, y: number, z: number, n: THREE.Vector3, u: number, v: number, c: THREE.Color): void {
    this.pos.push(x, y, z);
    this.nor.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.col.push(c.r, c.g, c.b);
  }

  /** Quadrilatère (sommets dans le sens direct vu de l'extérieur). */
  quad(p: [number, number, number][], uv: [number, number][], couleur: number): void {
    const c = tmp.setHex(couleur);
    const a = new THREE.Vector3(...p[0]), b = new THREE.Vector3(...p[1]), d = new THREE.Vector3(...p[3]);
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize();
    for (const i of [0, 1, 2, 0, 2, 3]) this.sommet(p[i][0], p[i][1], p[i][2], n, uv[i][0], uv[i][1], c);
  }

  /** Rectangle horizontal (sol), vu de dessus. */
  sol(x0: number, z0: number, x1: number, z1: number, y: number, couleur: number): void {
    this.quad([[x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]], [UNI, UNI, UNI, UNI], couleur);
  }

  /**
   * Pavé aligné sur les axes, de (x0, y0, z0) à (x1, y1, z1). `fenetres` : UV en mètres sur les côtés.
   * `dessous` : ajoute la face du bas (pièces en l'air).
   */
  pave(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, couleur: number, fenetres = false, haut = couleur, dessous = false): void {
    const f = (a: number, b: number): [number, number] => (fenetres ? [a / PAS_FENETRE, b / PAS_FENETRE] : UNI);
    const w = x1 - x0, d = z1 - z0;
    const ya = fenetres ? 0 : y0, yb = fenetres ? y1 - y0 : y1;
    // côtés
    this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [f(0, ya), f(w, ya), f(w, yb), f(0, yb)], couleur);
    this.quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [f(0, ya), f(w, ya), f(w, yb), f(0, yb)], couleur);
    this.quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [f(0, ya), f(d, ya), f(d, yb), f(0, yb)], couleur);
    this.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [f(0, ya), f(d, ya), f(d, yb), f(0, yb)], couleur);
    // dessus
    this.quad([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], [UNI, UNI, UNI, UNI], haut);
    if (dessous) this.quad([[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]], [UNI, UNI, UNI, UNI], couleur);
  }

  /** Pavé centré (repère d'un objet) : largeur l (x), hauteur h, profondeur p (z), posé en (x, y, z). */
  bloc(l: number, h: number, p: number, x: number, y: number, z: number, couleur: number): void {
    this.pave(x - l / 2, y, z - p / 2, x + l / 2, y + h, z + p / 2, couleur, false, couleur, true);
  }

  /** Ajoute une géométrie three.js quelconque (transformée), d'une seule couleur. */
  geo(g: THREE.BufferGeometry, couleur: number, m?: THREE.Matrix4): void {
    const src = g.index ? g.toNonIndexed() : g;
    if (m) src.applyMatrix4(m);
    src.computeVertexNormals();
    const p = src.getAttribute('position'), n = src.getAttribute('normal');
    const c = tmp.setHex(couleur);
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.uv.push(UNI[0], UNI[1]);
      this.col.push(c.r, c.g, c.b);
    }
  }

  /** Cylindre (ou cône si r1 ≠ r2) vertical posé en (x, y, z). */
  cylindre(r1: number, r2: number, h: number, x: number, y: number, z: number, couleur: number, cotes = 8): void {
    const g = new THREE.CylinderGeometry(r2, r1, h, cotes);
    this.geo(g, couleur, new THREE.Matrix4().makeTranslation(x, y + h / 2, z));
  }

  vide(): boolean {
    return this.pos.length === 0;
  }

  construire(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}

/** Texture de façade : un mur blanc et une fenêtre (teintée ensuite par la couleur du bâtiment). */
export function textureFenetres(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#e4e4e4';
  g.fillRect(0, 58, 64, 6);
  const grad = g.createLinearGradient(10, 14, 54, 50);
  grad.addColorStop(0, '#9fb3c8');
  grad.addColorStop(0.45, '#5b6b80');
  grad.addColorStop(1, '#3c4858');
  g.fillStyle = grad;
  g.fillRect(12, 14, 40, 36);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.fillRect(12, 14, 40, 3);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
