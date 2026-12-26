/** Gebäude: wachsen Teil für Teil mit Gerüst und arbeitendem Kran, danach drehen sich Radar und Geschütz. */
import * as THREE from 'three';
import { smoothstep } from '../../core/math';
import type { BuildingType } from '../../data/buildings';
import { CRANE, type CraneLift, SITES, TOP_LANDS } from '../../data/construction';
import type { Team } from '../../sim/types';
import { type Deform, shadowMaterial } from '../fog';
import { InstanceBatch, pose } from '../instances';
import { mapsFor, type Model, type ModelName } from '../models/assets';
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

const CRANE_PARTS = ['mast', 'jib', 'trolley', 'cable', 'hook'] as const;
/** Der Ausleger des Kraftwerk-Krans passt für Gebäude mit drei Zellen, größere bekommen einen längeren. */
const JIB_FOR = 3;

interface TeamBatches {
  body: InstanceBatch;
  site: InstanceBatch;
  top: InstanceBatch | null;
}

const base = new THREE.Matrix4();
const local = new THREE.Matrix4();

export class BuildingRenderer {
  private readonly buildings: Record<BuildingType, [TeamBatches, TeamBatches]>;
  private readonly crane: Record<(typeof CRANE_PARTS)[number] | 'ring' | 'traeger', InstanceBatch>;
  private readonly rubble: InstanceBatch;
  private readonly tops: Partial<Record<BuildingType, THREE.Vector3>> = {};

  constructor(scene: THREE.Scene, models: Record<ModelName, Model>) {
    const depthMaterial = shadowMaterial(PHASES);
    const shadows = { castShadow: true, receiveShadow: true };
    const phasing = { ...shadows, depthMaterial, attributes: { iProgress: 1 } };
    const batches = (type: BuildingType, team: Team): TeamBatches => {
      const { parts } = models[type];
      const maps = mapsFor(models[type], team);
      const phased = surfaceMaterial(maps, { deform: PHASES });
      if (parts.top) this.tops[type] = parts.top.at;
      return {
        body: new InstanceBatch(scene, (parts.body ?? parts.building!).geometry, phased, phasing, 4),
        site: new InstanceBatch(scene, parts.site!.geometry, phased, phasing, 4),
        top: parts.top ? new InstanceBatch(scene, parts.top.geometry, surfaceMaterial(maps), shadows, 4) : null,
      };
    };
    this.buildings = Object.fromEntries(
      (Object.keys(SITES) as BuildingType[]).map((type) => [type, [batches(type, 0), batches(type, 1)]]),
    ) as Record<BuildingType, [TeamBatches, TeamBatches]>;

    const plant = models.kraftwerk;
    const steel = surfaceMaterial(mapsFor(plant, 0));
    const growing = surfaceMaterial(mapsFor(plant, 0), { deform: PHASES });
    const debris = surfaceMaterial(mapsFor(models.baustelle, 0));
    const one = (geometry: THREE.BufferGeometry, material: THREE.Material): InstanceBatch => new InstanceBatch(scene, geometry, material, shadows, 4);
    this.crane = {
      ...(Object.fromEntries(CRANE_PARTS.map((n) => [n, one(plant.parts[n]!.geometry, steel)])) as Record<(typeof CRANE_PARTS)[number], InstanceBatch>),
      mast: new InstanceBatch(scene, plant.parts.mast!.geometry, growing, phasing, 4),
      ring: one(plant.parts.ring!.geometry, steel),
      traeger: one(models.baustelle.parts.traeger!.geometry, debris),
    };
    this.rubble = one(models.baustelle.parts.schutt!.geometry, debris);
  }

  private all(): InstanceBatch[] {
    const own = Object.values(this.buildings).flat().flatMap((b) => [b.body, b.site, ...(b.top ? [b.top] : [])]);
    return [...own, ...Object.values(this.crane), this.rubble];
  }

  begin(): void {
    for (const b of this.all()) b.begin();
  }

  end(): void {
    for (const b of this.all()) b.end();
  }

  /** `angle`: Drehung von Radar oder Geschütz. `lean`: Neigung beim Einstürzen. */
  draw(type: BuildingType, team: Team, x: number, y: number, z: number, progress: number, angle: number, lean = 0): void {
    const batch = this.buildings[type][team];
    pose(x, y, z, 1, 1, 1, lean, 0, lean * 0.6, base);
    batch.body.push(base, progress);
    const top = this.tops[type];
    const topIsThere = progress >= TOP_LANDS;
    if (top && topIsThere) batch.top!.push(pose(top.x, top.y, top.z, 1, 1, 1, 0, progress < 1 ? 0 : angle, 0, local).premultiply(base));
    if (progress >= 1 || lean) return;
    batch.site.push(base, progress);
    this.drawCrane(type, batch, x, y, z, progress);
  }

  private drawCrane(type: BuildingType, batch: TeamBatches, x: number, y: number, z: number, progress: number): void {
    const site = SITES[type];
    const [cx, cz] = [x + site.crane.x, z + site.crane.z];
    const tall = site.crane.height / CRANE.height;
    this.crane.mast.push(pose(cx, y, cz, 1, tall, 1), progress);

    const state = craneAt(progress, site);
    // Beim Auf- und Abbau fährt der Ausleger mit dem Mast hoch und herunter.
    const up = smoothstep(CRANE.rises[0], CRANE.rises[1], progress) * (1 - smoothstep(CRANE.leaves[0], CRANE.leaves[1], progress));
    if (up < 0.15) return;
    const top = y + site.crane.height * (state ? 1 : up);
    const angle = state?.angle ?? 0;
    const reach = state?.reach ?? 2.2;
    const hookY = state ? y + state.hookY : top - 1.4;
    const [hx, hz] = [cx + Math.sin(angle) * reach, cz + Math.cos(angle) * reach];
    const long = Math.max(1, ...site.lifts.map((l) => farthest(l, site.crane) / 4.3), site.scaffolds.length ? 3.4 / JIB_FOR : 1);
    this.crane.jib.push(pose(cx, top, cz, 1, 1, long, 0, angle));
    this.crane.trolley.push(pose(hx, top, hz, 1, 1, 1, 0, angle));
    this.crane.cable.push(pose(hx, top - 0.15, hz, 1, Math.max(0.05, top - 0.35 - hookY), 1, 0, angle));
    this.crane.hook.push(pose(hx, hookY, hz, 1, 1, 1, 0, angle));
    if (!state?.load) return;
    const loadY = hookY - state.sling;
    if (state.load === 'top') batch.top?.push(pose(hx, loadY, hz, 1, 1, 1));
    else this.crane[state.load].push(pose(hx, loadY, hz, 1, 1, 1, 0, state.load === 'ring' ? 0 : angle + 0.6));
  }

  /** Trümmerhaufen eines zerstörten Gebäudes. `size`: Kantenlänge in Einheiten. */
  drawRubble(x: number, y: number, z: number, size: number, turn: number): void {
    const s = size / 6;
    this.rubble.push(pose(x, y, z, s, 0.7 * s ** 0.6, s, 0, turn));
  }
}

const farthest = (l: CraneLift, crane: { x: number; z: number }): number =>
  Math.max(Math.hypot(l.x - crane.x, l.z - crane.z), Math.hypot(l.fromX - crane.x, l.fromZ - crane.z));
