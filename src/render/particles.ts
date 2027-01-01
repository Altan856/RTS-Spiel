/** Rauch, Staub und Feuer als kleine Bilder, die immer zur Kamera zeigen. */
import * as THREE from 'three';
import { fbm } from '../map/terrain';
import { lerp, smoothstep } from '../core/math';

interface Particle {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; age: number;
  size0: number; size1: number;
  r: number; g: number; b: number; alpha: number;
  gravity: number;
  sprite: number; angle: number; spin: number;
}

/** Bilder in der Textur: weicher Punkt, zwei Rauchballen, Stichflamme. */
export const SPRITE = { soft: 0, puff: 1, puff2: 2, flash: 3 } as const;

export interface ParticleOptions {
  sprite?: number;
  gravity?: number;
}

export type Rgba = readonly [r: number, g: number, b: number, alpha: number];

/** Größte Gesamtfläche aller Teilchen eines Systems in Quadrateinheiten. */
const MAX_AREA = 10000;

export class Particles {
  private area = 0;
  private readonly list: Particle[] = [];
  private readonly geometry = new THREE.BufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly position: THREE.BufferAttribute;
  private readonly color: THREE.BufferAttribute;
  private readonly size: THREE.BufferAttribute;

  /** `shaded`: Rauch bekommt eine helle Sonnenseite. */
  /** Rauch und Staub leuchten nicht selbst, nachts sind sie dunkel. */
  setDaylight(color: THREE.Color): void {
    this.material.uniforms.daylight!.value.copy(color);
  }

  constructor(scene: THREE.Scene, private readonly max: number, blending: THREE.Blending, shaded: boolean) {
    const attribute = (name: string, itemSize: number): THREE.BufferAttribute => {
      const a = new THREE.BufferAttribute(new Float32Array(max * itemSize), itemSize).setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(name, a);
      return a;
    };
    this.position = attribute('position', 3);
    this.color = attribute('particleColor', 4);
    // Größe, Bildnummer, Drehwinkel
    this.size = attribute('look', 3);
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending,
      uniforms: { daylight: { value: new THREE.Color(1, 1, 1) }, pointScale: { value: 600 }, sprites: { value: spriteTexture() } },
      vertexShader: `
        attribute vec4 particleColor;
        attribute vec3 look;
        varying vec4 vColor;
        varying vec3 vTurn;
        uniform float pointScale;
        void main() {
          vColor = particleColor;
          vTurn = vec3(look.y, cos(look.z), sin(look.z));
          vec4 p = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * p;
          gl_PointSize = look.x * pointScale / -p.z;
        }`,
      fragmentShader: `
        uniform vec3 daylight;
        uniform sampler2D sprites;
        varying vec4 vColor;
        varying vec3 vTurn;
        void main() {
          vec2 q = gl_PointCoord - .5;
          vec2 r = mat2(vTurn.y, vTurn.z, -vTurn.z, vTurn.y) * q;
          if (max(abs(r.x), abs(r.y)) > .5) discard;
          vec4 s = texture2D(sprites, vec2((r.x + .5 + floor(vTurn.x + .5)) / 4., r.y + .5));
          float a = s.r * vColor.a;
          if (a < .008) discard;
          vec3 c = pow(vColor.rgb, vec3(2.2));
          ${shaded ? `// Die Wölbung steht im Bild, die Sonne kommt von links oben.
          vec2 n = mat2(vTurn.y, -vTurn.z, vTurn.z, vTurn.y) * (s.gb * 2. - 1.);
          float sun = clamp(.42 + dot(n, vec2(-.5, -.62)) + dot(q, vec2(-.35, -.6)), 0., 1.3);
          c *= mix(vec3(.34, .4, .5), vec3(1.75, 1.6, 1.38), sun);` : 'c *= 2.6 + a * 2.2;'}
          gl_FragColor = vec4(c * daylight, a);
        }`,
    });
    const points = new THREE.Points(this.geometry, this.material);
    points.frustumCulled = false;
    points.renderOrder = 5;
    scene.add(points);
  }

  add(
    x: number, y: number, z: number, vx: number, vy: number, vz: number,
    life: number, size0: number, size1: number, [r, g, b, alpha]: Rgba, o: ParticleOptions = {},
  ): void {
    // Große, durchsichtige Bilder übereinander sind teuer, deshalb ist auch die Gesamtfläche begrenzt.
    if (this.list.length < this.max && this.area < MAX_AREA) {
      const sprite = o.sprite ?? (Math.random() < 0.5 ? SPRITE.puff : SPRITE.puff2);
      const angle = Math.random() * 6.28;
      const spin = (Math.random() - 0.5) * 1.2;
      this.list.push({ x, y, z, vx, vy, vz, life, age: 0, size0, size1, r, g, b, alpha, gravity: o.gravity ?? 0, sprite, angle, spin });
    }
  }

  /** Anteil der freien Plätze. Unwichtige Teilchen entfallen, wenn es eng wird. */
  get room(): number {
    return 1 - Math.max(this.list.length / this.max, this.area / MAX_AREA);
  }

  clear(): void {
    this.list.length = 0;
  }

  update(dt: number, pointScale: number): void {
    this.material.uniforms.pointScale!.value = pointScale;
    const drag = Math.max(0, 1 - 1.6 * dt);
    let n = 0;
    this.area = 0;
    for (const p of this.list) {
      p.age += dt;
      if (p.age >= p.life) continue;
      const k = p.age / p.life;
      p.vx *= drag;
      p.vz *= drag;
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      this.position.setXYZ(n, p.x, p.y, p.z);
      this.color.setXYZW(n, p.r, p.g, p.b, p.alpha * (1 - k) * Math.min(1, k * 8 + 0.3));
      this.size.setXYZ(n, lerp(p.size0, p.size1, Math.sqrt(k)), p.sprite, p.angle + p.spin * p.age);
      this.area += p.size1 * p.size1;
      this.list[n++] = p;
    }
    this.list.length = n;
    this.geometry.setDrawRange(0, n);
    if (!n) return;
    for (const a of [this.position, this.color, this.size]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

let cachedSprites: THREE.DataTexture | null = null;

/** Vier Bilder nebeneinander, einmal berechnet. */
export function spriteTexture(): THREE.DataTexture {
  if (cachedSprites) return cachedSprites;
  const size = 128;
  const data = new Uint8Array(size * 4 * size * 4);
  for (let tile = 0; tile < 4; tile++) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = ((x + 0.5) / size) * 2 - 1;
        const v = ((y + 0.5) / size) * 2 - 1;
        const r = Math.hypot(u, v);
        let a = smoothstep(1, 0.15, r);
        let [nx, ny] = [u, v];
        if (tile === SPRITE.puff || tile === SPRITE.puff2) {
          // Ballen mit ausgefranstem Rand und dunkleren Falten
          const cloud = (p: number, q: number): number => fbm(p * 2.4 + tile * 17, q * 2.4 + 5) + 0.45 * fbm(p * 6 + 3, q * 6 + tile * 9) + 0.12 * fbm(p * 11 + tile, q * 11);
          const n = cloud(u, v);
          // Wölbung aus dem Gefälle der Falten und der Kugelform
          nx = u * 0.75 - (cloud(u + 0.05, v) - n) * 3.6;
          ny = v * 0.75 - (cloud(u, v + 0.05) - n) * 3.6;
          a = smoothstep(0.95, 0.35, r + n * 0.42) * smoothstep(1, 0.8, r) * (0.72 + 0.5 * n);
        } else if (tile === SPRITE.flash) {
          const angle = Math.atan2(v, u);
          const spikes = Math.abs(Math.cos(angle * 2.5 + 0.4)) ** 5 * 0.55 + Math.abs(Math.cos(angle * 1.5 + 2)) ** 9 * 0.35;
          a = smoothstep(0.32 + spikes, 0.02, r) + smoothstep(0.4, 0, r) * 0.7;
        }
        const pack = (k: number): number => Math.min(255, Math.max(0, (k * 0.5 + 0.5) * 255));
        data.set([Math.min(1, Math.max(0, a)) * 255, pack(nx), pack(ny), 255], (y * size * 4 + tile * size + x) * 4);
      }
    }
  }
  cachedSprites = new THREE.DataTexture(data, size * 4, size);
  cachedSprites.minFilter = cachedSprites.magFilter = THREE.LinearFilter;
  cachedSprites.needsUpdate = true;
  return cachedSprites;
}
