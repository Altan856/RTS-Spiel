/** Kraftwerk: wächst Teil für Teil, mit Gerüst und arbeitendem Kran. */
import * as THREE from 'three';
import { smoothstep } from '../../core/math';
import { CRANE } from '../../data/construction';
import type { Team } from '../../sim/types';
import { type Deform, shadowMaterial } from '../fog';
import { InstanceBatch, pose } from '../instances';
import { mapsFor, type Model } from '../models/assets';
import { surfaceMaterial } from '../surface';
import { craneAt } from './crane';

const PHASES: Deform = {
  key: 'bauphasen',
  code: `
    attribute vec4 _a; // Beginn, Ende, Fußhöhe, Fallhöhe
    attribute vec2 _b; // Abbau: Beginn, Ende
    attribute float iProgress;
    void deform(inout vec3 p, inout vec3 n) {
      glowScale = smoothstep(.965, .995, iProgress);
      // Noch nicht da oder schon abgebaut: alle Ecken in einen Punkt, dann ist nichts zu sehen
      if (iProgress < _a.x || iProgress >= _b.y) { p = vec3(0., -3., 0.); return; }
      float k = _a.y > _a.x ? clamp((iProgress - _a.x) / (_a.y - _a.x), 0., 1.) : 1.;
      k = 1. - (1. - k) * (1. - k);
      if (_a.w > 0.) p.y += (1. - k) * _a.w;
      else p.y = _a.z + (p.y - _a.z) * k;
      float gone = clamp((iProgress - _b.x) / max(_b.y - _b.x, .001), 0., 1.);
      p.y = _a.z + (p.y - _a.z) * (1. - gone * gone);
    }`,
};

const PLANT_PARTS = ['building', 'site', 'mast', 'jib', 'trolley', 'cable', 'hook', 'ring'] as const;
type Part = (typeof PLANT_PARTS)[number];

export class PlantRenderer {
  private readonly batches: [Record<Part, InstanceBatch>, Record<Part, InstanceBatch>];

  constructor(scene: THREE.Scene, model: Model) {
    const depthMaterial = shadowMaterial(PHASES);
    const shadows = { castShadow: true, receiveShadow: true };
    const batches = (team: Team): Record<Part, InstanceBatch> => {
      const phased = surfaceMaterial(mapsFor(model, team), { deform: PHASES });
      const plain = surfaceMaterial(mapsFor(model, team));
      return Object.fromEntries(
        PLANT_PARTS.map((name) => {
          const { geometry } = model.parts[name]!;
          const grows = name === 'building' || name === 'site' || name === 'mast';
          const options = grows ? { ...shadows, depthMaterial, attributes: { iProgress: 1 } } : shadows;
          return [name, new InstanceBatch(scene, geometry, grows ? phased : plain, options, 4)];
        }),
      ) as Record<Part, InstanceBatch>;
    };
    this.batches = [batches(0), batches(1)];
  }

  begin(): void {
    for (const team of this.batches) for (const b of Object.values(team)) b.begin();
  }

  end(): void {
    for (const team of this.batches) for (const b of Object.values(team)) b.end();
  }

  draw(team: Team, x: number, y: number, z: number, progress: number): void {
    const batch = this.batches[team];
    batch.building.push(pose(x, y, z, 1, 1, 1), progress);
    if (progress >= 1) return;
    batch.site.push(pose(x, y, z, 1, 1, 1), progress);
    const [cx, cz] = [x + CRANE.x, z + CRANE.z];
    batch.mast.push(pose(cx, y, cz, 1, 1, 1), progress);

    const crane = craneAt(progress);
    // Beim Auf- und Abbau fährt der Ausleger mit dem Mast hoch und herunter.
    const up = smoothstep(CRANE.rises[0], CRANE.rises[1], progress) * (1 - smoothstep(CRANE.leaves[0], CRANE.leaves[1], progress));
    if (up < 0.15) return;
    const top = y + CRANE.height * (crane ? 1 : up);
    const angle = crane?.angle ?? 0;
    const reach = crane?.reach ?? 2.2;
    const hookY = crane ? y + crane.hookY : top - 1.4;
    const [hx, hz] = [cx + Math.sin(angle) * reach, cz + Math.cos(angle) * reach];
    batch.jib.push(pose(cx, top, cz, 1, 1, 1, 0, angle));
    batch.trolley.push(pose(hx, top, hz, 1, 1, 1, 0, angle));
    batch.cable.push(pose(hx, top - 0.15, hz, 1, Math.max(0.05, top - 0.35 - hookY), 1, 0, angle));
    batch.hook.push(pose(hx, hookY, hz, 1, 1, 1, 0, angle));
    if (crane?.loaded) batch.ring.push(pose(hx, hookY - CRANE.sling, hz, 1, 1, 1, 0, 0));
  }
}
