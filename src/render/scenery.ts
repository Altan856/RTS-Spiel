/** Bäume, Büsche, Felsbrocken und Kupfererz aus Fotoscans. */
import { PARACHUTE } from '../data/animation';
import * as THREE from 'three';
import { MapRng } from '../core/rng';
import { clamp, TAU } from '../core/math';
import { CLIMATES } from '../data/climate';
import { FELLING } from '../data/life';
import { CAMERA_PITCH, SUN } from '../data/light';
import {
  CELL, cellAt, DECORATION_SEED, heightAt, HOMES, lakeField, MAP, ORE_AT, roadDistance, ROCK_CELLS, rockField, STREETS, WORLD,
} from '../map/terrain';
import type { World } from '../sim/types';
import type { ArenaAssets, PlantSprite } from './arenaAssets';
import { withFog } from './fog';
import { InstanceBatch, pose } from './instances';
import type { Model } from './models/assets';
import { surfaceMaterial } from './surface';
import { visibleHeight } from './terrainMesh';

interface Prop {
  x: number;
  z: number;
  /** So weit ragt das Teil über seinen Standort hinaus. */
  reach: number;
  hidden: boolean;
}

interface Rock extends Prop {
  shape: number;
  matrix: THREE.Matrix4;
}

/** Was umfallen kann: Sekunden seit dem Umfallen und die Richtung. Büsche richten sich wieder auf. */
interface Growth extends Prop {
  fallen: number | null;
  push: number;
  bush: boolean;
}

interface Fir extends Growth {
  matrix: THREE.Matrix4;
}

interface Plant extends Growth {
  cell: [number, number];
  picture: THREE.Matrix4;
  shadow: THREE.Matrix4;
}

/** Teile des Modells `vorrat`: voll, halb, Rest. */
const STACKS = ['voll', 'halb', 'rest'].flatMap((fill) => [0, 1, 2].map((kind) => `${fill}${kind}`));
const foot = new THREE.Vector3();
const across = new THREE.Vector3();
const scratch = new THREE.Matrix4();
const helper = new THREE.Matrix4();
const clamp01 = (v: number): number => clamp(v, 0, 1);

/** Größe der Pflanzen in Spieleinheiten, von bis. */
const PLANT_HEIGHT: Record<PlantSprite['kind'], [number, number]> = { baum: [3.4, 5.4], akazie: [5, 7], busch: [1, 2.1] };

export class Scenery {
  private readonly rocks: Rock[] = [];
  private readonly plants: Plant[] = [];
  private readonly rockBatches: InstanceBatch[];
  private readonly pictures: InstanceBatch;
  private readonly leaf: THREE.MeshBasicMaterial;
  private readonly plantShadows: InstanceBatch;
  /** Vorratsstapel: je drei Arten in drei Füllständen. */
  private readonly supplies: InstanceBatch[];
  private readonly firBatch: InstanceBatch;
  private readonly firs: Fir[] = [];
  private readonly time = { value: 0 };
  private byCell: Map<number, Growth[]> | null = null;
  private readonly falling = new Set<Growth>();
  private trampleIn = 0;

  constructor(scene: THREE.Scene, private readonly arena: ArenaAssets, supplies: Model, private readonly onFell: (x: number, y: number, z: number) => void) {
    const shadows = { castShadow: true, receiveShadow: true };
    const climate = CLIMATES[MAP.climate];
    const stone = surfaceMaterial(arena.rockMaps);
    (stone as THREE.MeshStandardMaterial).color.set(climate.stone);
    this.rockBatches = arena.rocks.map((g) => new InstanceBatch(scene, g, stone, shadows, 64));
    const paint = surfaceMaterial(supplies.maps);
    this.supplies = STACKS.map((name) => new InstanceBatch(scene, supplies.parts[name]!.geometry, paint, shadows, 16));
    const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    this.leaf = this.pictureMaterial();
    this.pictures = new InstanceBatch(scene, quad, this.leaf, { name: 'pflanzen', attributes: { iCell: 2 } }, 128);
    this.plantShadows = new InstanceBatch(scene, quad, invisible(), { name: 'pflanzen', castShadow: true, attributes: { iCell: 2 }, depthMaterial: this.shadowMaterial() }, 128);
    this.firBatch = new InstanceBatch(scene, fir(), withFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })), { ...shadows, name: 'pflanzen' }, 64);
    this.scatter(new MapRng(DECORATION_SEED));
  }

  /** Die Pflanzen sind schon fertig beleuchtet, deshalb färbt sie die Tageszeit direkt. */
  setTint(color: string): void {
    this.leaf.color.set(CLIMATES[MAP.climate].leaf).multiply(new THREE.Color(color));
  }

  /** Entfernt alles aus der Szene, wenn eine andere Karte geladen wird. Die Formen gehören weiter zur Arena. */
  dispose(): void {
    for (const b of [...this.rockBatches, this.pictures, this.plantShadows, ...this.supplies, this.firBatch]) b.dispose();
  }

  /* ---------- Verteilung ---------- */

  private scatter(rng: MapRng): void {
    const byKind = (kind: PlantSprite['kind']): number[] => this.arena.plants.sprites.flatMap((s, i) => (s.kind === kind ? [i] : []));
    const kinds = { baum: byKind('baum'), akazie: byKind('akazie'), busch: byKind('busch') };
    const { plants: share } = CLIMATES[MAP.climate];
    const count = { baum: 0, akazie: 0, busch: 0, fels: 0 };
    // Größere Karten bekommen entsprechend mehr Bewuchs
    const area = (WORLD / 216) ** 2;
    for (let i = 0; i < 9500 * area; i++) {
      const x = rng.next() * WORLD;
      const z = rng.next() * WORLD;
      const cell = cellAt(x, z);
      const lake = lakeField(x / CELL, z / CELL);
      const cliff = rockField(x / CELL, z / CELL);
      if (ROCK_CELLS[cell] || ORE_AT[cell]! >= 0 || roadDistance(x / CELL, z / CELL) < 0.9) continue;
      if (HOMES.some(([hx, hz]) => Math.hypot(x / CELL - hx - 0.5, z / CELL - hz - 0.5) < 4)) continue;
      const roll = rng.next();
      const plant = (kind: PlantSprite['kind']): void => {
        const list = kinds[kind];
        count[kind]++;
        if (kind === 'baum' && CLIMATES[MAP.climate].firs) {
          const h = 2.6 + rng.next() * 2.8;
          this.firs.push({ x, z, reach: 1, hidden: false, fallen: null, push: 0, bush: false, matrix: pose(x, heightAt(x, z) - 0.1, z, h * (0.9 + rng.next() * 0.25), h, h * (0.9 + rng.next() * 0.25), 0, rng.next() * TAU).clone() });
          return;
        }
        this.addPlant(list[Math.floor(rng.next() * list.length)]!, x, z, rng.next());
      };
      if (lake > -0.7 && roll < 0.35 && count.akazie < 34 * share.akazie * area) plant('akazie');
      else if (lake > -0.9 && roll < 0.8 && count.busch < 420 * share.busch * area) plant('busch');
      else if (cliff > -0.4 && roll < 0.06 && count.baum < 76 * share.baum * area) plant('baum');
      else if (roll < 0.012 && count.baum < 76 * share.baum * area) plant('baum');
      else if (cliff > -0.6 && roll < 0.3 && count.fels < 320 * share.fels * area) {
        count.fels++;
        this.addRock(rng, x, z, 0.28 + rng.next() ** 2 * 0.62);
      } else if (roll > 0.94 && count.busch < 420 * share.busch * area) plant('busch');
    }
    // Bäume in den Parks der Städte
    for (const p of STREETS.parks) for (let i = 0; i < 9; i++) {
      const [x, z] = [(p.x + (rng.next() - 0.5) * p.size * 0.8) * CELL, (p.z + (rng.next() - 0.5) * p.size * 0.8) * CELL];
      const list = CLIMATES[MAP.climate].firs ? kinds.busch : i % 3 ? kinds.baum : kinds.akazie;
      this.addPlant(list[Math.floor(rng.next() * list.length)]!, x, z, rng.next());
    }
    // Große Brocken am Fuß und auf den Klippen, wo niemand fahren kann
    for (let i = 0, placed = 0; i < 20000 * area && placed < 420 * area; i++) {
      const [x, z] = [rng.next() * WORLD, rng.next() * WORLD];
      const cliff = rockField(x / CELL, z / CELL);
      if (cliff < 0.1 || cliff > 0.75 || !ROCK_CELLS[cellAt(x, z)]) continue;
      const scale = cliff < 0.32 ? 0.7 + rng.next() * 1.0 : 0.5 + rng.next() * 0.9;
      // Der Brocken darf nirgends in den Fahrweg ragen.
      const r = scale * 1.15 + 0.5;
      if ([[r, 0], [-r, 0], [0, r], [0, -r]].some(([dx, dz]) => !ROCK_CELLS[cellAt(x + dx!, z + dz!)])) continue;
      placed++;
      this.addRock(rng, x, z, scale);
    }
  }

  private addRock(rng: MapRng, x: number, z: number, scale: number): void {
    const y = visibleHeight(x, z) - scale * 0.12;
    const matrix = pose(x, y, z, scale, scale * (0.8 + rng.next() * 0.5), scale, (rng.next() - 0.5) * 0.5, rng.next() * TAU, (rng.next() - 0.5) * 0.5).clone();
    this.rocks.push({ x, z, reach: scale * 1.2, hidden: false, shape: Math.floor(rng.next() * this.rockBatches.length), matrix });
  }

  private addPlant(index: number, x: number, z: number, size: number): void {
    const sprite = this.arena.plants.sprites[index]!;
    const { columns } = this.arena.plants;
    const [small, large] = PLANT_HEIGHT[sprite.kind];
    const height = small + (large - small) * size;
    const foot = new THREE.Vector3(x, heightAt(x, z), z);
    // Etwas zur Kamera und zur Sonne gerückt, damit vordere Äste nicht im Boden verschwinden
    const nudge = height * 0.4;
    this.plants.push({
      x, z, reach: sprite.kind === 'busch' ? height * 0.55 : 0.9, hidden: false, fallen: null, push: 0, bush: sprite.kind === 'busch',
      cell: [index % columns, Math.floor(index / columns)],
      picture: facing(TO_CAMERA, foot, sprite.span * height, sprite.foot, nudge),
      shadow: facing(TO_SUN, foot, sprite.shadowSpan * height, sprite.shadowFoot, nudge),
    });
  }

  /* ---------- Darstellung ---------- */

  /** Deko unter Gebäuden und dicht daneben ausblenden, damit nichts in die Bodenplatte ragt. */
  updateProps(w: World): void {
    for (const p of [...this.rocks, ...this.plants, ...this.firs]) {
      p.hidden = [...w.buildings, ...w.houses].some((b) => {
        const half = (b.def.size * CELL) / 2 + p.reach;
        return !b.dead && Math.abs(p.x - b.x) < half && Math.abs(p.z - b.z) < half;
      });
    }
  }

  /** Neue Partie: alles steht wieder. */
  reset(): void {
    for (const p of [...this.plants, ...this.firs]) p.fallen = null;
    this.falling.clear();
  }

  /** Bäume und Büsche nach Kartenzelle, damit nicht jedes Fahrzeug alle prüfen muss. */
  private growth(cell: number): Growth[] {
    if (!this.byCell) {
      this.byCell = new Map();
      for (const p of [...this.plants, ...this.firs]) this.byCell.set(cellAt(p.x, p.z), [...(this.byCell.get(cellAt(p.x, p.z)) ?? []), p]);
    }
    return this.byCell.get(cell) ?? [];
  }

  private fell(p: Growth, push: number): void {
    if (p.fallen !== null || p.hidden) return;
    p.fallen = 0;
    p.push = push;
    this.falling.add(p);
  }

  /** Fahrzeuge walzen Bäume um und Büsche platt. */
  private trample(w: World): void {
    for (const u of w.units) {
      if (u.def.armor !== 'vehicle' || u.speed < 0.5) continue;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const [x, z] = [u.x + a * CELL, u.z + b * CELL];
        if (x < 0 || z < 0 || x >= WORLD || z >= WORLD) continue;
        for (const p of this.growth(cellAt(x, z))) if (p.fallen === null && Math.hypot(p.x - u.x, p.z - u.z) < u.radius + 0.25) this.fell(p, u.heading);
      }
    }
  }

  blast(x: number, z: number, radius: number): void {
    const n = Math.ceil(radius / CELL);
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) {
      const [cx, cz] = [x + a * CELL, z + b * CELL];
      if (cx < 0 || cz < 0 || cx >= WORLD || cz >= WORLD) continue;
      for (const p of this.growth(cellAt(cx, cz))) if (Math.hypot(p.x - x, p.z - z) < radius) this.fell(p, Math.atan2(p.x - x, p.z - z));
    }
  }

  /** Lage eines umgeworfenen Baums: kippt um den Fuß, federt nach, bleibt liegen und verschwindet. Büsche richten sich wieder auf. */
  private toppled(p: Growth, matrix: THREE.Matrix4, axis: THREE.Vector3, side: number): THREE.Matrix4 {
    const age = p.fallen!;
    foot.set(p.x, heightAt(p.x, p.z), p.z);
    if (p.bush) {
      const flat = Math.min(1, age * 5) * (1 - clamp01((age - FELLING.bushFor) / 2.5));
      return scratch.makeTranslation(foot).multiply(helper.makeScale(1 + flat * 0.15, 1 - flat * 0.62, 1 + flat * 0.15)).multiply(helper.makeTranslation(-foot.x, -foot.y, -foot.z)).multiply(matrix);
    }
    const t = clamp01(age / FELLING.seconds);
    const bounce = Math.sin(clamp01((age - FELLING.seconds) * 3) * Math.PI) * 0.05;
    const leave = 1 - clamp01((age - FELLING.lieFor) / 3);
    return scratch.makeTranslation(foot).multiply(helper.makeRotationAxis(axis, (t * t * t * 1.42 - bounce) * side)).multiply(helper.makeScale(leave, leave, leave)).multiply(helper.makeTranslation(-foot.x, -foot.y, -foot.z)).multiply(matrix);
  }

  draw(w: World, dt: number, inView: (x: number, z: number) => boolean): void {
    this.time.value += dt;
    if ((this.trampleIn -= dt) <= 0) {
      this.trampleIn = 0.1;
      this.trample(w);
    }
    for (const p of this.falling) {
      const before = p.fallen!;
      p.fallen = before + dt;
      if (!p.bush && before < FELLING.seconds && p.fallen >= FELLING.seconds) this.onFell(p.x + Math.sin(p.push) * 1.5, heightAt(p.x, p.z), p.z + Math.cos(p.push) * 1.5);
      if (p.bush && p.fallen > FELLING.bushFor + 2.5) p.fallen = null;
      if (p.fallen === null || p.fallen > FELLING.lieFor + 3) this.falling.delete(p);
    }
    const all = [...this.rockBatches, this.pictures, this.plantShadows, ...this.supplies, this.firBatch];
    for (const b of all) b.begin();
    for (const r of this.rocks) if (!r.hidden && inView(r.x, r.z)) this.rockBatches[r.shape]!.push(r.matrix);
    for (const p of this.plants) {
      if (p.hidden || !inView(p.x, p.z) || (p.fallen !== null && p.fallen > FELLING.lieFor + 3)) continue;
      if (p.fallen !== null) {
        // Das Bild kippt in seiner Ebene zur Seite, in die der Baum fällt
        const side = Math.sin(p.push) >= 0 ? -1 : 1;
        this.pictures.push(this.toppled(p, p.picture, TO_CAMERA, side), ...p.cell);
        this.plantShadows.push(this.toppled(p, p.shadow, TO_SUN, side), ...p.cell);
        continue;
      }
      this.pictures.push(p.picture, ...p.cell);
      this.plantShadows.push(p.shadow, ...p.cell);
    }
    for (const f of this.firs) {
      if (f.hidden || !inView(f.x, f.z) || (f.fallen !== null && f.fallen > FELLING.lieFor + 3)) continue;
      this.firBatch.push(f.fallen === null ? f.matrix : this.toppled(f, f.matrix, across.set(Math.cos(f.push), 0, -Math.sin(f.push)), 1));
    }
    // Stapel werden mit dem Abtransport kleiner
    w.ore.forEach((o, i) => {
      if (o.amount <= 0 || !inView(o.x, o.z)) return;
      const share = o.amount / o.max;
      const fill = share > 0.62 ? 0 : share > 0.25 ? 1 : 2;
      this.supplies[fill * 3 + (i % 3)]!.push(pose(o.x, heightAt(o.x, o.z), o.z, 1, 1, 1, 0, Math.round(i * 1.7) * (Math.PI / 2) + Math.sin(i * 5.1) * 0.16));
    });
    for (const c of w.variety?.crates ?? []) {
      const high = Math.max(0, c.lands - w.time) * PARACHUTE.crateFall;
      this.supplies[c.id % 3]!.push(pose(c.x, heightAt(c.x, c.z) + high, c.z, 1.35, 1.35, 1.35, 0, c.id + high * 0.05));
    }
    for (const b of all) b.end();
  }

  private atlasPatch(shader: { vertexShader: string }, varying = 'vMapUv'): void {
    const { columns, rows } = this.arena.plants;
    // Die Bilder stehen im Atlas von oben nach unten.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 iCell;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n${varying} = (iCell + vec2(uv.x, 1. - uv.y)) / vec2(${columns}., ${rows}.);`);
  }

  /** Vorab gerenderte Pflanzen, das Licht steckt schon im Bild. */
  private pictureMaterial(): THREE.MeshBasicMaterial {
    const material = new THREE.MeshBasicMaterial({ map: this.arena.plantColor, color: CLIMATES[MAP.climate].leaf, alphaTest: 0.38, alphaToCoverage: true });
    return withFog(material, undefined, {
      key: 'pflanzen',
      patch: (shader) => {
        shader.uniforms.windTime = this.time;
        this.atlasPatch(shader);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float windTime;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            float gust = sin(windTime * 1.3 + instanceMatrix[3].x * .4) + .5 * sin(windTime * 2.9 + instanceMatrix[3].z);
            transformed.x += gust * uv.y * uv.y * .008;`);
      },
    });
  }

  private shadowMaterial(): THREE.Material {
    const material = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.silhouette = { value: this.arena.plantShadow };
      this.atlasPatch(shader, 'vSilhouette');
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSilhouette;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vSilhouette;\nuniform sampler2D silhouette;')
        .replace('#include <map_fragment>', 'if (texture2D(silhouette, vSilhouette).r < .42) discard;');
    };
    material.customProgramCacheKey = () => 'pflanzenschatten';
    return material;
  }
}

/** Zeichnet selbst nichts, wirft aber Schatten. */
const invisible = (): THREE.Material => new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.DoubleSide });

const TO_CAMERA = new THREE.Vector3(0, Math.sin(CAMERA_PITCH), Math.cos(CAMERA_PITCH));
const TO_SUN = new THREE.Vector3(...SUN.from).normalize();

/** Bildfläche quer zur Blickrichtung. `foot`: Höhe des Standpunkts im Bild, `nudge`: Abstand in Blickrichtung. */
function facing(towards: THREE.Vector3, at: THREE.Vector3, span: number, foot: number, nudge: number): THREE.Matrix4 {
  const right = new THREE.Vector3(0, 1, 0).cross(towards).normalize();
  const up = towards.clone().cross(right);
  const origin = at.clone().addScaledVector(up, -foot * span).addScaledVector(towards, nudge);
  return new THREE.Matrix4().makeBasis(right.multiplyScalar(span), up.multiplyScalar(span), towards).setPosition(origin);
}

/** Verschneite Tanne der Höhe 1: Stufen aus herabhängenden Ästen, oben liegt Schnee, darunter dunkles Grün. */
function fir(): THREE.BufferGeometry {
  const [position, color]: number[][] = [[], []];
  const snow = new THREE.Color('#e9f1f7');
  const green = new THREE.Color('#24412f');
  const dark = new THREE.Color('#10231a');
  const triangle = (points: [THREE.Vector3, THREE.Color][]): void => {
    for (const [p, c] of points) {
      position!.push(p.x, p.y, p.z);
      color!.push(c.r, c.g, c.b);
    }
  };
  const TIERS = 8;
  for (let t = 0; t < TIERS; t++) {
    const k = t / (TIERS - 1);
    const [y, r, n] = [0.12 + k * 0.72, 0.3 * (1 - k) ** 0.85 + 0.035, 11 - Math.round(k * 4)];
    const top = new THREE.Vector3(0, y + 0.2 - k * 0.04, 0);
    for (let i = 0; i < n; i++) {
      // Jeder Ast ist ein schmales Blatt mit Spitze, etwas unregelmäßig
      const a = ((i + (t % 2) * 0.5) / n) * TAU;
      const half = (TAU / n) * 0.62;
      const long = r * (0.82 + ((i * 7 + t * 3) % 5) * 0.09);
      const at = (angle: number, out: number, drop: number): THREE.Vector3 => new THREE.Vector3(Math.sin(angle) * out, y - drop, Math.cos(angle) * out);
      const tip = at(a, long, 0.035 + ((i + t) % 3) * 0.012);
      const [l, m] = [at(a - half, long * 0.6, -0.025), at(a + half, long * 0.6, -0.025)];
      const ridge = at(a, long * 0.62, -0.055);
      const load = (i * 5 + t * 3) % 4 ? snow : snow.clone().lerp(green, 0.6);
      triangle([[top, green], [l, green], [ridge, load]]);
      triangle([[top, green], [ridge, load], [m, green]]);
      triangle([[l, green], [tip, load], [ridge, load]]);
      triangle([[ridge, load], [tip, load], [m, green]]);
      // Unterseite im Schatten
      triangle([[l, dark], [m, dark], [tip, dark]]);
    }
  }
  const trunk = new THREE.CylinderGeometry(0.018, 0.032, 0.3, 6).translate(0, 0.12, 0).toNonIndexed();
  const bark = new THREE.Color('#4a3524');
  const points = trunk.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    position!.push(points.getX(i), points.getY(i), points.getZ(i));
    color!.push(bark.r, bark.g, bark.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position!), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(color!), 3));
  g.computeVertexNormals();
  return g;
}
