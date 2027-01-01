/** Gras als echte Halme: feste Büschel je Kachel, gezeichnet werden nur sichtbare. Wind und plattgefahrene Spuren rechnet die Grafikkarte. */
import { YARDS } from '../data/yards';
import { at } from '../core/facing';
import { CLIMATES } from '../data/climate';
import * as THREE from 'three';
import { clamp, smoothstep, TAU } from '../core/math';
import { type QualityLevel } from '../data/graphics';
import { GRASS, GRASS_RULES, GRASS_SHARE } from '../data/landscape';
import { CELL, CELLS, fbm, GRID, groundAt, lakeField, MAP, ORE_AT, rockField, roadDistance, WORLD } from '../map/terrain';
import type { World } from '../sim/types';
import { withFog } from './fog';

/** Halbe Spielzellen je Seite im Trittmuster. */
const FINE = 2;
interface Tile {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry>;
  x: number;
  z: number;
  count: number;
}

/** Wie dicht das Gras hier steht, 0 bis 1. Dieselben Felder wie bei der Bodenfarbe. */
function meadow(x: number, z: number): number {
  const [cx, cz] = [x / CELL, z / CELL];
  const lake = lakeField(cx, cz);
  const rock = rockField(cx, cz);
  if (lake > -0.2 || rock > -0.06 || roadDistance(cx, cz) < 0.6) return 0;
  const n = fbm(x * 0.09 + 3, z * 0.09);
  const lush = MAP.climate === 'mild' || MAP.climate === 'tropen';
  const patch = lush ? smoothstep(-0.24, 0.14, fbm(x * 0.05 + 60, z * 0.05) + n * 0.4 + 0.12 + (CLIMATES[MAP.climate].cover ?? 0)) : smoothstep(-0.02, 0.36, fbm(x * 0.06 + 31, z * 0.06) + n * 0.5);
  // Am Wasser wächst es auch in der Wüste
  return Math.max(patch, lush ? 0 : smoothstep(-1.0, -0.45, lake));
}

/** Ein Büschel aus sieben gebogenen Halmen, unten breit, oben spitz. `position.y` läuft von 0 bis 1. */
function tuft(): THREE.BufferGeometry {
  const [position, index]: [number[], number[]] = [[], []];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    const out = 0.05 + ((i * 37) % 10) * 0.028;
    const [bx, bz] = [Math.cos(a) * out, Math.sin(a) * out];
    const lean = 0.12 + ((i * 53) % 10) * 0.032;
    const tall = 0.62 + ((i * 29) % 10) * 0.042;
    const [sx, sz] = [-Math.sin(a) * 0.034, Math.cos(a) * 0.034];
    const k = position.length / 3;
    for (const [t, w] of [[0, 1], [0.55, 0.72]] as const) {
      const [px, pz] = [bx + Math.cos(a) * lean * t * t, bz + Math.sin(a) * lean * t * t];
      position.push(px - sx * w, t * tall, pz - sz * w, px + sx * w, t * tall, pz + sz * w);
    }
    position.push(bx + Math.cos(a) * lean, tall, bz + Math.sin(a) * lean);
    index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3, k + 2, k + 3, k + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3));
  // Alle Normalen zeigen nach oben, so liegt das Licht wie auf dem Boden darunter
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(position.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(index);
  return g;
}

export class Grass {
  private readonly tiles: Tile[] = [];
  private readonly material: THREE.MeshLambertMaterial;
  private readonly shared = tuft();
  /** Trittmuster: 255 = platt oder überbaut. */
  private readonly pressed: Uint8Array;
  private readonly texture: THREE.DataTexture;
  private readonly side = GRID * FINE;
  private readonly time = { value: 0 };
  private healIn = 0;
  private scanIn = 0;
  private dirty = false;
  private share = 1;

  constructor(private readonly scene: THREE.Scene) {
    this.pressed = new Uint8Array(this.side * this.side);
    this.texture = new THREE.DataTexture(this.pressed, this.side, this.side, THREE.RedFormat);
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
    const def = GRASS[MAP.climate];
    this.material = withFog(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), undefined, {
      key: 'gras',
      patch: (shader) => {
        Object.assign(shader.uniforms, {
          pressMap: { value: this.texture }, worldSize: { value: WORLD }, windTime: this.time, windForce: { value: GRASS_RULES.wind },
          rootTone: { value: new THREE.Vector3(...def.root) }, tipTone: { value: new THREE.Vector3(...def.tip) }, tall: { value: def.height },
        });
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>
            attribute vec3 iPlace; attribute vec4 iForm;
            uniform sampler2D pressMap; uniform float worldSize; uniform float windTime; uniform float windForce; uniform float tall;
            varying vec3 vBlade;`)
          .replace('#include <begin_vertex>', `
            float flat_ = texture2D(pressMap, iPlace.xz / worldSize).r;
            float up = position.y;
            float c = cos(iForm.x), s = sin(iForm.x);
            vec3 transformed = vec3(position.x * c - position.z * s, 0., position.x * s + position.z * c) * iForm.y * (1. + flat_ * .9);
            float gust = sin(windTime * 1.7 + iPlace.x * .16 + iPlace.z * .11) + .5 * sin(windTime * 3.1 + iPlace.x * .4 - iPlace.z * .3);
            transformed.xz += vec2(.8, .45) * gust * windForce * up * up * (1. - flat_);
            transformed.y = up * tall * iForm.y * (1. - flat_ * .9);
            transformed *= step(flat_, .985);
            transformed += iPlace;
            vBlade = vec3(up, iForm.z, iForm.w);`);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 rootTone; uniform vec3 tipTone; varying vec3 vBlade;')
          .replace('#include <map_fragment>', `
            diffuseColor.rgb = mix(rootTone, tipTone * vBlade.y, vBlade.x * vBlade.x * .55 + vBlade.x * .45);
            if (vBlade.z > .5) diffuseColor.rgb = mix(diffuseColor.rgb, vBlade.z > 1.5 ? vec3(.9, .88, .8) : vec3(.95, .72, .08), smoothstep(.72, .86, vBlade.x));`);
      },
    });
    this.plant(def.density, def.flowers);
  }

  private plant(density: number, flowers: number): void {
    const size = GRASS_RULES.tile;
    let seed = 7;
    const rnd = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let tz = 0; tz < WORLD; tz += size) for (let tx = 0; tx < WORLD; tx += size) {
      const [place, form]: [number[], number[]] = [[], []];
      const tries = Math.round(density * size * size);
      for (let i = 0; i < tries; i++) {
        const [x, z] = [tx + rnd() * size, tz + rnd() * size];
        if (x >= WORLD || z >= WORLD) continue;
        const m = meadow(x, z);
        if (rnd() > m) continue;
        place.push(x, groundAt(x, z) - 0.03, z);
        form.push(rnd() * TAU, (0.62 + rnd() * 0.7) * (0.65 + m * 0.35), 0.78 + rnd() * 0.44, rnd() < flowers ? (rnd() < 0.5 ? 1 : 2) : 0);
      }
      const count = place.length / 3;
      if (!count) continue;
      const g = new THREE.InstancedBufferGeometry();
      g.setIndex(this.shared.getIndex());
      for (const name of ['position', 'normal']) g.setAttribute(name, this.shared.getAttribute(name));
      g.setAttribute('iPlace', new THREE.InstancedBufferAttribute(new Float32Array(place), 3));
      g.setAttribute('iForm', new THREE.InstancedBufferAttribute(new Float32Array(form), 4));
      g.instanceCount = count;
      const mesh = new THREE.Mesh(g, this.material);
      // Ob sie zu sehen ist, entscheidet `draw`
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.visible = false;
      mesh.receiveShadow = true;
      mesh.renderOrder = 0.6;
      mesh.name = 'pflanzen';
      this.scene.add(mesh);
      this.tiles.push({ mesh, x: tx + size / 2, z: tz + size / 2, count });
    }
  }

  setQuality(level: QualityLevel): void {
    this.share = GRASS_SHARE[level];
  }

  dispose(): void {
    for (const t of this.tiles) {
      this.scene.remove(t.mesh);
      t.mesh.geometry.dispose();
    }
    this.shared.dispose();
    this.material.dispose();
    this.texture.dispose();
  }

  /** Drückt das Gras an dieser Stelle nieder. `amount` von 0 bis 1. */
  press(x: number, z: number, radius: number, amount: number): void {
    const k = FINE / CELL;
    const [cx, cz, r] = [x * k, z * k, Math.max(0.6, radius * k)];
    for (let j = Math.max(0, Math.floor(cz - r)); j <= Math.min(this.side - 1, cz + r); j++) for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(this.side - 1, cx + r); i++) {
      if ((i + 0.5 - cx) ** 2 + (j + 0.5 - cz) ** 2 > r * r + 0.4) continue;
      const c = j * this.side + i;
      if (this.pressed[c]! < amount * 250) {
        this.pressed[c] = amount * 250;
        this.dirty = true;
      }
    }
  }

  draw(w: World, dt: number, distance: number, inView: (x: number, z: number) => boolean): void {
    this.time.value += dt;
    this.walk(w, dt);
    if (this.dirty) this.texture.needsUpdate = true;
    this.dirty = false;
    const share = this.share * clamp(1 - (distance - GRASS_RULES.thinFrom) / (GRASS_RULES.gone - GRASS_RULES.thinFrom), 0.12, 1);
    const half = GRASS_RULES.tile / 2;
    for (const t of this.tiles) {
      const seen = inView(t.x, t.z) || inView(t.x - half, t.z - half) || inView(t.x + half, t.z - half) || inView(t.x - half, t.z + half) || inView(t.x + half, t.z + half);
      t.mesh.visible = seen && share > 0;
      if (seen) t.mesh.geometry.instanceCount = Math.ceil(t.count * share);
    }
  }

  /** Fahrzeuge walzen Spuren, Soldaten treten nur leicht, Gebäude und Vorräte verdrängen alles. */
  private walk(w: World, dt: number): void {
    if (dt <= 0) return;
    for (const u of w.units) {
      if (u.dead || u.speed < 0.3 || (u.def.armor !== 'vehicle' && u.def.armor !== 'infantry')) continue;
      if (u.def.armor === 'infantry') {
        this.press(u.x, u.z, 0.5, 0.45);
        continue;
      }
      const half = u.def.body.width * 0.32;
      const [c, s] = [Math.cos(u.heading) * half, Math.sin(u.heading) * half];
      this.press(u.x + c, u.z - s, 0.8, 0.94);
      this.press(u.x - c, u.z + s, 0.8, 0.94);
    }
    this.healIn -= dt;
    if (this.healIn <= 0) {
      this.healIn = 1;
      const step = Math.ceil(250 / GRASS_RULES.recover);
      for (let i = 0; i < this.pressed.length; i++) if (this.pressed[i]! > 0 && this.pressed[i]! < 255) this.pressed[i] = Math.max(0, this.pressed[i]! - step);
      this.dirty = true;
    }
    this.scanIn -= dt;
    if (this.scanIn > 0) return;
    this.scanIn = 0.7;
    for (let c = 0; c < CELLS; c++) {
      const ore = ORE_AT[c]!;
      const full = w.occupied[c] !== 0 || (ore >= 0 && w.ore[ore]!.amount > 0);
      const [x, z] = [(c % GRID) * FINE, Math.floor(c / GRID) * FINE];
      for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) {
        const k = (z + j) * this.side + x + i;
        if (full) this.pressed[k] = 255;
        else if (this.pressed[k] === 255) this.pressed[k] = 240;
      }
    }
    // Auf den Vorplätzen liegt Pflaster
    for (const b of w.buildings) {
      const yard = YARDS[b.type];
      if (!yard) continue;
      const half = (b.def.size * CELL) / 2;
      const cell = CELL / FINE;
      for (let ahead = half; ahead < half + yard.ahead; ahead += cell * 0.7) for (let side = -half; side <= half; side += cell * 0.7) {
        const [x, z] = at(b, side, ahead);
        this.pressed[Math.floor(z / cell) * this.side + Math.floor(x / cell)] = 255;
      }
    }
    this.dirty = true;
  }

  /** Neue Partie auf derselben Karte. */
  reset(): void {
    this.pressed.fill(0);
    this.scanIn = 0;
    this.dirty = true;
  }
}
