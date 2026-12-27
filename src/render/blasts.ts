/** Explosionen: vorab berechnete Bilderfolgen, die im Spiel als Bildfläche zur Kamera stehen. */
import * as THREE from 'three';
import { CAMERA_PITCH } from '../data/light';
import { InstanceBatch } from './instances';

/** Arten in der Reihenfolge von tools/arena/blast.ts. */
export const BLAST_KINDS = ['feuerball', 'granate', 'pilz', 'oelbrand'] as const;
export type BlastKind = (typeof BLAST_KINDS)[number];
const GRID = 6;
const FRAMES = GRID * GRID;
/** Bildausschnitt und Standpunkt, wie in tools/arena/blastPage.ts. */
const [SPAN, FOOT] = [1.35, 0.28];
const MAX = 48;

interface Blast {
  x: number;
  y: number;
  z: number;
  size: number;
  age: number;
  life: number;
  /** Gespiegelt, damit nicht jede Explosion gleich aussieht. */
  flip: 1 | -1;
  tilt: number;
  kind: number;
}

const UP = new THREE.Vector3(0, Math.cos(CAMERA_PITCH), -Math.sin(CAMERA_PITCH));
const TO_CAMERA = new THREE.Vector3(0, Math.sin(CAMERA_PITCH), Math.cos(CAMERA_PITCH));
const matrix = new THREE.Matrix4();
const turn = new THREE.Matrix4();
const across = new THREE.Vector3();
const upward = new THREE.Vector3();

export class Blasts {
  private readonly list: Blast[] = [];
  private readonly batch: InstanceBatch;

  constructor(scene: THREE.Scene, texture: THREE.Texture) {
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      // Rauch verdeckt, Feuer leuchtet: beides steckt in der mit der Deckkraft verrechneten Farbe.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      side: THREE.DoubleSide,
      uniforms: { frames: { value: texture } },
      vertexShader: `
        attribute vec2 iFrame;
        varying vec2 vUv;
        varying vec2 vFrame;
        void main() {
          vUv = uv;
          vFrame = iFrame;
          vec4 p = instanceMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * modelViewMatrix * p;
        }`,
      fragmentShader: `
        uniform sampler2D frames;
        varying vec2 vUv;
        varying vec2 vFrame;
        float dots(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        float grain(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3. - 2. * f);
          return mix(mix(dots(i), dots(i + vec2(1., 0.)), f.x), mix(dots(i + vec2(0., 1.)), dots(i + vec2(1., 1.)), f.x), f.y);
        }
        vec4 frameAt(float i) {
          float kind = floor(vFrame.y + .5);
          vec2 cell = vec2(mod(i, ${GRID}.), floor(i / ${GRID}.)) + ${GRID}. * vec2(mod(kind, 2.), floor(kind / 2.));
          return texture2D(frames, (cell + vec2(vUv.x, 1. - vUv.y)) / ${GRID * 2}.);
        }
        void main() {
          float i = floor(vFrame.x);
          vec4 s = mix(frameAt(i), frameAt(min(i + 1., ${FRAMES - 1}.)), fract(vFrame.x));
          if (s.a < .004) discard;
          vec3 c = pow(s.rgb, vec3(2.2)) * 3.;
          // Der Kern glüht weit heller als der Rauch.
          c *= 1. + smoothstep(1.2, 2.6, c.r) * 2.4;
          // Feine Struktur, damit große Bälle nicht verschwimmen: Rauschen wandert mit der Zeit nach oben
          vec2 q = vUv * vec2(9., 9.) + vec2(vFrame.y * 3.7, -vFrame.x * .09);
          float n = grain(q) * .6 + grain(q * 2.3 + 5.) * .4;
          float edge = smoothstep(.0, .55, s.a);
          c *= .72 + n * .62;
          s.a *= mix(smoothstep(.12, .62, n + s.a * .75), 1., edge);
          gl_FragColor = vec4(c * mix(smoothstep(.12, .62, n + s.a), 1., edge), s.a);
        }`,
    });
    const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    this.batch = new InstanceBatch(scene, quad, material, { attributes: { iFrame: 2 }, renderOrder: 6 }, MAX, MAX);
  }

  /** `size`: ungefähre Breite des Feuerballs in Spieleinheiten. */
  add(kind: BlastKind, x: number, y: number, z: number, size: number, life: number): void {
    if (this.list.length >= MAX) this.list.shift();
    this.list.push({ x, y, z, size, age: 0, life, flip: Math.random() < 0.5 ? 1 : -1, tilt: (Math.random() - 0.5) * (kind === 'pilz' ? 0.16 : 0.5), kind: BLAST_KINDS.indexOf(kind) });
  }

  clear(): void {
    this.list.length = 0;
  }

  update(dt: number): void {
    // Hinten zuerst, damit vordere Wolken die hinteren verdecken
    this.list.sort((p, q) => p.z - q.z);
    this.batch.begin();
    let n = 0;
    for (const b of this.list) {
      b.age += dt;
      if (b.age >= b.life) continue;
      const s = b.size * SPAN * 1.25;
      across.set(s * b.flip, 0, 0);
      upward.copy(UP).multiplyScalar(s);
      matrix.makeBasis(across, upward, TO_CAMERA);
      matrix.multiply(turn.makeRotationZ(b.tilt));
      matrix.setPosition(b.x + UP.x, b.y - UP.y * FOOT * s + TO_CAMERA.y * b.size * 0.45, b.z - UP.z * FOOT * s + TO_CAMERA.z * b.size * 0.45);
      this.batch.push(matrix, Math.min(FRAMES - 1.001, (b.age / b.life) * FRAMES), b.kind);
      this.list[n++] = b;
    }
    this.list.length = n;
    this.batch.end();
  }
}
