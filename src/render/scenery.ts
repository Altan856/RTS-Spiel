/** Palmen, Büsche, Steine und Kupferkristalle. */
import * as THREE from 'three';
import { MapRng } from '../core/rng';
import {
  CELL, cellAt, DECORATION_SEED, heightAt, HOMES, lakeField, ORE_AT, ORE_SPOTS, ROCK_CELLS, rockField, WORLD,
} from '../map/terrain';
import type { World } from '../sim/types';
import { createInstances, HIDDEN, pose } from './instances';
import { MODEL_MATERIAL } from './materials';
import { ModelBuilder, PALETTES } from './models/builder';

interface Prop {
  mesh: THREE.InstancedMesh;
  index: number;
  x: number;
  z: number;
  /** So weit ragt das Teil über seinen Standort hinaus. */
  reach: number;
  matrix: THREE.Matrix4;
  hidden: boolean;
}

type Spot = [x: number, z: number];

export class Scenery {
  private readonly props: Prop[] = [];
  private readonly ore: THREE.InstancedMesh;

  constructor(scene: THREE.Scene) {
    const rng = new MapRng(DECORATION_SEED);
    const spots = scatter(rng);
    const shadows = { castShadow: true, receiveShadow: true };
    for (const [geometry, list] of [
      [palm(), spots.palms],
      [bush(), spots.bushes],
      [rock(), spots.rocks],
    ] as const) {
      const mesh = createInstances(scene, geometry, MODEL_MATERIAL, list.length, shadows);
      list.forEach(([x, z], index) => {
        const s = 0.7 + rng.next() * 0.7;
        const stretch = s * (0.85 + rng.next() * 0.3);
        const matrix = pose(x, heightAt(x, z) - 0.05, z, s, stretch, s, 0, rng.next() * 7).clone();
        mesh.setMatrixAt(index, matrix);
        this.props.push({ mesh, index, x, z, reach: s * 1.5, matrix, hidden: false });
      });
    }
    this.ore = createInstances(scene, crystals(), MODEL_MATERIAL, ORE_SPOTS.length, shadows);
  }

  /** Deko unter Gebäuden und dicht daneben ausblenden, damit nichts in die Bodenplatte ragt. */
  updateProps(w: World): void {
    for (const p of this.props) {
      const reach = p.reach;
      const hidden = w.buildings.some((b) => {
        const half = (b.def.size * CELL) / 2 + reach;
        return !b.dead && Math.abs(p.x - b.x) < half && Math.abs(p.z - b.z) < half;
      });
      if (hidden === p.hidden) continue;
      p.hidden = hidden;
      p.mesh.setMatrixAt(p.index, hidden ? HIDDEN : p.matrix);
      p.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Kristalle schrumpfen mit dem Abbau. */
  updateOre(w: World): void {
    w.ore.forEach((o, i) => {
      const s = o.amount > 0 ? 0.55 + (0.65 * o.amount) / o.max : 0;
      this.ore.setMatrixAt(i, pose(o.x, heightAt(o.x, o.z) - 0.1, o.z, s, s, s, 0, i * 1.7));
    });
    this.ore.instanceMatrix.needsUpdate = true;
  }
}

/** Verteilt die Deko mit derselben Zufallsfolge wie der Prototyp. */
function scatter(rng: MapRng): { palms: Spot[]; bushes: Spot[]; rocks: Spot[] } {
  const palms: Spot[] = [];
  const bushes: Spot[] = [];
  const rocks: Spot[] = [];
  for (let i = 0; i < 2600; i++) {
    const x = rng.next() * WORLD;
    const z = rng.next() * WORLD;
    const cell = cellAt(x, z);
    const lake = lakeField(x / CELL, z / CELL);
    const cliff = rockField(x / CELL, z / CELL);
    if (ROCK_CELLS[cell] || ORE_AT[cell]! >= 0) continue;
    if (HOMES.some(([hx, hz]) => Math.hypot(x / CELL - hx - 0.5, z / CELL - hz - 0.5) < 4)) continue;
    const spot: Spot = [x, z];
    if (lake > -0.75 && rng.next() < 0.5 && palms.length < 70) palms.push(spot);
    else if (cliff > -0.6 && rng.next() < 0.3 && rocks.length < 150) rocks.push(spot);
    else if (rng.next() < 0.05 && bushes.length < 170) bushes.push(spot);
    if (cliff > -0.35 && rng.next() < 0.03) palms.push(spot);
  }
  return { palms, bushes, rocks };
}

const builder = (): ModelBuilder => new ModelBuilder(PALETTES[0]);

function palm(): THREE.BufferGeometry {
  const m = builder();
  for (let i = 0; i < 5; i++) {
    m.cylinder(0.17 - i * 0.015, 0.21 - i * 0.015, 0.95, 0.05 * i * i, 0.45 + i * 0.88, 0, '#8a6239', {
      rz: -0.06 * i,
      segments: 7,
    });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    for (let k = 0; k < 3; k++) {
      const out = 0.5 + k * 0.75;
      m.box(
        0.5 - 0.12 * k, 0.06, 1,
        0.8 + Math.sin(a) * out, 4.4 - 0.2 * k * k, Math.cos(a) * out,
        k % 2 ? '#5d8a35' : '#4a7a2e',
        { ry: a, rx: 0.18 + 0.35 * k, tx: 0.9 },
      );
    }
  }
  return m.build();
}

const bush = (): THREE.BufferGeometry =>
  builder()
    .add(new THREE.IcosahedronGeometry(0.55, 0), 0, 0.3, 0, '#7d8441')
    .add(new THREE.IcosahedronGeometry(0.4, 0), 0.5, 0.2, 0.2, '#959347')
    .add(new THREE.IcosahedronGeometry(0.35, 0), -0.35, 0.18, 0.4, '#6a7438')
    .build();

const rock = (): THREE.BufferGeometry =>
  builder()
    .add(new THREE.DodecahedronGeometry(0.8, 0), 0, 0.25, 0, '#b8683f')
    .add(new THREE.DodecahedronGeometry(0.45, 0), 0.9, 0.1, 0.3, '#d08a5c')
    .build();

const crystals = (): THREE.BufferGeometry =>
  builder()
    .add(new THREE.ConeGeometry(0.42, 2, 5), 0, 0.9, 0, '#38c4ad', { rz: 0.12 })
    .add(new THREE.ConeGeometry(0.33, 1.5, 5), 0.55, 0.6, 0.2, '#ef8a4c', { rz: -0.4 })
    .add(new THREE.ConeGeometry(0.3, 1.3, 5), -0.5, 0.55, 0.3, '#2aa792', { rz: 0.45 })
    .add(new THREE.ConeGeometry(0.28, 1.1, 5), 0.1, 0.5, -0.55, '#d9713a', { rx: -0.4 })
    .add(new THREE.DodecahedronGeometry(0.6, 0), 0, 0.05, 0, '#8a4a30')
    .build({ share: 0.6, value: 0.22 });
