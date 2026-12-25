/** Feuerbälle: eine vorab berechnete Bilderfolge, die im Spiel als Bildfläche zur Kamera steht. */
import * as THREE from 'three';
import { CAMERA_PITCH } from '../data/light';
import { InstanceBatch } from './instances';

const [COLUMNS, ROWS] = [8, 8];
const FRAMES = COLUMNS * ROWS;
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
        attribute float iFrame;
        varying vec2 vUv;
        varying float vFrame;
        void main() {
          vUv = uv;
          vFrame = iFrame;
          vec4 p = instanceMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * modelViewMatrix * p;
        }`,
      fragmentShader: `
        uniform sampler2D frames;
        varying vec2 vUv;
        varying float vFrame;
        vec4 frameAt(float i) {
          vec2 cell = vec2(mod(i, ${COLUMNS}.), floor(i / ${COLUMNS}.));
          return texture2D(frames, (cell + vec2(vUv.x, 1. - vUv.y)) / vec2(${COLUMNS}., ${ROWS}.));
        }
        void main() {
          float i = floor(vFrame);
          vec4 s = mix(frameAt(i), frameAt(min(i + 1., ${FRAMES - 1}.)), fract(vFrame));
          if (s.a < .004) discard;
          gl_FragColor = vec4(pow(s.rgb, vec3(2.2)) * 3., 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.a = s.a;
        }`,
    });
    const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    this.batch = new InstanceBatch(scene, quad, material, { attributes: { iFrame: 1 }, renderOrder: 6 }, MAX, MAX);
  }

  /** `size`: ungefähre Breite des Feuerballs in Spieleinheiten. */
  add(x: number, y: number, z: number, size: number, life: number): void {
    if (this.list.length >= MAX) this.list.shift();
    this.list.push({ x, y, z, size, age: 0, life, flip: Math.random() < 0.5 ? 1 : -1, tilt: (Math.random() - 0.5) * 0.5 });
  }

  clear(): void {
    this.list.length = 0;
  }

  update(dt: number): void {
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
      this.batch.push(matrix, Math.min(FRAMES - 1.001, (b.age / b.life) * FRAMES));
      this.list[n++] = b;
    }
    this.list.length = n;
    this.batch.end();
  }
}
