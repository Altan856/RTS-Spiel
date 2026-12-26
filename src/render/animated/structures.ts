/** Flugzeuge: Hubschrauber mit drehendem Rotor und Kampfjets mit einziehbarem Fahrwerk. */
import * as THREE from 'three';
import type { Team } from '../../sim/types';
import { InstanceBatch, pose } from '../instances';
import { mapsFor, type Model } from '../models/assets';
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
    for (const team of [0, 1] as const) {
      for (const burnt of [false, true]) {
        const material = surfaceMaterial(mapsFor(model, team), { burnt });
        this.batches[`${team}/${burnt}`] = {
          body: new InstanceBatch(scene, model.parts[bodyName]!.geometry, material, SHADOWS, 4),
          top: topPart ? new InstanceBatch(scene, topPart.geometry, material, SHADOWS, 4) : null,
        };
      }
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
    const b = this.batches[`${team}/${burnt}`]!;
    pose(x, y, z, 1, 1, 1, pitch, heading, roll, base);
    b.body.push(base);
    if (b.top && this.pivot) b.top.push(pose(this.pivot.x, this.pivot.y, this.pivot.z, 1, 1, 1, 0, angle, 0, top).premultiply(base));
  }
}

/** Kampfjet. Das Fahrwerk ist nur am Boden und kurz davor oder danach zu sehen. */
export class JetRenderer {
  private readonly batches: Record<string, { hull: InstanceBatch; gear: InstanceBatch }> = {};

  constructor(scene: THREE.Scene, model: Model) {
    for (const team of [0, 1] as const) {
      for (const burnt of [false, true]) {
        const material = surfaceMaterial(mapsFor(model, team), { burnt });
        this.batches[`${team}/${burnt}`] = {
          hull: new InstanceBatch(scene, model.parts.hull!.geometry, material, SHADOWS, 4),
          gear: new InstanceBatch(scene, model.parts.gear!.geometry, material, SHADOWS, 4),
        };
      }
    }
  }

  begin(): void {
    for (const b of Object.values(this.batches)) for (const p of Object.values(b)) p.begin();
  }

  end(): void {
    for (const b of Object.values(this.batches)) for (const p of Object.values(b)) p.end();
  }

  draw(team: Team, x: number, y: number, z: number, pitch: number, heading: number, roll: number, gear: boolean, burnt = false, scale = 1): void {
    const b = this.batches[`${team}/${burnt}`]!;
    pose(x, y, z, scale, scale, scale, pitch, heading, roll, base);
    b.hull.push(base);
    if (gear) b.gear.push(base);
  }
}

/** Schiff: Rumpf und drehbarer Turm, mit eigenem Material für den Untergang. */
export class ShipRenderer {
  private readonly batches: Record<string, { hull: InstanceBatch; turret: InstanceBatch | null }> = {};
  private readonly pivot: THREE.Vector3 | null;

  constructor(scene: THREE.Scene, model: Model) {
    const { hull, turret } = model.parts;
    this.pivot = turret?.at ?? null;
    for (const team of [0, 1] as const) {
      for (const burnt of [false, true]) {
        const material = surfaceMaterial(mapsFor(model, team), { burnt });
        this.batches[`${team}/${burnt}`] = {
          hull: new InstanceBatch(scene, hull!.geometry, material, SHADOWS, 4),
          turret: turret ? new InstanceBatch(scene, turret.geometry, material, SHADOWS, 4) : null,
        };
      }
    }
  }

  begin(): void {
    for (const b of Object.values(this.batches)) {
      b.hull.begin();
      b.turret?.begin();
    }
  }

  end(): void {
    for (const b of Object.values(this.batches)) {
      b.hull.end();
      b.turret?.end();
    }
  }

  /** `turret`: Drehung gegenüber dem Rumpf. */
  draw(team: Team, x: number, y: number, z: number, pitch: number, heading: number, roll: number, turret: number, burnt = false): void {
    const b = this.batches[`${team}/${burnt}`]!;
    pose(x, y, z, 1, 1, 1, pitch, heading, roll, base);
    b.hull.push(base);
    if (b.turret && this.pivot) b.turret.push(pose(this.pivot.x, this.pivot.y, this.pivot.z, 1, 1, 1, 0, turret, 0, top).premultiply(base));
  }
}
