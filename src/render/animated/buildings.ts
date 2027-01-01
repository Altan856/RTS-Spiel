/** Gebäude: wachsen Teil für Teil mit Gerüst und arbeitendem Kran, danach drehen sich Radar und Geschütz. */
import * as THREE from 'three';
import { type Facing, facingAngle } from '../../core/facing';
import { smoothstep } from '../../core/math';
import { BUILDINGS, type BuildingType } from '../../data/buildings';
import { CRANE, type CraneLift, type Look, type SiteDef, SITES, siteOf, TOP_LANDS } from '../../data/construction';
import type { Team } from '../../sim/types';
import { type Deform, shadowMaterial } from '../fog';
import { InstanceBatch, paintFor, type InstanceOptions, pose } from '../instances';
import { type LookAssets, type Model, type ModelName } from '../models/assets';
import { surfaceMaterial } from '../surface';
import { craneAt } from './crane';

const PHASES: Deform = {
  key: 'bauphasen',
  code: `
    attribute vec4 _a; // Beginn, Ende, Fußhöhe, Fallhöhe
    attribute vec2 _b; // Abbau: Beginn, Ende
    attribute float iProgress;
    attribute float iDamage;
    varying float vDamage;
    varying vec3 vLocal;
    void deform(inout vec3 p, inout vec3 n) {
      vDamage = iDamage;
      vLocal = p;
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
/** Wie `PHASES`, dazu eine Wandfarbe je Haus. */
const HOUSE_PHASES: Deform = {
  key: 'bauphasen-haus',
  code: PHASES.code.replace('attribute float iDamage;', 'attribute float iDamage;\n    attribute vec4 iWall;\n    flat varying vec4 vWall;').replace('vDamage = iDamage;', 'vDamage = iDamage;\n      vWall = iWall;'),
};

/** Bruchstück: Jedes zeichnet das ganze Gebäude, der Shader lässt nur seinen Teil stehen. */
const SHARDS: Deform = {
  key: 'bruchstueck',
  code: `
    attribute vec4 _a;
    attribute vec2 _b;
    attribute vec4 iShard;
    attribute vec4 iWall;
    varying vec3 vLocal;
    flat varying vec4 vShard;
    flat varying vec4 vWall;
    void deform(inout vec3 p, inout vec3 n) {
      vLocal = p;
      vShard = iShard;
      vWall = iWall;
      glowScale = 0.;
      // Gerüst und Kran gehören nicht zum fertigen Haus
      if (_b.y <= 1.) p = vec3(0., -30., 0.);
    }`,
};

const CRANE_PARTS = ['mast', 'jib', 'trolley', 'cable', 'hook'] as const;
/** Der Ausleger des Kraftwerk-Krans passt für Gebäude mit drei Zellen, größere bekommen einen längeren. */
const JIB_FOR = 3;

interface Batches {
  body: InstanceBatch;
  site: InstanceBatch;
  top: InstanceBatch | null;
  /** Rohre oder Werfer, die sich mit dem Oberteil drehen und einzeln heben, dazu das kreisende Radar. */
  gun: InstanceBatch | null;
  gun2: InstanceBatch | null;
  radar: InstanceBatch | null;
  /** Rolltor, das nach oben eingezogen wird. */
  gate: InstanceBatch | null;
  /** Teile, die sich ständig um ihre Längsachse drehen, etwa Windräder. */
  spins: { batch: InstanceBatch; at: THREE.Vector3 }[];
}

/** Bewegte Teile eines Gebäudes in diesem Bild. */
export interface BuildingMotion {
  /** Zivilhäuser: Höhe gegenüber dem Modell und Wandfarbe mit Deckkraft. */
  tall?: number;
  wall?: readonly [number, number, number, number];
  /** Drehung von Radar oder Geschütz. */
  angle: number;
  pitch?: number;
  recoil?: readonly [number, number];
  radar?: number;
  /** Wie weit das Tor offen steht, 0 bis 1. */
  gate?: number;
  /** Drehwinkel der Windräder. */
  spin?: number;
  /** Sichtbarer Schaden von 0 bis 1. */
  damage?: number;
  /** Neigung beim Einstürzen. */
  lean?: number;
}

const base = new THREE.Matrix4();
const local = new THREE.Matrix4();
const part = new THREE.Matrix4();
const barrel = new THREE.Matrix4();

export class BuildingRenderer {
  /** Schlüssel: Aussehen des Landes und Art des Gebäudes. */
  private readonly buildings = new Map<string, Batches>();
  private readonly crane: Record<(typeof CRANE_PARTS)[number] | 'ring' | 'traeger', InstanceBatch> & { modul?: InstanceBatch };
  private readonly rubble: InstanceBatch;
  private readonly walls = new Map<string, Record<'stueck' | 'pfosten' | 'tor' | 'pfeiler', InstanceBatch>>();
  private readonly gates = new Map<string, THREE.Vector3>();
  /** Oberes Ende der Fahnenmasten. */
  private readonly flags = new Map<string, [number, number, number]>();
  private readonly tops: Partial<Record<string, { top: THREE.Vector3; gun?: THREE.Vector3; radar?: THREE.Vector3 }>> = {};

  constructor(private readonly scene: THREE.Scene, models: Record<ModelName, Model>) {
    const phasing = this.phasing();
    for (const type of Object.keys(SITES) as BuildingType[]) if (type in models) this.add('', type, models[type as ModelName]);
    const shadows = { castShadow: true, receiveShadow: true };
    const plant = models.kraftwerk;
    const steel = surfaceMaterial(plant.maps);
    const growing = surfaceMaterial(plant.maps, { deform: PHASES });
    const debris = surfaceMaterial(models.baustelle.maps);
    const one = (geometry: THREE.BufferGeometry, material: THREE.Material): InstanceBatch => new InstanceBatch(scene, geometry, material, shadows, 4);
    this.crane = {
      ...(Object.fromEntries(CRANE_PARTS.map((n) => [n, one(plant.parts[n]!.geometry, steel)])) as Record<(typeof CRANE_PARTS)[number], InstanceBatch>),
      mast: new InstanceBatch(scene, plant.parts.mast!.geometry, growing, phasing, 4),
      ring: one(plant.parts.ring!.geometry, steel),
      traeger: one(models.baustelle.parts.traeger!.geometry, debris),
    };
    this.rubble = one(models.baustelle.parts.schutt!.geometry, debris);
    // Ein Stapel entsteht schon jetzt, damit der Shader beim ersten Einsturz fertig ist
    this.shardsOf('kraftwerk');
  }

  private readonly sources = new Map<string, Model>();
  private readonly shards = new Map<string, InstanceBatch>();
  private shardsOf(key: string): InstanceBatch | null {
    const known = this.shards.get(key);
    if (known) return known;
    const model = this.sources.get(key);
    if (!model) return null;
    const material = surfaceMaterial(model.maps, { deform: SHARDS, walls: true, shards: true });
    material.side = THREE.DoubleSide;
    const batch = new InstanceBatch(this.scene, (model.parts.body ?? model.parts.building!).geometry, material, { receiveShadow: true, attributes: { iShard: 4, iWall: 4 } }, 12);
    this.shards.set(key, batch);
    return batch;
  }

  private keyOf(look: Look, type: BuildingType): string {
    // Ist das Land noch nicht geladen, hilft das allgemeine Aussehen.
    return this.buildings.has(look + type) ? look + type : this.buildings.has(type) ? type : this.stock + type;
  }

  /** Ein Bruchstück an seiner Stelle. `shard`: Seite in x und z, Stockwerk, Höhe eines Stockwerks im Modell. */
  drawShard(look: Look, type: BuildingType, team: Team, at: THREE.Matrix4, shard: readonly [number, number, number, number], wall?: readonly number[]): void {
    paintFor(team);
    this.shardsOf(this.keyOf(look, type))?.push(at, ...shard, ...(wall ?? [1, 1, 1, 0]));
  }

  /** Abgesprengtes Oberteil, etwa der Turm einer Abwehranlage. false = dieses Gebäude hat keins. */
  drawBlownTop(look: Look, type: BuildingType, team: Team, at: THREE.Matrix4): boolean {
    const key = this.keyOf(look, type);
    const batch = this.buildings.get(key);
    if (!batch?.top || !this.tops[key]) return false;
    paintFor(team);
    this.drawTop(key, batch, at, { angle: 0 });
    return true;
  }

  private phasing(): InstanceOptions {
    return { castShadow: true, receiveShadow: true, depthMaterial: shadowMaterial(PHASES), attributes: { iProgress: 1, iDamage: 1 } };
  }

  /** Nimmt ein Gebäude in einem bestimmten Aussehen auf. */
  private add(look: Look, type: BuildingType, model: Model): void {
    this.sources.set(look + type, model);
    const { scene } = this;
    const { parts } = model;
    const phasing = this.phasing();
    const shadows = { castShadow: true, receiveShadow: true };
    const batches = (): Batches => {
      const { maps } = model;
      const civil = BUILDINGS[type].civil !== undefined;
      const phased = surfaceMaterial(maps, civil ? { deform: HOUSE_PHASES, damage: true, walls: true } : { deform: PHASES, damage: true });
      if (civil) phasing.attributes = { ...phasing.attributes, iWall: 4 };
      const solid = surfaceMaterial(maps);
      const moving = (name: string): InstanceBatch | null => (parts[name] ? new InstanceBatch(scene, parts[name].geometry, solid, shadows, 4) : null);
      return {
        body: new InstanceBatch(scene, (parts.body ?? parts.building!).geometry, phased, phasing, 4),
        site: new InstanceBatch(scene, parts.site!.geometry, phased, phasing, 4),
        top: moving('top'), gun: moving('gun'), gun2: moving('gun2'), radar: moving('radar'), gate: moving('gate'),
        spins: Object.keys(parts).filter((n) => n.startsWith('spin')).map((n) => ({ batch: moving(n)!, at: parts[n]!.at })),
      };
    };
    if (parts.gate) this.gates.set(look + type, parts.gate.at);
    const flag = (parts.body ?? parts.building!).extras.flag as [number, number, number] | undefined;
    if (flag) this.flags.set(look + type, flag);
    if (parts.top) this.tops[look + type] = { top: parts.top.at, gun: parts.gun?.at, radar: parts.radar?.at };
    this.buildings.set(look + type, batches());
  }

  /** Gebäude eines nachgeladenen Landes. */
  /** Land, dessen Modelle einspringen, solange andere noch laden. */
  stock: Look = '';
  private wallsOf(look: Look): ReturnType<typeof this.walls.get> {
    return this.walls.get(look) ?? this.walls.get(this.stock);
  }

  addLook(look: Look, assets: LookAssets): void {
    for (const [type, model] of assets.models) {
      if (type === 'mauer') {
        const material = surfaceMaterial(model.maps);
        const piece = (name: string): InstanceBatch => new InstanceBatch(this.scene, model.parts[name]!.geometry, material, { castShadow: true, receiveShadow: true }, 32);
        this.walls.set(look, { stueck: piece('stueck'), pfosten: piece('pfosten'), tor: piece('tor'), pfeiler: piece('pfeiler') });
      } else if (type in SITES) this.add(look, type as BuildingType, model);
      if (type === 'modul') {
        this.crane.modul = new InstanceBatch(this.scene, model.parts.modul!.geometry, surfaceMaterial(model.maps), { castShadow: true, receiveShadow: true }, 4);
      }
    }
  }

  private all(): InstanceBatch[] {
    const own = [...this.buildings.values()].flatMap((b) => [b.body, b.site, b.top, b.gun, b.gun2, b.radar, b.gate, ...b.spins.map((s) => s.batch)]).filter((b) => b !== null);
    return [...own, ...[...this.walls.values()].flatMap((b) => Object.values(b)), ...Object.values(this.crane), this.rubble, ...this.shards.values()];
  }

  begin(): void {
    for (const b of this.all()) b.begin();
  }

  end(): void {
    for (const b of this.all()) b.end();
  }

  /** Wo an diesem Gebäude die Flagge weht, relativ zur Mitte. */
  flagOf(look: Look, type: BuildingType): [number, number, number] | undefined {
    return this.flags.get(look + type) ?? this.flags.get(type);
  }

  /** `size`: andere Größe als im Bauplan, für die kleinen Stellungen einer Abwehranlage. Sie entstehen ohne eigenen Kran. */
  draw(look: Look, type: BuildingType, team: Team, x: number, y: number, z: number, facing: Facing, progress: number, motion: BuildingMotion, size?: number): void {
    const lean = motion.lean ?? 0;
    const key = this.keyOf(look, type);
    paintFor(team);
    const batch = this.buildings.get(key);
    if (!batch) return;
    const s = size ?? BUILDINGS[type].scale ?? 1;
    pose(x, y, z, s, s * (motion.tall ?? 1), s, lean, facingAngle(facing), lean * 0.6, base);
    batch.body.push(base, progress, motion.damage ?? 0, ...(BUILDINGS[type].civil ? motion.wall ?? [1, 1, 1, 0] : []));
    const top = this.tops[key]?.top;
    const topIsThere = progress >= TOP_LANDS;
    if (top && topIsThere) this.drawTop(key, batch, pose(top.x, top.y, top.z, 1, 1, 1, 0, progress < 1 ? 0 : motion.angle, 0, local).premultiply(base), motion);
    const gate = this.gates.get(key);
    if (gate && batch.gate && topIsThere) {
      // Drehpunkt ist die Oberkante: Beim Öffnen rollt sich das Tor dort auf.
      batch.gate.push(pose(gate.x, gate.y, gate.z, 1, 1 - 0.93 * (motion.gate ?? 0), 1, 0, 0, 0, local).premultiply(base));
    }
    if (topIsThere) batch.spins.forEach((s, i) => s.batch.push(part.makeRotationZ((motion.spin ?? 0) * (1 - i * 0.13) + i).setPosition(s.at).premultiply(base)));
    if (progress >= 1 || lean || size) return;
    batch.site.push(base, progress, 0);
    this.drawCrane(key, siteOf(type, look), batch, progress);
  }

  /** Pfosten einer Mauer. `rise`: wie weit das Stück schon steht, 0 bis 1. */
  drawWallPost(look: Look, team: Team, x: number, y: number, z: number, rise: number, lean: number): void {
    paintFor(team);
    this.wallsOf(look)?.pfosten.push(pose(x, y, z, 1, rise, 1, lean, 0, lean * 0.7));
  }

  /** Torflügel, versinkt beim Öffnen im Boden. `open` 0 bis 1, `turn`: Richtung der Mauer. */
  drawGateLeaf(look: Look, team: Team, x: number, y: number, z: number, turn: number, rise: number, open: number): void {
    paintFor(team);
    this.wallsOf(look)?.tor.push(pose(x, y - open * 2.04 * Math.max(1, rise), z, 1, rise, 1, 0, turn, 0));
  }

  drawGatePillar(look: Look, team: Team, x: number, y: number, z: number, turn: number, rise: number): void {
    paintFor(team);
    this.wallsOf(look)?.pfeiler.push(pose(x, y, z, 1, rise, 1, 0, turn, 0));
  }

  /** Wandstück zwischen zwei Feldern, folgt dem Gefälle. */
  drawWallPiece(look: Look, team: Team, a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, rise: number, lean: number): void {
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const flat = Math.hypot(dx, dz);
    paintFor(team);
    this.wallsOf(look)?.stueck.push(pose((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, 1, rise, flat / 2, -Math.atan2(b.y - a.y, flat), Math.atan2(dx, dz), lean));
  }

  /** Oberteil samt Rohren und Radar an einer beliebigen Stelle, auch am Kranhaken. */
  private drawTop(key: string, batch: Batches, at: THREE.Matrix4, motion: BuildingMotion): void {
    batch.top!.push(at);
    const { gun, radar } = this.tops[key]!;
    if (gun) {
      const [right, left] = motion.recoil ?? [0, 0];
      part.makeRotationX(-(motion.pitch ?? 0)).setPosition(gun).premultiply(at);
      batch.gun?.push(barrel.makeTranslation(0, 0, -right).premultiply(part));
      batch.gun2?.push(barrel.makeTranslation(0, 0, -left).premultiply(part));
    }
    if (radar) batch.radar?.push(part.makeRotationY(motion.radar ?? 0).setPosition(radar).premultiply(at));
  }

  /** Alle Lagen ab der Gebäudemitte, `base` dreht und verschiebt sie auf die Karte. */
  private drawCrane(key: string, site: SiteDef, batch: Batches, progress: number): void {
    const { x: cx, z: cz } = site.crane;
    const tall = site.crane.height / CRANE.height;
    this.crane.mast.push(pose(cx, 0, cz, 1, tall, 1).premultiply(base), progress, 0);

    const state = craneAt(progress, site);
    // Beim Auf- und Abbau fährt der Ausleger mit dem Mast hoch und herunter.
    const up = smoothstep(CRANE.rises[0], CRANE.rises[1], progress) * (1 - smoothstep(CRANE.leaves[0], CRANE.leaves[1], progress));
    if (up < 0.15) return;
    const top = site.crane.height * (state ? 1 : up);
    const angle = state?.angle ?? 0;
    const reach = state?.reach ?? 2.2;
    const hookY = state ? state.hookY : top - 1.4;
    const [hx, hz] = [cx + Math.sin(angle) * reach, cz + Math.cos(angle) * reach];
    const long = Math.max(1, ...site.lifts.map((l) => farthest(l, site.crane) / 4.3), site.scaffolds.length ? 3.4 / JIB_FOR : 1);
    this.crane.jib.push(pose(cx, top, cz, 1, 1, long, 0, angle).premultiply(base));
    this.crane.trolley.push(pose(hx, top, hz, 1, 1, 1, 0, angle).premultiply(base));
    this.crane.cable.push(pose(hx, top - 0.15, hz, 1, Math.max(0.05, top - 0.35 - hookY), 1, 0, angle).premultiply(base));
    this.crane.hook.push(pose(hx, hookY, hz, 1, 1, 1, 0, angle).premultiply(base));
    if (!state?.load) return;
    const loadY = hookY - state.sling;
    if (state.load === 'top') this.drawTop(key, batch, pose(hx, loadY, hz, 1, 1, 1, 0, 0, 0, local).premultiply(base), { angle: 0 });
    else this.crane[state.load]?.push(pose(hx, loadY, hz, 1, 1, 1, 0, state.load === 'ring' ? 0 : angle + 0.6).premultiply(base));
  }

  /** Trümmerhaufen eines zerstörten Gebäudes. `size`: Kantenlänge in Einheiten. */
  drawRubble(x: number, y: number, z: number, size: number, turn: number): void {
    const s = size / 6;
    this.rubble.push(pose(x, y, z, s, 0.7 * s ** 0.6, s, 0, turn));
  }
}

const farthest = (l: CraneLift, crane: { x: number; z: number }): number =>
  Math.max(Math.hypot(l.x - crane.x, l.z - crane.z), Math.hypot(l.fromX - crane.x, l.fromZ - crane.z));
