/** Rauch und Feuer als weiche Punkte. */
import * as THREE from 'three';
import { lerp } from '../core/math';

interface Particle {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; age: number;
  size0: number; size1: number;
  r: number; g: number; b: number; alpha: number;
}

export type Rgba = readonly [r: number, g: number, b: number, alpha: number];

export class Particles {
  private readonly list: Particle[] = [];
  private readonly geometry = new THREE.BufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly position: THREE.BufferAttribute;
  private readonly color: THREE.BufferAttribute;
  private readonly size: THREE.BufferAttribute;

  constructor(scene: THREE.Scene, private readonly max: number, blending: THREE.Blending) {
    const attribute = (name: string, itemSize: number): THREE.BufferAttribute => {
      const a = new THREE.BufferAttribute(new Float32Array(max * itemSize), itemSize).setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(name, a);
      return a;
    };
    this.position = attribute('position', 3);
    this.color = attribute('particleColor', 4);
    this.size = attribute('size', 1);
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending,
      uniforms: { pointScale: { value: 600 } },
      vertexShader: `
        attribute vec4 particleColor;
        attribute float size;
        varying vec4 vColor;
        uniform float pointScale;
        void main() {
          vColor = particleColor;
          vec4 p = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * p;
          gl_PointSize = size * pointScale / -p.z;
        }`,
      fragmentShader: `
        varying vec4 vColor;
        void main() {
          float a = smoothstep(1., .15, length(gl_PointCoord - .5) * 2.);
          if (a < .01) discard;
          gl_FragColor = vec4(vColor.rgb, vColor.a * a);
        }`,
    });
    const points = new THREE.Points(this.geometry, this.material);
    points.frustumCulled = false;
    points.renderOrder = 5;
    scene.add(points);
  }

  add(
    x: number, y: number, z: number, vx: number, vy: number, vz: number,
    life: number, size0: number, size1: number, [r, g, b, alpha]: Rgba,
  ): void {
    if (this.list.length < this.max) {
      this.list.push({ x, y, z, vx, vy, vz, life, age: 0, size0, size1, r, g, b, alpha });
    }
  }

  clear(): void {
    this.list.length = 0;
  }

  update(dt: number, pointScale: number): void {
    this.material.uniforms.pointScale!.value = pointScale;
    const drag = Math.max(0, 1 - 1.6 * dt);
    let n = 0;
    for (const p of this.list) {
      p.age += dt;
      if (p.age >= p.life) continue;
      const k = p.age / p.life;
      p.vx *= drag;
      p.vz *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      this.position.setXYZ(n, p.x, p.y, p.z);
      this.color.setXYZW(n, p.r, p.g, p.b, p.alpha * (1 - k) * Math.min(1, k * 8 + 0.3));
      this.size.setX(n, lerp(p.size0, p.size1, Math.sqrt(k)));
      this.list[n++] = p;
    }
    this.list.length = n;
    this.geometry.setDrawRange(0, n);
    if (!n) return;
    this.position.needsUpdate = this.color.needsUpdate = this.size.needsUpdate = true;
  }
}
