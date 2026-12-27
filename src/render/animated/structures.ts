/** Flugzeuge: Hubschrauber mit drehendem Rotor und Kampfjets mit einziehbarem Fahrwerk. */
import { AIRLIFT } from '../../data/airlift';
import * as THREE from 'three';
import { LANDING, type MountDef } from '../../data/ships';
import type { Team } from '../../sim/types';
import { InstanceBatch, paintFor, pose } from '../instances';
import { type Model } from '../models/assets';
import { surfaceMaterial } from '../surface';

const SHADOWS = { castShadow: true, receiveShadow: true };
const base = new THREE.Matrix4();
const top = new THREE.Matrix4();

/** Rumpf mit einem Oberteil, das sich um die eigene Achse dreht. */
export class SpinningModel {
  private readonly batches: Record<string, { body: InstanceBatch; tops: InstanceBatch[]; tail: InstanceBatch | null }> = {};
  private readonly tailAt: THREE.Vector3 | null;
  private readonly pivots: THREE.Vector3[];

  constructor(scene: THREE.Scene, model: Model, bodyName: string, topName: string, private readonly propeller = false) {
    // Weitere Drehteile heißen wie das erste mit einer 2, 3 oder 4 am Ende
    const topParts = [topName, `${topName}2`, `${topName}3`, `${topName}4`].flatMap((name) => model.parts[name] ?? []);
    this.pivots = topParts.map((p) => p.at);
    this.tailAt = model.parts.heck?.at ?? null;
    for (const burnt of [false, true]) {
      const material = surfaceMaterial(model.maps, { burnt });
      this.batches[`${burnt}`] = {
        body: new InstanceBatch(scene, model.parts[bodyName]!.geometry, material, SHADOWS, 4),
        tops: topParts.map((p) => new InstanceBatch(scene, p.geometry, material, SHADOWS, 4)),
        tail: model.parts.heck ? new InstanceBatch(scene, model.parts.heck.geometry, material, SHADOWS, 4) : null,
      };
    }
  }

  begin(): void {
    for (const b of Object.values(this.batches)) {
      b.body.begin();
      for (const t of b.tops) t.begin();
      b.tail?.begin();
    }
  }

  end(): void {
    for (const b of Object.values(this.batches)) {
      b.body.end();
      for (const t of b.tops) t.end();
      b.tail?.end();
    }
  }

  draw(team: Team, x: number, y: number, z: number, pitch: number, heading: number, roll: number, angle: number, burnt = false): void {
    const b = this.batches[`${burnt}`]!;
    paintFor(team);
    pose(x, y, z, 1, 1, 1, pitch, heading, roll, base);
    b.body.push(base);
    this.pivots.forEach((p, i) => {
      const turn = i % 2 ? -angle : angle;
      b.tops[i]!.push(pose(p.x, p.y, p.z, 1, 1, 1, 0, this.propeller ? 0 : turn, this.propeller ? turn : 0, top).premultiply(base));
    });
    // Der Heckrotor läuft viel schneller als der Hauptrotor
    if (b.tail && this.tailAt) b.tail.push(pose(this.tailAt.x, this.tailAt.y, this.tailAt.z, 1, 1, 1, angle * 3.7, 0, 0, top).premultiply(base));
  }
}

/** Transportflugzeug: Propeller oder Schaufelräder, Heckrampe und einziehbares Fahrwerk. */
export class FreighterRenderer {
  private readonly parts: Map<string, InstanceBatch>;
  /** Derselbe Rumpf verkohlt, für Abstürze. */
  private readonly burnt: InstanceBatch;
  private readonly rotors: [string, THREE.Vector3][];
  private readonly hinge: THREE.Vector3;

  constructor(scene: THREE.Scene, model: Model) {
    const material = surfaceMaterial(model.maps);
    this.parts = new Map(Object.entries(model.parts).map(([name, part]) => [name, new InstanceBatch(scene, part!.geometry, material, SHADOWS, 4)]));
    this.burnt = new InstanceBatch(scene, model.parts.hull!.geometry, surfaceMaterial(model.maps, { burnt: true }), SHADOWS, 2);
    this.rotors = Object.entries(model.parts).filter(([name]) => name.startsWith('rotor')).map(([name, part]) => [name, part!.at]);
    this.hinge = model.parts.klappe!.at;
  }

  begin(): void {
    this.burnt.begin();
    for (const b of this.parts.values()) b.begin();
  }

  end(): void {
    this.burnt.end();
    for (const b of this.parts.values()) b.end();
  }

  /** Abgeschossen: ohne Klappe und Fahrwerk, `spin` = Drehung der Triebwerke, die noch laufen (die ersten `running`). */
  drawWreck(team: Team, x: number, y: number, z: number, pitch: number, heading: number, roll: number, charred: boolean, spin: number, running: number): void {
    paintFor(team);
    pose(x, y, z, 1, 1, 1, pitch, heading, roll, base);
    (charred ? this.burnt : this.parts.get('hull')!).push(base);
    this.rotors.slice(0, running).forEach(([name, at], i) => this.parts.get(name)!.push(pose(at.x, at.y, at.z, 1, 1, 1, 0, 0, i % 2 ? -spin : spin, top).premultiply(base)));
  }

  /** `door`: Rampe 0 = zu, 1 = offen. `wheels`: Fahrwerk 0 = eingefahren. */
  draw(team: Team, x: number, y: number, z: number, pitch: number, heading: number, roll: number, spin: number, door: number, wheels: number): void {
    paintFor(team);
    pose(x, y, z, 1, 1, 1, pitch, heading, roll, base);
    this.parts.get('hull')!.push(base);
    const { closed, open } = AIRLIFT.door;
    this.parts.get('klappe')!.push(pose(this.hinge.x, this.hinge.y, this.hinge.z, 1, 1, 1, closed + (open - closed) * door, 0, 0, top).premultiply(base));
    if (wheels > 0.02) this.parts.get('gear')!.push(pose(0, (1 - wheels) * 0.85, 0, 1, 1, 1, 0, 0, 0, top).premultiply(base));
    this.rotors.forEach(([name, at], i) => this.parts.get(name)!.push(pose(at.x, at.y, at.z, 1, 1, 1, 0, 0, i % 2 ? -spin : spin, top).premultiply(base)));
  }
}

/** Kampfjet. Das Fahrwerk ist nur am Boden und kurz davor oder danach zu sehen. */
export class JetRenderer {
  private readonly batches: Record<string, { hull: InstanceBatch; gear: InstanceBatch; prop: InstanceBatch | null }> = {};
  /** Nabe des Propellers, wenn es einer ist. */
  private readonly hub: THREE.Vector3 | null;

  constructor(scene: THREE.Scene, model: Model) {
    this.hub = model.parts.rotor?.at ?? null;
    for (const burnt of [false, true]) {
      const material = surfaceMaterial(model.maps, { burnt });
      this.batches[`${burnt}`] = {
        hull: new InstanceBatch(scene, model.parts.hull!.geometry, material, SHADOWS, 4),
        gear: new InstanceBatch(scene, model.parts.gear!.geometry, material, SHADOWS, 4),
        prop: model.parts.rotor ? new InstanceBatch(scene, model.parts.rotor.geometry, material, SHADOWS, 4) : null,
      };
    }
  }

  begin(): void {
    for (const b of Object.values(this.batches)) for (const p of Object.values(b)) p?.begin();
  }

  end(): void {
    for (const b of Object.values(this.batches)) for (const p of Object.values(b)) p?.end();
  }

  draw(team: Team, x: number, y: number, z: number, pitch: number, heading: number, roll: number, gear: boolean, burnt = false, scale = 1, spin = 0): void {
    const b = this.batches[`${burnt}`]!;
    paintFor(team);
    pose(x, y, z, scale, scale, scale, pitch, heading, roll, base);
    b.hull.push(base);
    if (gear) b.gear.push(base);
    if (b.prop && this.hub) b.prop.push(pose(this.hub.x, this.hub.y, this.hub.z, 1, 1, 1, 0, 0, spin, top).premultiply(base));
  }
}

/** Schiff: Rumpf, Hauptturm und beliebig viele weitere Geschütze, mit eigenem Material für den Untergang. */
export class ShipRenderer {
  private readonly batches: Record<string, Map<string, InstanceBatch>> = {};
  private readonly pivot: THREE.Vector3 | null;
  /** Suchradare an den Masten, sie drehen sich ständig. */
  private readonly radars: [string, THREE.Vector3][];
  /** Uhr der Darstellung, wird vor dem Zeichnen gesetzt. */
  time = 0;

  constructor(scene: THREE.Scene, model: Model) {
    this.pivot = model.parts.turret?.at ?? null;
    this.radars = Object.entries(model.parts).filter(([name]) => name.startsWith('radar')).map(([name, part]) => [name, part!.at]);
    for (const burnt of [false, true]) {
      const material = surfaceMaterial(model.maps, { burnt });
      this.batches[`${burnt}`] = new Map(Object.entries(model.parts).map(([name, part]) => [name, new InstanceBatch(scene, part!.geometry, material, SHADOWS, 4)]));
    }
  }

  begin(): void {
    for (const parts of Object.values(this.batches)) for (const b of parts.values()) b.begin();
  }

  end(): void {
    for (const parts of Object.values(this.batches)) for (const b of parts.values()) b.end();
  }

  /** `turret`: Drehung des Hauptturms gegenüber dem Rumpf, `angles`: dasselbe für jedes Geschütz aus `mounts`. `recoil`: Rücklauf je Geschütz, −1 = Hauptturm. */
  draw(team: Team, x: number, y: number, z: number, pitch: number, heading: number, roll: number, turret: number, mounts: readonly MountDef[] = [], angles: (i: number) => number = () => 0, burnt = false, recoil: (i: number) => number = () => 0, ramp = 0, seed = 0): void {
    const parts = this.batches[`${burnt}`]!;
    paintFor(team);
    pose(x, y, z, 1, 1, 1, pitch, heading, roll, base);
    parts.get('hull')!.push(base);
    if (this.pivot) parts.get('turret')?.push(pose(this.pivot.x - Math.sin(turret) * recoil(-1), this.pivot.y, this.pivot.z - Math.cos(turret) * recoil(-1), 1, 1, 1, 0, turret, 0, top).premultiply(base));
    this.radars.forEach(([name, at], i) => parts.get(name)!.push(pose(at.x, at.y, at.z, 1, 1, 1, 0, (burnt ? 0 : this.time * (i ? -2.6 : 1.9)) + seed * 1.7, 0, top).premultiply(base)));
    // Bugklappe: 0 = zu, 1 = liegt auf dem Strand
    const { at: [rx, ry, rz], closed, open } = LANDING.ramp;
    parts.get('klappe')?.push(pose(rx, ry, rz, 1, 1, 1, closed + (open - closed) * ramp, 0, 0, top).premultiply(base));
    mounts.forEach(({ part, at }, i) => {
      if (!part) return;
      const [a, back] = [angles(i), recoil(i)];
      parts.get(part === 'turm' ? 'turret' : part)?.push(pose(at[0] - Math.sin(a) * back, at[2], at[1] - Math.cos(a) * back, 1, 1, 1, 0, a, 0, top).premultiply(base));
    });
  }
}
