/**
 * Große Wirkung der Superwaffen: Pilzwolke mit eigener Form, Partikelstrahl und verseuchte Gebiete.
 * Alles entsteht im Code, es werden keine Bilder geladen.
 */
import * as THREE from 'three';
import { clamp, smoothstep, TAU } from '../core/math';
import { beamOffset, type HazardKind, SUPERWEAPONS } from '../data/superweapons';
import { heightAt } from '../map/terrain';
import type { World } from '../sim/types';
import { isVisibleAt } from '../sim/world';
import { fogUniforms } from './fog';
import type { Particles, Rgba } from './particles';

const rnd = Math.random;
const mid = (): number => Math.random() - 0.5;

interface Cloud {
  x: number;
  y: number;
  z: number;
  age: number;
  size: number;
}
/** Lebensdauer der Pilzwolke in Sekunden und ihre volle Höhe. */
const CLOUD = { life: 17, height: 27, radius: 15 };

/**
 * Pilzwolke: Hut und Stiel als eine Drehform, die der Shader mit Rauschen aufquellen und umlaufen lässt.
 * Innen glüht sie anfangs, kühlt dann zu Rauch ab und zerfällt.
 */
function cloudMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: { age: { value: 0 } },
    vertexShader: `
      uniform float age;
      varying vec3 vP;
      varying vec3 vN;
      varying float vPart;
      attribute float part;
      ${NOISE}
      void main() {
        vec3 p = position;
        vec3 n = normal;
        float grow = 1. - exp(-age * .55);
        vPart = part;
        // Der Hut rollt um seinen Ring: außen nach unten, innen nach oben
        vec3 q = p * .42 + vec3(0., -age * (part > .5 ? .55 : 1.1), 0.) + n * .4;
        float f = cloud(q) - .5;
        float fine = cloud(q * 2.7 + 9.) - .5;
        p += n * (f * (part > .5 ? 5.8 : 2.4) + fine * 2.2 + (cloud(q * 5.5 + 3.) - .5) * .8) * (.35 + grow);
        vP = p;
        vN = n;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      uniform float age;
      varying vec3 vP;
      varying vec3 vN;
      varying float vPart;
      ${NOISE}
      void main() {
        vec3 q = vP * .5 + vec3(0., -age * .7, 0.);
        vec3 k = vP * 1.5 + vec3(3., -age * 1.1, 1.);
        float f = cloud(q);
        float g = cloud(k);
        // Relief je Bildpunkt aus dem Gefälle des Rauschens, sonst sähe man die Dreiecke
        vec3 relief = vec3(cloud(q + vec3(.14, 0., 0.)), cloud(q + vec3(0., .14, 0.)), cloud(q + vec3(0., 0., .14))) - f;
        relief += .55 * (vec3(cloud(k + vec3(.16, 0., 0.)), cloud(k + vec3(0., .16, 0.)), cloud(k + vec3(0., 0., .16))) - g);
        vec3 n = normalize(normalize(vN) * (gl_FrontFacing ? 1. : -1.) - relief * 5.5);
        float sun = smoothstep(-.25, 1., dot(n, normalize(vec3(-.5, .72, .48))));
        float folds = smoothstep(.3, .62, f * .55 + g * .45);
        vec3 smoke = mix(vec3(.022, .018, .018), vec3(.42, .33, .255), sun) * (.35 + folds * .95);
        // Glut in den Falten: erst überall, dann nur noch tief innen, bis sie erlischt
        float hot = clamp(1.25 - age * .17, 0., 1.25);
        float heat = hot * smoothstep(.36 + hot * .24, .2 + hot * .1, f * .6 + g * .4) * (vPart > .5 ? 1. : .75);
        heat = max(heat, exp(-age * 1.9) * 1.3);
        vec3 fire = heat < .5 ? mix(vec3(.12, .012, .004), vec3(1.5, .27, .04), heat * 2.) : mix(vec3(1.5, .27, .04), vec3(4.6, 1.9, .55), min(1., heat * 2. - 1.));
        vec3 c = mix(smoke, fire, smoothstep(.04, .5, heat));
        float fade = 1. - smoothstep(${(CLOUD.life - 7).toFixed(1)}, ${CLOUD.life.toFixed(1)}, age);
        // Löst sich in Fetzen auf, statt gleichmäßig durchsichtig zu werden
        float a = smoothstep(1. - fade - .18, 1. - fade + .22, f * .6 + g * .4 + fade * .35) * min(1., age * 5.);
        if (a < .02) discard;
        gl_FragColor = vec4(c, a);
      }`,
  });
}

const NOISE = `
  float hash(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise3(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float cloud(vec3 p) { return noise3(p) * .57 + noise3(p * 2.1 + 5.) * .29 + noise3(p * 4.3 + 11.) * .14; }`;

/** Drehform mit Hut (part 1) und Stiel (part 0), Höhe bis etwa 1,2 je Einheit, wird beim Zeichnen skaliert. */
function cloudShape(): THREE.BufferGeometry {
  const cap: [number, number][] = [];
  for (let i = 0; i <= 26; i++) {
    const a = -Math.PI * 0.62 + (i / 26) * Math.PI * 1.62;
    cap.push([Math.max(0.01, 7.4 + Math.cos(a) * 6.4), 20 + Math.sin(a) * 5.2]);
  }
  cap.push([4, 25.6], [0.01, 26]);
  const stem: [number, number][] = [[9.5, -0.6], [6.6, 0.9], [4.2, 3.2], [3.2, 7], [3.1, 12], [3.6, 16], [5, 19]];
  const make = (profile: [number, number][], part: number, segments: number): THREE.BufferGeometry => {
    const curve = new THREE.CatmullRomCurve3(profile.map(([r, y]) => new THREE.Vector3(r, y, 0)));
    const g = new THREE.LatheGeometry(curve.getPoints(segments).map((p) => new THREE.Vector2(Math.max(0.01, p.x), p.y)), 128);
    g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(part), 1));
    return g.toNonIndexed();
  };
  const parts = [make(cap, 1, 96), make(stem, 0, 60)];
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'part']) {
    out.setAttribute(name, new THREE.BufferAttribute(new Float32Array(parts.flatMap((g) => [...g.getAttribute(name).array])), name === 'part' ? 1 : 3));
  }
  return out;
}

const HAZARD_LOOK: Record<HazardKind, { color: string; strength: number }> = {
  strahlung: { color: '#b8d62a', strength: 0.55 },
  feuer: { color: '#ff7a1e', strength: 0.75 },
  gift: { color: '#7fae2c', strength: 0.6 },
};

export class Doomsday {
  private readonly clouds: Cloud[] = [];
  private readonly cloudMesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly beam: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly patches: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private readonly patchShape = new THREE.PlaneGeometry(1, 1, 24, 24).rotateX(-Math.PI / 2);
  private time = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly smoke: Particles,
    private readonly fire: Particles,
    private readonly glow: (x: number, z: number, size: number, life: number) => void,
  ) {
    this.cloudMesh = new THREE.Mesh(cloudShape(), cloudMaterial());
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 32, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { time: { value: 0 }, power: { value: 1 } },
      vertexShader: 'varying vec2 vUv; varying float vFace; void main() { vUv = uv; vec3 n = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); vFace = abs(dot(n, normalize(p.xyz))); gl_Position = projectionMatrix * p; }',
      fragmentShader: `
        uniform float time, power; varying vec2 vUv; varying float vFace;
        void main() {
          float core = pow(vFace, 5.) * 5. + pow(vFace, 1.6) * .8;
          float flow = .78 + .22 * sin(vUv.y * 260. - time * 60.) * sin(vUv.x * 25.13 + time * 9.);
          gl_FragColor = vec4(mix(vec3(.18, .5, 1.6), vec3(2.6, 3.2, 4.2), pow(vFace, 4.)) * core * flow * power, 1.);
        }`,
    }));
    for (const m of [this.cloudMesh, this.beam]) {
      m.visible = false;
      m.frustumCulled = false;
      m.renderOrder = 4;
      scene.add(m);
    }
  }

  clear(): void {
    this.clouds.length = 0;
    this.cloudMesh.visible = this.beam.visible = false;
    for (const p of this.patches) p.visible = false;
  }

  /** `size`: 1 = Superwaffe, kleiner für die Atomrakete. */
  nuke(x: number, y: number, z: number, size = 1): void {
    this.clouds.length = 0;
    this.clouds.push({ x, y, z, age: 0, size });
  }

  update(w: World, dt: number): void {
    this.time += dt;
    this.drawCloud(dt);
    this.drawBeam(w, dt);
    this.drawHazards(w, dt);
  }

  private drawCloud(dt: number): void {
    const c = this.clouds[0];
    this.cloudMesh.visible = c !== undefined;
    if (!c) return;
    c.age += dt;
    if (c.age > CLOUD.life) this.clouds.length = 0;
    const rise = 1 - Math.exp(-c.age * 0.62);
    this.cloudMesh.position.set(c.x, c.y - 1.5, c.z);
    this.cloudMesh.scale.set((0.35 + rise * 0.75) * c.size, (0.12 + rise * 0.98 + c.age * 0.012) * c.size, (0.35 + rise * 0.75) * c.size);
    this.cloudMesh.material.uniforms.age!.value = c.age;
    if (dt <= 0 || c.age > 9) return;
    // Staub, den der Sog am Boden zum Stiel zieht, und Licht aus dem Hut
    for (let i = 0; i < 3; i++) {
      const a = rnd() * TAU;
      const r = (9 + rnd() * 13) * c.size;
      const v = c.age < 1.6 ? 15 : -4.5;
      this.smoke.add(c.x + Math.cos(a) * r, heightAt(c.x, c.z) + 0.8, c.z + Math.sin(a) * r, Math.cos(a) * v, 0.8 + rnd(), Math.sin(a) * v, 2 + rnd() * 1.4, 2.4, 6.5, [0.58, 0.47, 0.36, 0.34]);
    }
    if (c.age < 5) this.glow(c.x, c.z, (60 - c.age * 8) * c.size, 0.07);
  }

  private drawBeam(w: World, dt: number): void {
    const { warning, duration } = SUPERWEAPONS.partikel;
    const s = w.superStrikes.find((o) => o.kind === 'partikel' && o.t > -1.6 && o.t < duration + 0.5);
    this.beam.visible = s !== undefined;
    if (!s) return;
    const t = clamp(s.t / duration, 0, 1);
    const [dx, dz] = beamOffset(t);
    const [x, z] = [s.x + dx, s.z + dz];
    const y = heightAt(x, z);
    // Vor dem Einschlag nur ein dünner Zielstrahl
    const power = s.t < 0 ? 0.25 : Math.min(1, s.t * 4) * (1 - smoothstep(duration, duration + 0.5, s.t));
    const r = s.t < 0 ? 0.18 : 1.15 + Math.sin(this.time * 47) * 0.1;
    this.beam.position.set(x, y, z);
    this.beam.scale.set(r, 90, r);
    this.beam.material.uniforms.time!.value = this.time;
    this.beam.material.uniforms.power!.value = power;
    void warning;
    if (dt <= 0 || s.t < 0 || t >= 1) return;
    this.glow(x, z, 26, 0.06);
    this.fire.add(x, y + 0.5, z, 0, 0, 0, 0.08, 9, 6, [0.6, 0.8, 1, 1]);
    for (let i = 0; i < 4; i++) {
      const a = rnd() * TAU;
      this.fire.add(x, y + 0.4, z, Math.cos(a) * 9, 4 + rnd() * 9, Math.sin(a) * 9, 0.5 + rnd() * 0.4, 0.45, 0.15, [0.7, 0.85, 1, 1], { sprite: 0, gravity: 16 });
      this.smoke.add(x + mid() * 2, y + 0.6, z + mid() * 2, mid() * 5, 3 + rnd() * 4, mid() * 5, 1.4 + rnd(), 1, 4, [0.34, 0.3, 0.28, 0.5]);
    }
  }

  /** Leuchtender, wabernder Boden und passende Schwaden. */
  private drawHazards(w: World, dt: number): void {
    w.hazards.forEach((h, i) => {
      const mesh = (this.patches[i] ??= this.newPatch());
      const seen = isVisibleAt(w, h.x, h.z);
      mesh.visible = seen;
      if (!seen) return;
      const look = HAZARD_LOOK[h.kind];
      const u = mesh.material.uniforms;
      const age = Math.min(1, h.left / 9);
      if (mesh.userData.at !== `${h.x}/${h.z}/${h.radius}`) this.shape(mesh, h.x, h.z, h.radius);
      u.time!.value = this.time;
      u.tint!.value.set(look.color);
      u.strength!.value = look.strength * age;
      u.char!.value = h.kind === 'feuer' ? 1 : 0;
      if (dt > 0) this.vapours(h.kind, h.x, h.z, h.radius, age, dt);
    });
    for (let i = w.hazards.length; i < this.patches.length; i++) this.patches[i]!.visible = false;
  }

  private newPatch(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const mesh = new THREE.Mesh(this.patchShape.clone(), new THREE.ShaderMaterial({
      // `shape` legt die Fläche spiegelverkehrt aufs Gelände, deshalb beide Seiten
      side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5,
      uniforms: { time: { value: 0 }, char: { value: 0 }, tint: { value: new THREE.Color() }, strength: { value: 1 }, ...fogUniforms },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `
        uniform float time, strength, char; uniform vec3 tint; varying vec2 vUv;
        ${NOISE}
        void main() {
          vec2 q = (vUv - .5) * 2.;
          float r = length(q);
          float n = cloud(vec3(q * 4., time * .22)) ;
          float m = cloud(vec3(q * 9. + 4., time * .4));
          float a = smoothstep(1., .72, r + (n - .5) * .5) * (.35 + n * .75 * m * 1.7);
          if (char > .5) {
            // Verkohlte Erde, in den Rissen glimmt es
            float black = smoothstep(1., .62, r + (n - .5) * .6);
            float glut = smoothstep(.5, .68, cloud(vec3(q * 6.5, time * .3))) * smoothstep(.95, .3, r);
            float pulse = .7 + .3 * sin(time * 3. + n * 20.);
            gl_FragColor = vec4(mix(vec3(.018, .014, .012), vec3(1.5, .36, .04) * pulse, glut * strength), black * (.35 + .5 * min(1., strength * 1.6)));
            return;
          }
          gl_FragColor = vec4(tint * (.55 + m * 1.2), a * strength);
        }`,
    }));
    mesh.renderOrder = 2;
    this.scene.add(mesh);
    return mesh;
  }

  /** Legt die Fläche über das Gelände. */
  private shape(mesh: THREE.Mesh<THREE.BufferGeometry>, x: number, z: number, radius: number): void {
    mesh.userData.at = `${x}/${z}/${radius}`;
    const p = mesh.geometry.getAttribute('position');
    const uv = mesh.geometry.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      const [px, pz] = [x + (uv.getX(i) - 0.5) * 2 * radius, z + (uv.getY(i) - 0.5) * 2 * radius];
      p.setXYZ(i, px, heightAt(px, pz) + 0.14, pz);
    }
    p.needsUpdate = true;
    mesh.geometry.computeBoundingSphere();
  }

  private vapours(kind: HazardKind, x: number, z: number, radius: number, age: number, dt: number): void {
    const count = radius * radius * dt * age * (kind === 'feuer' ? 0.16 : kind === 'gift' ? 0.2 : 0.035);
    const room = Math.min(1, this.smoke.room * 1.5);
    for (let left = count * room; left > 0; left--) {
      if (left < 1 && rnd() > left) break;
      const a = rnd() * TAU;
      const r = Math.sqrt(rnd()) * radius * 0.92;
      const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
      const y = heightAt(px, pz);
      if (kind === 'feuer') {
        this.fire.add(px, y + 0.3, pz, mid() * 0.6, 2 + rnd() * 2, mid() * 0.6, 0.45 + rnd() * 0.4, 1.7, 0.5, [1, 0.46 + rnd() * 0.2, 0.12, 0.85]);
        // Schwarzer Qualm erst über den Flammen, damit man das Feuer sieht
        if (rnd() < 0.3) this.smoke.add(px, y + 4.2, pz, 0.9, 3.4 + rnd(), mid(), 2.2 + rnd(), 1.3, 5, [0.07, 0.06, 0.055, 0.3]);
      } else {
        const tint: Rgba = kind === 'gift' ? [0.55, 0.68, 0.2, 0.34] : [0.72, 0.8, 0.36, 0.16];
        this.smoke.add(px, y + 0.7, pz, mid() * 1.4, 0.25 + rnd() * 0.4, mid() * 1.4, 3 + rnd() * 2, 2, kind === 'gift' ? 5.5 : 4.5, tint);
        if (kind === 'strahlung' && rnd() < 0.6) this.fire.add(px, y + 0.3, pz, mid() * 0.4, 0.7 + rnd(), mid() * 0.4, 1.4, 0.3, 0.1, [0.75, 1, 0.3, 0.9], { sprite: 0 });
      }
    }
  }
}
