/** Flugzeuge: Hubschrauber mit drehendem Rotor und Kampfjets mit einziehbarem Fahrwerk. */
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
  private readonly batches: Record<string, { body: InstanceBatch; top: InstanceBatch | null }> = {};
  private readonly pivot: THREE.Vector3 | null;

  constructor(scene: THREE.Scene, model: Model, bodyName: string, topName: string) {
    const topPart = model.parts[topName];
    this.pivot = topPart?.at ?? null;
    for (const burnt of [false, true]) {
      const material = surfaceMaterial(model.maps, { burnt });
      this.batches[`${burnt}`] = {
        body: new InstanceBatch(scene, model.parts[bodyName]!.geometry, material, SHADOWS, 4),
        top: topPart ? new InstanceBatch(scene, topPart.geometry, material, SHADOWS, 4) : null,
      };
    }
  }

  begin(): void {
    for (const b of Object.values(this.batches)) {
      b.body.begin();
      b.top?.begin();
    }
  }

  end(): void {
    for (const b of Object.values(this.batches)) {
      b.body.end();
      b.top?.end();
    }
  }

  draw(team: Team, x: number, y: number, z: number, pitch: number, heading: number, roll: number, angle: number, burnt = false): void {
    const b = this.batches[`${burnt}`]!;
    paintFor(team);
    pose(x, y, z, 1, 1, 1, pitch, heading, roll, base);
    b.body.push(base);
    if (b.top && this.pivot) b.top.push(pose(this.pivot.x, this.pivot.y, this.pivot.z, 1, 1, 1, 0, angle, 0, top).premultiply(base));
  }
}

/** Kampfjet. Das Fahrwerk ist nur am Boden und kurz davor oder danach zu sehen. */
export class JetRenderer {
  private readonly batches: Record<string, { hull: InstanceBatch; gear: InstanceBatch }> = {};

  constructor(scene: THREE.Scene, model: Model) {
    for (const burnt of [false, true]) {
      const material = surfaceMaterial(model.maps, { burnt });
      this.batches[`${burnt}`] = {
        hull: new InstanceBatch(scene, model.parts.hull!.geometry, material, SHADOWS, 4),
        gear: new InstanceBatch(scene, model.parts.gear!.geometry, material, SHADOWS, 4),
      };
    }
  }

  begin(): void {
    for (const b of Object.values(this.batches)) for (const p of Object.values(b)) p.begin();
  }

  end(): void {
    for (const b of Object.values(this.batches)) for (const p of Object.values(b)) p.end();
  }

  draw(team: Team, x: number, y: number, z: number, pitch: number, heading: number, roll: number, gear: boolean, burnt = false, scale = 1): void {
    const b = this.batches[`${burnt}`]!;
    paintFor(team);
    pose(x, y, z, scale, scale, scale, pitch, heading, roll, base);
    b.hull.push(base);
    if (gear) b.gear.push(base);
  }
}

/** Schiff: Rumpf, Hauptturm und beliebig viele weitere Geschütze, mit eigenem Material für den Untergang. */
export class ShipRenderer {
  private readonly batches: Record<string, Map<string, InstanceBatch>> = {};
  private readonly pivot: THREE.Vector3 | null;

  constructor(scene: THREE.Scene, model: Model) {
    this.pivot = model.parts.turret?.at ?? null;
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
  draw(team: Team, x: number, y: number, z: number, pitch: number, heading: number, roll: number, turret: number, mounts: readonly MountDef[] = [], angles: (i: number) => number = () => 0, burnt = false, recoil: (i: number) => number = () => 0, ramp = 0): void {
    const parts = this.batches[`${burnt}`]!;
    paintFor(team);
    pose(x, y, z, 1, 1, 1, pitch, heading, roll, base);
    parts.get('hull')!.push(base);
    if (this.pivot) parts.get('turret')?.push(pose(this.pivot.x - Math.sin(turret) * recoil(-1), this.pivot.y, this.pivot.z - Math.cos(turret) * recoil(-1), 1, 1, 1, 0, turret, 0, top).premultiply(base));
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
