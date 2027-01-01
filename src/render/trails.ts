/**
 * Rauchspuren hinter Raketen: durchgehende Bänder, die in der Luft stehen bleiben, breiter werden und langsam verwehen.
 * Jedes Stück wird nur einmal geschrieben, alles Weitere rechnet die Grafikkarte.
 */
import * as THREE from 'three';
import { TRAILS } from '../data/animation';

interface Head { x: number; y: number; z: number; born: number; along: number }

export class Trails {
  private readonly heads = new WeakMap<object, Head>();
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly from: THREE.InstancedBufferAttribute;
  private readonly to: THREE.InstancedBufferAttribute;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly tint: THREE.InstancedBufferAttribute;
  private readonly material: THREE.ShaderMaterial;
  private next = 0;
  private dirty: [number, number] | null = null;
  private time = 0;
  /** Anteil der Lebensdauer nach Grafikstufe. */
  share = 1;

  constructor(scene: THREE.Scene) {
    const n = TRAILS.most;
    const attribute = (name: string): THREE.InstancedBufferAttribute => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(name, a);
      return a;
    };
    // Band quer: −1 bis 1, längs: 0 bis 1
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
    this.geometry.setIndex([0, 1, 2, 2, 1, 3]);
    this.from = attribute('iFrom');
    this.to = attribute('iTo');
    this.look = attribute('iLook');
    this.tint = attribute('iTint');
    // Noch nie geschriebene Stücke liegen weit in der Vergangenheit
    for (let i = 0; i < n; i++) this.from.setW(i, -999), this.to.setW(i, -999);
    this.geometry.instanceCount = n;
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { time: { value: 0 }, daylight: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `
        attribute vec4 iFrom; // Ort und Entstehung des Anfangs
        attribute vec4 iTo;
        attribute vec4 iLook; // Breite am Anfang, Wachstum je Wurzel der Sekunde, Lebensdauer, Weg entlang der Spur
        attribute vec4 iTint;
        uniform float time;
        varying vec2 vUv;
        varying vec4 vTint;
        varying float vAge;
        // Wind und Wirbel: hängt nur von Ort und Alter ab, so bleiben Nachbarstücke verbunden
        vec3 drift(vec3 p, float age) {
          float a = age * .55;
          vec3 w = vec3(sin(p.x * .31 + p.y * .5 + age * .9), .35 * sin(p.z * .4 + age * .7), cos(p.z * .29 + p.y * .37 - age * .8));
          vec3 fine = vec3(sin(p.z * 1.3 + age * 1.6), .5 * sin(p.x * 1.1 - age), cos(p.x * 1.2 + age * 1.4));
          return p + vec3(.42, .3, -.12) * a + w * a * .55 + fine * a * .2;
        }
        void main() {
          float ageA = time - iFrom.w, ageB = time - iTo.w;
          float k = position.y;
          float age = mix(ageA, ageB, k);
          float left = 1. - age / iLook.z;
          vUv = vec2(position.x, iLook.w + k * distance(iFrom.xyz, iTo.xyz));
          vAge = clamp(age / iLook.z, 0., 1.);
          vTint = iTint;
          if (ageA > iLook.z || iFrom.w < -900.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          vec3 a = drift(iFrom.xyz, ageA), b = drift(iTo.xyz, ageB);
          vec4 va = modelViewMatrix * vec4(a, 1.), vb = modelViewMatrix * vec4(b, 1.);
          vec2 dir = vb.xy - va.xy;
          float l = length(dir);
          dir = l > .0001 ? dir / l : vec2(1., 0.);
          vec4 v = mix(va, vb, k);
          float wide = iLook.x + iLook.y * sqrt(max(0., age));
          // An den Enden etwas überlappen, damit in Kurven keine Lücken klaffen
          v.xy += vec2(-dir.y, dir.x) * position.x * wide + dir * (k - .5) * wide * .12;
          vTint.a *= smoothstep(0., .45, left) * (1. - .35 * vAge);
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: `
        uniform vec3 daylight;
        varying vec2 vUv;
        varying vec4 vTint;
        varying float vAge;
        float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3. - 2. * f);
          return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
        }
        void main() {
          float across = vUv.x;
          float n = noise(vec2(across * 1.7 + 4., vUv.y * 1.15)) * .62 + noise(vec2(across * 3.9, vUv.y * 2.9 + 7.)) * .38;
          // Junger Rauch ist ein dichter Strahl, alter zerfranst vom Rand her
          float edge = 1. - smoothstep(.15, 1., abs(across) + (n - .5) * (.35 + vAge * 1.1));
          float a = vTint.a * edge * mix(1., .35 + n * .95, .3 + vAge * .6);
          if (a < .012) discard;
          // Oben Sonne, unten Schatten
          float light = .8 + .2 * (n - .5) * 2. + .14 * (1. - abs(across));
          gl_FragColor = vec4(vTint.rgb * light * daylight, a);
        }`,
    });
    const mesh = new THREE.Mesh(this.geometry, this.material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    scene.add(mesh);
  }

  setDaylight(color: THREE.Color): void {
    this.material.uniforms.daylight!.value.copy(color);
  }

  /** Verlängert die Spur eines Geschosses bis hierher. `size`: Breite des Strahls, `life`: Sekunden bis verweht. */
  extend(owner: object, x: number, y: number, z: number, size: number, life: number, tint: readonly [number, number, number, number], step: number = TRAILS.step): void {
    const h = this.heads.get(owner);
    if (!h) {
      this.heads.set(owner, { x, y, z, born: this.time, along: Math.random() * 50 });
      return;
    }
    const way = Math.hypot(x - h.x, y - h.y, z - h.z);
    if (way < step) return;
    const i = this.next;
    this.next = (this.next + 1) % TRAILS.most;
    this.from.setXYZW(i, h.x, h.y, h.z, h.born);
    this.to.setXYZW(i, x, y, z, this.time);
    this.look.setXYZW(i, size * 0.42, size * 0.6, life * this.share, h.along);
    this.tint.setXYZW(i, ...tint);
    this.dirty = this.dirty ? [Math.min(this.dirty[0], i), Math.max(this.dirty[1], i)] : [i, i];
    Object.assign(h, { x, y, z, born: this.time, along: h.along + way });
  }

  update(dt: number): void {
    this.time += dt;
    this.material.uniforms.time!.value = this.time;
    if (!this.dirty) return;
    const [a, b] = this.dirty;
    for (const at of [this.from, this.to, this.look, this.tint]) {
      at.clearUpdateRanges();
      at.addUpdateRange(a * 4, (b - a + 1) * 4);
      at.needsUpdate = true;
    }
    this.dirty = null;
  }

  clear(): void {
    for (let i = 0; i < TRAILS.most; i++) this.from.setW(i, -999);
    this.dirty = [0, TRAILS.most - 1];
  }
}
