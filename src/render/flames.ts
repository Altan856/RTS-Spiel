/** Züngelnde Flammen als Bildflächen zur Kamera. Form und Farbe berechnet der Shader, jede Flamme hat ihren eigenen Takt. */
import * as THREE from 'three';
import { FLAMES } from '../data/animation';
import { CAMERA_PITCH } from '../data/light';
import { InstanceBatch } from './instances';

interface Flame { x: number; y: number; z: number; width: number; height: number; seed: number; strength: number }

/** Flammen lodern senkrecht, lehnen sich aber etwas zur Kamera, damit sie von oben nicht zu flach wirken. */
const LEAN = CAMERA_PITCH * 0.55;
const UP = new THREE.Vector3(0, Math.cos(LEAN), -Math.sin(LEAN));
const FRONT = new THREE.Vector3(0, Math.sin(LEAN), Math.cos(LEAN));
const across = new THREE.Vector3();
const upward = new THREE.Vector3();
const matrix = new THREE.Matrix4();

export class Flames {
  private readonly list: Flame[] = [];
  private readonly batch: InstanceBatch;
  private readonly material: THREE.ShaderMaterial;

  constructor(scene: THREE.Scene) {
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      // Leuchtet und verdeckt zugleich ein wenig, so bleibt Feuer auch vor hellem Sand kräftig
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { time: { value: 0 } },
      vertexShader: `
        attribute vec3 iFlame;
        varying vec2 vUv;
        varying vec3 vFlame;
        void main() {
          vUv = uv;
          vFlame = iFlame;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        uniform float time;
        varying vec2 vUv;
        varying vec3 vFlame;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3. - 2. * f);
          return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
        }
        float layers(vec2 p) {
          return noise(p) * .53 + noise(p * 2.1 + 3.7) * .29 + noise(p * 4.4 + 9.1) * .18;
        }
        void main() {
          float seed = vFlame.x, power = vFlame.y;
          float t = time * (1.25 + fract(seed * 7.3) * .5) + seed * 17.;
          float y = vUv.y;
          float x = (vUv.x - .5) * 2.;
          // Wehen im Ganzen, dann verwirbelt, oben stärker
          x += sin(t * 1.7 + seed * 9. + y * 2.6) * .12 * y;
          float sway = layers(vec2(x * 1.5 + seed * 7., y * 1.6 - t * 1.2));
          float u = x + (sway - .5) * 1.1 * y;
          float body = layers(vec2(u * 4.2 + seed * 3. + 9., y * 1.9 - t * 1.9));
          float fine = layers(vec2(u * 8. + seed * 5., y * 3.6 - t * 3.1));
          // Zungen: schmale Spitzen verschiedener Höhe
          float tip = noise(vec2(u * 3.1 + seed * 11., t * .8));
          float tip2 = noise(vec2(u * 7.3 + seed * 4., t * 1.3 + 5.));
          float top = (.12 + .62 * pow(tip, 1.4) + .28 * tip2 * tip) * (1. - .75 * pow(min(1., abs(x)), 2.2)) * 1.25;
          float k = y / max(.06, top);
          float side = 1. - smoothstep(.5, 1., abs(x) * (1. + .12 * cos(y * 9. + seed * 5.)));
          float heat = side * (1. - smoothstep(.25, 1.05, k)) * (.98 - .5 * k) * (.42 + .95 * body) - (1. - fine) * .26 * smoothstep(.1, .8, k);
          heat = clamp(heat * 1.05, 0., 1.05) * smoothstep(.0, .2, y - .13 * noise(vec2(x * 5. + seed * 8., t * .7)) - .06 * x * x) * (.35 + .65 * power);
          float a = smoothstep(.03, .26, heat) * min(1., power * 1.8);
          if (a < .01) discard;
          // Glut: dunkelrot am Rand, sattes Orange, nur im Kern gelb
          vec3 c = vec3(1.75 * heat, 1.47 * heat * heat * heat, .5 * pow(heat, 6.)) * 1.02 + vec3(.2, .02, 0.) * a;
          gl_FragColor = vec4(c * a, a * .7);
        }`,
    });
    const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    this.batch = new InstanceBatch(scene, quad, this.material, { attributes: { iFlame: 3 }, renderOrder: 7 }, 32, FLAMES.most);
  }

  /** Obergrenze der Grafikstufe. */
  most: number = FLAMES.most;

  /** Eine Flamme für dieses Bild. `seed` bleibt für dieselbe Stelle gleich, sonst flackert sie wild. */
  add(x: number, y: number, z: number, width: number, height: number, seed: number, strength = 1): void {
    if (strength > 0.03 && this.list.length < this.most) this.list.push({ x, y, z, width, height, seed, strength });
  }

  /**
   * Brennende Fläche: feste Stellen im Kreis, außen kleiner. `grown` 0 bis 1 lässt sie von innen nach außen auflodern,
   * `left` 0 bis 1 lässt sie am Ende verlöschen.
   */
  field(x: number, z: number, radius: number, seed: number, grown: number, left: number, ground: (x: number, z: number) => number, share = 1): void {
    // Auf niedriger Stufe weniger, dafür größere Flammen
    const thin = Math.sqrt(this.most / FLAMES.most);
    const count = Math.round(radius * FLAMES.perRadius * share * thin);
    for (let i = 0; i < count; i++) {
      const k = (i + 0.5) / count;
      if (Math.sqrt(k) > grown * 1.15) continue;
      const a = i * 2.399 + seed * 6.3;
      const r = Math.sqrt(k) * radius * 0.94;
      const own = ((seed * 131 + i * 0.6180339) % 1 + 1) % 1;
      // Manche Stellen brennen früher aus
      const strength = Math.min(1, left * (1.4 + own * 2.4));
      const size = (FLAMES.size / Math.sqrt(thin)) * (0.65 + own * 0.75) * (1.25 - k * 0.7) * (0.55 + 0.45 * strength);
      const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
      this.add(px, ground(px, pz) - 0.1, pz, size * 1.9, size * (1.7 + own * 0.9), own + i * 0.37, strength);
    }
  }

  clear(): void {
    this.list.length = 0;
  }

  update(time: number): void {
    this.material.uniforms.time!.value = time % 1000;
    // Hinten zuerst
    this.list.sort((p, q) => p.z - q.z);
    this.batch.begin();
    for (const f of this.list) {
      across.set(f.width, 0, 0);
      upward.copy(UP).multiplyScalar(f.height);
      matrix.makeBasis(across, upward, FRONT).setPosition(f.x, f.y, f.z);
      this.batch.push(matrix, f.seed % 10, f.strength, f.height / Math.max(0.2, f.width));
    }
    this.batch.end();
    this.list.length = 0;
  }
}
