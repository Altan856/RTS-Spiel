/** Straßen, Kreuzungen, Brücken und was am Straßenrand steht. Autos und Laternen gehören nur zur Kulisse: Panzer walzen sie nieder. */
import * as THREE from 'three';
import { MapRng } from '../core/rng';
import { TAU } from '../core/math';
import { DECK, SEA_LEVEL } from '../data/map';
import { BRIDGE_CELLS, CELL, cellAt, heightAt, MAP, roadDistance, STREETS, WORLD } from '../map/terrain';
import type { World } from '../sim/types';
import { roadTextures } from './arenaAssets';
import { withFog } from './fog';
import { InstanceBatch, pose } from './instances';
import { loadModel, type Model } from './models/assets';
import { surfaceMaterial } from './surface';
import { type Car, Traffic } from './traffic';
import { TRAFFIC } from '../data/life';

/** Straßen liegen knapp über dem Boden, Kreuzungen darüber. */
const LIFT = { country: 0.045, city: 0.05, junction: 0.075 };
const KERB = 0.95;

interface Piece {
  part: string;
  x: number;
  y: number;
  z: number;
  turn: number;
  /** Sekunden seit dem Umfallen oder Überrollen, null = heil. */
  fallen: number | null;
  /** Richtung, in die es fällt. */
  push: number;
}
const CARS = ['auto0', 'auto1', 'auto2', 'auto3', 'auto0', 'auto2', 'lieferwagen', 'bus'];
const isCar = (part: string): boolean => part.startsWith('auto') || part === 'bus' || part === 'lieferwagen';

/** Das Modell wird erst geladen, wenn eine Karte Straßen hat. */
let models: Promise<Model> | null = null;

export class Streets {
  private readonly meshes: THREE.Mesh[] = [];
  private readonly pieces: Piece[] = [];
  private batches: Map<string, InstanceBatch> | null = null;
  private gone = false;
  /** So viele Teile gehören fest zur Straße, danach kommen Wracks fahrender Autos. */
  private standing = 0;
  private checkIn = 0;
  private readonly traffic: Traffic | null = null;

  constructor(private readonly scene: THREE.Scene, private readonly onCrush: (x: number, y: number, z: number, car: boolean) => void) {
    if (!STREETS.roads.length) return;
    const material = roadMaterial();
    this.show(roadGeometry(), material, 0.7);
    if (STREETS.junctions.length) this.show(junctionGeometry(), material, 0.72);
    const bridges = bridgeGeometry();
    if (bridges) this.show(bridges, withFog(new THREE.MeshStandardMaterial({ color: '#a29f96', roughness: 0.9 })), 0, true);
    this.furnish(new MapRng(MAP.seed + 17));
    this.standing = this.pieces.length;
    this.traffic = new Traffic(new MapRng(MAP.seed + 23));
    void (models ??= loadModel('strasse')).then((m) => {
      if (this.gone) return;
      const paint = surfaceMaterial(m.maps);
      this.batches = new Map(Object.entries(m.parts).map(([name, part]) => [name, new InstanceBatch(scene, part.geometry, paint, { castShadow: true, receiveShadow: true }, 16)]));
    });
  }

  private show(geometry: THREE.BufferGeometry, material: THREE.Material, order: number, casts = false): void {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = order;
    mesh.receiveShadow = true;
    mesh.castShadow = casts;
    this.meshes.push(mesh);
    this.scene.add(mesh);
  }

  dispose(): void {
    this.gone = true;
    this.scene.remove(...this.meshes);
    for (const m of this.meshes) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    for (const b of this.batches?.values() ?? []) b.dispose();
  }

  /** Neue Partie: alles steht wieder. */
  reset(): void {
    this.pieces.length = this.standing;
    for (const p of this.pieces) p.fallen = null;
  }

  /* ---------- Straßenrand ---------- */

  private furnish(rng: MapRng): void {
    const put = (part: string, x: number, z: number, turn: number): void => {
      if (x < 6 || z < 6 || x > WORLD - 6 || z > WORLD - 6) return;
      this.pieces.push({ part, x, y: heightAt(x, z), z, turn, fallen: null, push: 0 });
    };
    const near = (x: number, z: number, d: number): boolean => STREETS.junctions.some((j) => Math.hypot(j.x * CELL - x, j.z * CELL - z) < d);
    for (const r of STREETS.roads) {
      let [left, side] = [6, 1];
      for (let i = 0; i + 1 < r.points.length; i++) {
        const [ax, az] = r.points[i]!.map((v) => v * CELL) as [number, number];
        const [bx, bz] = r.points[i + 1]!.map((v) => v * CELL) as [number, number];
        const length = Math.hypot(bx - ax, bz - az);
        const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
        const heading = Math.atan2(dx, dz);
        while (left < length) {
          side = -side;
          // Quer zur Straße: rechts der Fahrtrichtung ist (dz, -dx)
          const at = (out: number, along = 0): [number, number] => [ax + dx * (left + along) + dz * side * out, az + dz * (left + along) - dx * side * out];
          const inward = heading - (side * Math.PI) / 2;
          const half = r.half * CELL;
          const [px, pz] = at(half - 0.35);
          const free = !BRIDGE_CELLS[cellAt(px, pz)];
          if (r.city) {
            if (!near(px, pz, 5.4)) {
              put('laterne', px, pz, inward);
              // Parkende Autos auf der Fahrbahnseite des Bordsteins
              if (rng.next() < 0.62) {
                const [cx, cz] = at(half - KERB - 0.85, 4.2 + rng.next());
                if (!near(cx, cz, 9)) put(CARS[Math.floor(rng.next() * CARS.length)]!, cx, cz, heading + (side > 0 ? 0 : Math.PI) + (rng.next() - 0.5) * 0.06);
              }
              if (rng.next() < 0.22) put(rng.next() < 0.6 ? 'bank' : 'muell', ...at(half + 0.25, 2.2), inward);
            }
            left += 7.5;
          } else {
            const foot = at(half + 1.5);
            if (side > 0 && heightAt(...foot) > -0.25) put('mast', ...foot, heading);
            // Ab und zu ein liegen gebliebenes Fahrzeug
            if (free && rng.next() < 0.07) put(CARS[Math.floor(rng.next() * CARS.length)]!, ...at(half - 0.4), heading + (rng.next() - 0.5) * 0.7);
            left += 8;
          }
        }
        left -= length;
      }
    }
    for (const j of STREETS.junctions) {
      if (!j.city) continue;
      const d = j.half * CELL - 0.5;
      for (const k of [0, 2]) {
        const a = j.angle + Math.PI / 4 + (k * Math.PI) / 2;
        put('ampel', j.x * CELL + Math.sin(a) * d * 1.414, j.z * CELL + Math.cos(a) * d * 1.414, a + Math.PI * 0.75);
      }
    }
    for (const p of STREETS.parks) for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4;
      put('bank', p.x * CELL + Math.sin(a) * p.size * 0.6, p.z * CELL + Math.cos(a) * p.size * 0.6, a + Math.PI);
    }
  }

  /** Was unter Ketten und Räder gerät oder zu nah an einer Explosion steht, geht kaputt. */
  private crush(w: World): void {
    for (const p of this.pieces) {
      if (p.fallen !== null) continue;
      const reach = isCar(p.part) ? 1.1 : 0.35;
      for (const u of w.units) {
        if (u.def.armor !== 'vehicle' || u.speed < 0.5) continue;
        const [dx, dz] = [p.x - u.x, p.z - u.z];
        const far = u.radius + reach;
        if (Math.abs(dx) > far || Math.abs(dz) > far || dx * dx + dz * dz > far * far) continue;
        this.topple(p, u.heading);
        break;
      }
    }
  }

  private topple(p: Piece, push: number): void {
    p.fallen = 0;
    p.push = push;
    this.onCrush(p.x, p.y, p.z, isCar(p.part));
  }

  /** Stehende Laternen und fahrende Autos für die Beleuchtung am Abend. */
  *lanterns(): Iterable<readonly [number, number, number]> {
    for (const p of this.pieces) if (p.part === 'laterne' && p.fallen === null) yield [p.x, p.z, p.turn];
  }

  *headlights(): Iterable<readonly [number, number, number]> {
    for (const c of this.traffic?.cars ?? []) if (!c.gone) yield [c.x, c.z, c.heading];
  }

  /** Autos in der Nähe geben Gas. */
  scare(x: number, z: number): void {
    this.traffic?.scare(x, z);
  }

  blast(x: number, z: number, radius: number): void {
    this.traffic?.scare(x, z);
    for (const c of this.traffic?.cars ?? []) if (!c.gone && Math.hypot(c.x - x, c.z - z) < radius) this.wreck(c, Math.atan2(c.x - x, c.z - z));
    for (const p of this.pieces) if (p.fallen === null && Math.hypot(p.x - x, p.z - z) < radius) this.topple(p, Math.atan2(p.x - x, p.z - z));
  }

  /** Ein fahrendes Auto wird zum Wrack. */
  private wreck(c: Car, push: number): void {
    c.gone = TRAFFIC.replaceAfter;
    // Alte Wracks verschwinden, wenn es zu viele werden
    if (this.pieces.length > this.standing + 24) this.pieces.splice(this.standing, 1);
    const p: Piece = { part: c.part, x: c.x, y: heightAt(c.x, c.z), z: c.z, turn: c.heading, fallen: null, push: 0 };
    this.pieces.push(p);
    this.topple(p, push);
  }

  draw(w: World, dt: number, inView: (x: number, z: number) => boolean): void {
    if (!this.batches) return;
    this.checkIn -= dt;
    if (this.checkIn <= 0) {
      this.checkIn = 0.1;
      this.crush(w);
    }
    if (dt > 0) this.traffic?.update(w, dt, inView, (c, push) => this.wreck(c, push));
    for (const b of this.batches.values()) b.begin();
    for (const c of this.traffic?.cars ?? []) if (!c.gone && inView(c.x, c.z)) this.batches.get(c.part)!.push(pose(c.x, heightAt(c.x, c.z), c.z, 1, 1, 1, 0, c.heading));
    for (const p of this.pieces) {
      if (p.fallen !== null) p.fallen += dt;
      if (!inView(p.x, p.z)) continue;
      const batch = this.batches.get(p.part)!;
      if (p.fallen === null) batch.push(pose(p.x, p.y, p.z, 1, 1, 1, 0, p.turn));
      else if (isCar(p.part)) {
        // Plattgedrückt, leicht verdreht
        const k = Math.min(1, p.fallen * 5);
        batch.push(pose(p.x, p.y - 0.04 * k, p.z, 1 + 0.14 * k, 1 - 0.62 * k, 1 + 0.06 * k, 0.03 * k, p.turn + 0.09 * k, 0.05 * k));
      } else {
        // Kippt in Fahrtrichtung um und federt einmal nach
        const t = Math.min(1, p.fallen * 1.9);
        const lean = (t * t - Math.sin(Math.min(1, Math.max(0, p.fallen - 0.53) * 4) * Math.PI) * 0.05) * 1.5;
        const m = pose(p.x, p.y, p.z, 1, 1, 1, lean, p.push).clone();
        batch.push(m.multiply(pose(0, 0, 0, 1, 1, 1, 0, p.turn - p.push)));
      }
    }
    for (const b of this.batches.values()) b.end();
  }
}

/* ---------- Flächen ---------- */

class Builder {
  private readonly position: number[] = [];
  /** x: Meter quer zur Mitte, y: Meter entlang, z: Art (0 Landstraße, 1 Stadtstraße, 2 Kreuzung, 3 Zebrastreifen), w: halbe Breite. */
  private readonly lane: number[] = [];
  private readonly index: number[] = [];

  vertex(x: number, y: number, z: number, lane: readonly [number, number, number, number]): number {
    this.position.push(x, y, z);
    this.lane.push(...lane);
    return this.position.length / 3 - 1;
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.index.push(a, b, c, a, c, d);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('lane', new THREE.Float32BufferAttribute(this.lane, 4));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}

/** Band entlang jeder Straße, das dem Gelände folgt. */
function roadGeometry(): THREE.BufferGeometry {
  const g = new Builder();
  for (const r of STREETS.roads) {
    const half = r.half * CELL;
    // Landstraßen franzen am Rand in den Sand aus und sind deshalb etwas breiter
    const wide = r.city ? half : half + 0.7;
    const across = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1];
    const points = r.points.map(([x, z]) => new THREE.Vector2(x * CELL, z * CELL));
    let way = 0;
    let before: number[] | null = null;
    for (let i = 0; i + 1 < points.length; i++) {
      const [a, b] = [points[i]!, points[i + 1]!];
      const length = a.distanceTo(b);
      const n = Math.max(1, Math.round(length / 0.75));
      const dir = (k: number): THREE.Vector2 => points[Math.min(points.length - 1, k + 1)]!.clone().sub(points[Math.max(0, k)]!).normalize();
      for (let s = i ? 1 : 0; s <= n; s++) {
        const t = s / n;
        const p = a.clone().lerp(b, t);
        const d = dir(i).lerp(t > 0.5 ? dir(Math.min(points.length - 2, i + 1)) : dir(Math.max(0, i - 1)), Math.abs(t - 0.5)).normalize();
        // Auf der Brücke liegt die Fahrbahn über die ganze Breite eben und endet am Geländer
        const deck = BRIDGE_CELLS[cellAt(p.x, p.y)] === 1;
        const reach = deck ? half : wide;
        const row = across.map((u) => {
          const [x, z] = [p.x + d.y * u * reach, p.y - d.x * u * reach];
          const y = deck ? DECK : heightAt(Math.max(0, Math.min(WORLD, x)), Math.max(0, Math.min(WORLD, z)));
          return g.vertex(x, y + (r.city ? LIFT.city : LIFT.country), z, [u * reach, way + length * t, r.city ? 1 : 0, half]);
        });
        if (before) for (let k = 0; k + 1 < row.length; k++) g.quad(before[k + 1]!, before[k]!, row[k]!, row[k + 1]!);
        before = row;
      }
      way += length;
    }
  }
  return g.build();
}

/** Kreuzungen: glatter Asphalt ohne Mittellinie, Zebrastreifen vor jeder Einmündung. */
function junctionGeometry(): THREE.BufferGeometry {
  const g = new Builder();
  for (const j of STREETS.junctions) {
    const [cx, cz] = [j.x * CELL, j.z * CELL];
    const [sin, cos] = [Math.sin(j.angle), Math.cos(j.angle)];
    const patch = (x0: number, z0: number, x1: number, z1: number, kind: 2 | 3, turned: boolean): void => {
      const n = 4;
      const ids: number[][] = [];
      for (let a = 0; a <= n; a++) {
        ids.push([]);
        for (let b = 0; b <= n; b++) {
          const [lx, lz] = [x0 + ((x1 - x0) * a) / n, z0 + ((z1 - z0) * b) / n];
          const [x, z] = [cx + lx * cos + lz * sin, cz + lz * cos - lx * sin];
          ids[a]!.push(g.vertex(x, heightAt(x, z) + LIFT.junction, z, turned ? [lz, lx, kind, 3] : [lx, lz, kind, 3]));
        }
      }
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) g.quad(ids[a]![b]!, ids[a]![b + 1]!, ids[a + 1]![b + 1]!, ids[a + 1]![b]!);
    };
    const inner = j.half * CELL - (j.city ? KERB : 0.2);
    patch(-inner, -inner, inner, inner, 2, false);
    for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
      const [ox, oz] = [dx * cos + dz * sin, dz * cos - dx * sin];
      const out = j.half + 2;
      if (roadDistance(j.x + ox * out, j.z + oz * out) > -1) continue;
      const [near, far] = [inner - 0.02, inner + 2.6];
      if (dz) patch(-inner, dz > 0 ? near : -far, inner, dz > 0 ? far : -near, j.city ? 3 : 2, false);
      else patch(dx > 0 ? near : -far, -inner, dx > 0 ? far : -near, inner, j.city ? 3 : 2, true);
    }
  }
  return g.build();
}

/** Fahrbahnplatte, Geländer und Pfeiler überall dort, wo die Straße über Wasser führt. */
function bridgeGeometry(): THREE.BufferGeometry | null {
  const boxes: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, turn: number): void => {
    boxes.push(new THREE.BoxGeometry(w, h, d).rotateY(turn).translate(x, y, z));
  };
  for (const r of STREETS.roads) {
    let way = 0;
    for (let i = 0; i + 1 < r.points.length; i++) {
      const [ax, az] = r.points[i]!.map((v) => v * CELL) as [number, number];
      const [bx, bz] = r.points[i + 1]!.map((v) => v * CELL) as [number, number];
      const length = Math.hypot(bx - ax, bz - az);
      const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
      const turn = Math.atan2(dx, dz);
      const n = Math.max(1, Math.round(length / 1.5));
      for (let s = 0; s < n; s++, way++) {
        const [x, z] = [ax + dx * ((s + 0.5) / n) * length, az + dz * ((s + 0.5) / n) * length];
        if (!BRIDGE_CELLS[cellAt(x, z)]) continue;
        const [half, step] = [r.half * CELL, length / n + 0.12];
        box(half * 2 + 0.5, 0.42, step, x, DECK - 0.2, z, turn);
        for (const side of [-1, 1]) {
          const [ox, oz] = [x + dz * side * (half + 0.12), z - dx * side * (half + 0.12)];
          box(0.22, 0.2, step, ox, DECK + 0.08, oz, turn);
          box(0.09, 0.62, 0.09, ox, DECK + 0.45, oz, turn);
          for (const y of [0.42, 0.74]) box(0.06, 0.06, step, ox, DECK + y, oz, turn);
          // Längsträger
          box(0.4, 0.45, step, x + dz * side * half * 0.55, DECK - 0.6, z - dx * side * half * 0.55, turn);
        }
        if (way % 5 === 0) {
          box(half * 2 - 0.4, 0.5, 0.9, x, DECK - 1.0, z, turn);
          for (const side of [-1, 1]) box(1.0, 3.4, 0.8, x + dz * side * half * 0.6, SEA_LEVEL - 1.6, z - dx * side * half * 0.6, turn);
        }
      }
    }
  }
  if (!boxes.length) return null;
  const [position, normal]: number[][] = [[], []];
  for (const b of boxes) {
    const flat = b.toNonIndexed();
    position!.push(...flat.getAttribute('position').array);
    normal!.push(...flat.getAttribute('normal').array);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position!, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal!, 3));
  return g;
}

/** Asphalt und Gehwegplatten aus Fotoscans, Markierungen, Flicken und Ölspuren aus dem Shader. */
function roadMaterial(): THREE.Material {
  const material = new THREE.MeshStandardMaterial({ roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return withFog(material, undefined, {
    key: 'strasse',
    patch: (shader) => {
      Object.assign(shader.uniforms, roadTextures());
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 lane;\nvarying vec4 vLane;\nvarying vec2 vGround;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLane = lane; vGround = position.xz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D asphalt;
          uniform sampler2D asphaltRelief;
          uniform sampler2D paving;
          uniform sampler2D pavingRelief;
          varying vec4 vLane;
          varying vec2 vGround;
          float roadHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
          float roadNoise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3. - 2. * f);
            return mix(mix(roadHash(i), roadHash(i + vec2(1., 0.)), f.x), mix(roadHash(i + vec2(0., 1.)), roadHash(i + 1.), f.x), f.y);
          }
          float stripe(float d, float w) { float e = fwidth(d) + .004; return 1. - smoothstep(w - e, w + e, abs(d)); }`)
        .replace('#include <map_fragment>', `
          float side = abs(vLane.x);
          float kind = vLane.z;
          float grain = roadNoise(vGround * .35) * .6 + roadNoise(vGround * 1.7) * .4;
          vec4 tone = texture2D(asphalt, vGround * .16);
          vec4 rel = texture2D(asphaltRelief, vGround * .16);
          vec3 road = tone.rgb * mix(.72, 1.18, grain);
          // Geteerte Flicken und dunkle Fahrspuren
          float patches = step(.86, roadNoise(floor(vec2(vLane.x * .45, vLane.y * .16)) * 7.3 + 3.)) * step(kind, 1.5);
          road *= 1. - patches * .28;
          road *= 1. - .16 * (stripe(side - 1.2, .55) + stripe(side - 2.6, .4)) * step(kind, 1.5);
          float crack = smoothstep(.022, .0, abs(roadNoise(vGround * vec2(2.3, 1.1) + 7.) * .7 + roadNoise(vGround * 5.) * .3 - .5)) * smoothstep(.6, .85, roadNoise(vGround * .22));
          road *= 1. - crack * .38;
          vec3 paint = vec3(.78, .77, .72);
          float worn = smoothstep(.12, .5, roadNoise(vGround * 3.1) + grain * .35);
          float mark = 0.;
          float rough = rel.b;
          float cover = 1.;
          if (kind < .5) {
            mark = max(stripe(vLane.x, .06) * step(fract(vLane.y / 4.6), .5), stripe(side - (vLane.w - .32), .05));
            // Rand franst in den Sand aus
            cover = 1. - smoothstep(-.25, .55, side - vLane.w + (roadNoise(vGround * 1.3) - .5) * 1.1);
            road = mix(road, vec3(.42, .33, .23) * (.8 + grain * .4), smoothstep(-.9, .3, side - vLane.w + (grain - .5)) * .75);
          } else if (kind < 1.5) {
            float kerb = vLane.w - ${KERB.toFixed(2)};
            mark = stripe(vLane.x, .06) * step(fract(vLane.y / 4.6), .5);
            // Parkbuchten
            mark = max(mark, stripe(side - (kerb - 1.75), .035) * .8);
            if (side > kerb) {
              vec4 slab = texture2D(paving, vGround * .3);
              rel = texture2D(pavingRelief, vGround * .3);
              road = slab.rgb * mix(.75, 1.12, grain);
              float edge = smoothstep(kerb + .2, kerb + .16, side);
              road = mix(road, vec3(.5, .49, .47), edge);
              road *= mix(.35, 1., smoothstep(0., .06, side - kerb));
              mark = 0.;
            } else road *= mix(.62, 1., smoothstep(0., .5, kerb - side));
          } else if (kind > 2.5) {
            float bar = step(fract(vLane.x / 1.05 + .25), .5);
            float along = abs(vLane.y);
            mark = bar * smoothstep(3.55, 3.6, along) * smoothstep(5.25, 5.2, along);
          }
          road = mix(road, paint * mix(.7, 1., grain), clamp(mark, 0., 1.) * worn * .85);
          diffuseColor.rgb = road;
          diffuseColor.a = cover;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.62, .95, rough);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4((rel.x * 2. - 1.) * .55, 0., -(rel.y * 2. - 1.) * .55, 0.)).xyz);')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(.7, 1., rel.a);');
    },
  });
}
