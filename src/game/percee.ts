import * as THREE from 'three';

/**
 * Rond transparent dans les bâtiments qui cachent la voiture. Le shader retire les points situés entre la caméra
 * et la voiture : tout au centre, puis de moins en moins vers le bord, en trame de points (pas de vraie
 * transparence, donc aucun tri à faire). Un liseré lumineux suit le bord.
 */

/** rayon du rond autour de la voiture, en mètres */
const RAYON = 11;

export class Percee {
  private uniforms = {
    uCentre: { value: new THREE.Vector2() },
    uRayon: { value: 0 },
    uDistance: { value: 0 },
    uForce: { value: 0 },
    uLisere: { value: new THREE.Color(0xff4d8d) },
  };
  private ouverture = 0;
  private maintien = 0;
  private p = new THREE.Vector3();
  private taille = new THREE.Vector2();

  /** Rend un matériau perçable (les ombres portées ne changent pas). */
  equiper(mat: THREE.MeshStandardMaterial): void {
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
uniform vec2 uCentre;
uniform float uRayon;
uniform float uDistance;
uniform float uForce;
uniform vec3 uLisere;
float trame2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float trame8(vec2 a) { return (trame2(a * 0.25) * 0.25 + trame2(a * 0.5)) * 0.25 + trame2(a); }`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
float bord = 9.0;
if (uForce > 0.001 && vViewPosition.z < uDistance) {
  bord = distance(gl_FragCoord.xy, uCentre) / uRayon;
  if (1.0 - smoothstep(0.62, 1.0, bord) > trame8(gl_FragCoord.xy) + 0.008) discard;
}`)
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
gl_FragColor.rgb += uLisere * uForce * (exp(-pow((bord - 0.98) * 40.0, 2.0)) * 1.1 + exp(-pow((bord - 0.95) * 8.0, 2.0)) * 0.18);`);
    };
    mat.customProgramCacheKey = () => 'percee';
  }

  /** `cachee` : un bâtiment masque la voiture. Le rond s'ouvre vite et se referme en douceur. */
  maj(cachee: boolean, x: number, y: number, z: number, echelle: number, camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer, t: number, dt: number): void {
    // tenu un instant : pas de clignotement entre deux immeubles
    this.maintien = cachee ? 0.25 : this.maintien - dt;
    const cible = this.maintien > 0 ? 1 : 0;
    this.ouverture += (cible - this.ouverture) * (1 - Math.exp(-dt * (cible ? 9 : 6)));
    if (!cible && this.ouverture < 0.01) this.ouverture = 0;
    const u = this.uniforms;
    u.uForce.value = this.ouverture;
    if (!this.ouverture) return;
    camera.updateMatrixWorld();
    const distance = -this.p.set(x, y, z).applyMatrix4(camera.matrixWorldInverse).z;
    this.p.applyMatrix4(camera.projectionMatrix);
    renderer.getDrawingBufferSize(this.taille);
    u.uCentre.value.set((this.p.x * 0.5 + 0.5) * this.taille.x, (this.p.y * 0.5 + 0.5) * this.taille.y);
    const metre = (this.taille.y * camera.projectionMatrix.elements[5]) / (2 * distance);
    u.uRayon.value = Math.max(1, RAYON * echelle * metre * this.ouverture * (1 + Math.sin(t * 3) * 0.015));
    // ce qui est au niveau de la voiture ou plus loin reste plein
    u.uDistance.value = distance - 1;
  }
}
