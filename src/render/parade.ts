/** Siegesparade: Marschblock mit Fahnen, schwere Panzer, Jets mit farbigem Rauch, am Rand jubelnde Bewohner. Nur Darstellung. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Route } from '../app/paradeRoute';
import { Rng } from '../core/rng';
import type { CountryType } from '../data/countries';
import { CROWD } from '../data/life';
import { PARADE as P, PARADE_COLORS } from '../data/parade';
import { cellAt, heightAt } from '../map/terrain';
import { isBlocked } from '../sim/pathing';
import type { Team, Unit, World } from '../sim/types';
import { spawnUnit } from '../sim/world';
import { moveSoldier, newSoldierPose, type SoldierPose, SoldierRenderer } from './animated/soldiers';
import { InstanceBatch, pose } from './instances';
import type { SoldierModel } from './models/skeletonBake';
import { box } from './workshop';

type Marcher = 'schuetze' | 'offizier';
export interface ParadeHelp {
  people: (team: Team, type: Marcher) => { renderer: SoldierRenderer; model: SoldierModel };
  /** Fahne ohne Mast: oberes Ende, Größe, Windrichtung. */
  cloth: (country: CountryType, x: number, y: number, z: number, scale: number, wind: number) => void;
  smoke: (x: number, y: number, z: number, color: readonly [number, number, number]) => void;
}
interface Folk { x: number; z: number; heading: number; pose: SoldierPose; kind: number; pace: number; flag: boolean }
interface Flake { a: number; s: number; y: number; spin: number; fall: number; tone: number }

const TEAM: Team = 0;
const barrier = (): THREE.BufferGeometry => mergeGeometries([
  box(2.3, 0.07, 0.07, 0, 1.02, 0, '#c9ccc8'), box(2.3, 0.05, 0.05, 0, 0.24, 0, '#9da3a1'), ...[-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((x) => box(0.035, 0.78, 0.035, x * 1.1, 0.63, 0, '#aeb4b2')),
  ...[-0.9, 0.9].map((x) => box(0.08, 0.06, 0.62, x, 0.05, 0, '#6d7476')), box(0.5, 0.2, 0.05, 0, 0.72, 0, '#c8313a'),
]);

export class Parade {
  /** Eigene kleine Welt mit Panzern und Jets. Gebäude und Gelände kommen von der echten, die bleibt unberührt. */
  readonly world: World;
  private readonly vehicles: { u: Unit; along: number; aside: number }[] = [];
  private readonly jets: { u: Unit; wave: number; row: number; side: number; tone: readonly [number, number, number] }[] = [];
  private readonly marchers: { type: Marcher; along: number; aside: number; pose: SoldierPose; flag: boolean }[] = [];
  private readonly folk: Folk[] = [];
  private readonly flakes: Flake[] = [];
  private readonly crowd: SoldierRenderer[];
  private readonly barriers: InstanceBatch;
  private readonly sticks: InstanceBatch;
  private readonly confetti: InstanceBatch[];
  private time = 0;

  constructor(scene: THREE.Scene, w: World, private readonly route: Route, private readonly country: CountryType, private readonly townsfolk: readonly SoldierModel[], private readonly help: ParadeHelp) {
    const rng = new Rng(11);
    this.world = Object.assign(Object.create(w) as World, { units: [], projectiles: [], bombs: [], wrecks: [], revealAll: true, nextId: 1e6, rng: new Rng(5), dangers: [], smokes: [] });
    P.rows.forEach((type, r) => {
      for (const side of [-1, 1]) this.vehicles.push({ u: spawnUnit(this.world, type, TEAM, route.x, route.z), along: P.vehicles.after + r * P.vehicles.gap, aside: side * P.vehicles.aside });
    });
    const tones = PARADE_COLORS[country].map((c) => new THREE.Color(c).toArray() as [number, number, number]);
    P.jets.waves.forEach((_, wave) => {
      for (let i = 0; i < P.jets.count; i++) {
        const [row, side] = [Math.ceil(i / 2), i % 2 ? 1 : -1];
        this.jets.push({ u: spawnUnit(this.world, 'sperber', TEAM, route.x, route.z), wave, row, side: row * side, tone: tones[row === 0 ? 1 : side < 0 ? 0 : 2]! });
      }
    });
    const march = (type: Marcher, along: number, aside: number, flag = false): void => {
      const p = newSoldierPose(route.x, route.z, 1, this.heading);
      this.marchers.push({ type, along, aside, pose: p, flag });
    };
    march('offizier', 0, 0);
    for (const side of [-1, 1]) march('schuetze', 1.6, side * 1.5, true);
    const T = P.troops;
    for (let r = 0; r < T.rows; r++) for (let c = 0; c < T.columns; c++) march('schuetze', T.behind + r * T.along, (c - (T.columns - 1) / 2) * T.aside);
    const F = P.folk;
    for (const side of [-1, 1] as const) for (let i = 0; i < F.each; i++) for (let r = 0; r < F.rows; r++) {
      const [x, z] = this.spot((i - (F.each - 1) / 2 + (r % 2) * 0.5) * F.along + rng.centered() * 0.35, side * (route.half + F.out + r * F.deep + rng.centered() * 0.3));
      if (isBlocked(w, cellAt(x, z))) continue;
      const heading = Math.atan2(route.dz * side, -route.dx * side) + rng.centered() * 0.5;
      this.folk.push({ x, z, heading, pose: newSoldierPose(x, z, Math.floor(rng.next() * 999), heading), kind: Math.floor(rng.next() * Math.max(1, townsfolk.length)), pace: 0.85 + rng.next() * 0.45, flag: (i * 2 + r) % F.flagEvery === 0 });
    }
    for (let i = 0; i < P.confetti.count; i++) this.flakes.push({ a: rng.centered() * 2 * P.confetti.across, s: rng.centered() * 2 * P.confetti.along, y: rng.next() * P.confetti.top, spin: rng.next() * 7, fall: 0.7 + rng.next() * 0.6, tone: i % 3 });
    this.crowd = townsfolk.map((m) => new SoldierRenderer(scene, m));
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 });
    this.barriers = new InstanceBatch(scene, barrier(), paint, { castShadow: true }, 32);
    this.sticks = new InstanceBatch(scene, box(0.04, 1, 0.04, 0, 0.5, 0, '#8a6a44'), paint, {}, 40);
    this.confetti = PARADE_COLORS[country].map((color) => new InstanceBatch(scene, new THREE.PlaneGeometry(0.17, 0.1), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: false }), {}, 90));
    this.move(0);
  }

  /** Marschrichtung. */
  get heading(): number {
    return Math.atan2(this.route.dx, this.route.dz);
  }

  /** Punkt auf der Strecke: in Marschrichtung ab der Mitte, und zur Seite. */
  private spot(along: number, aside: number): [number, number] {
    const { x, z, dx, dz } = this.route;
    return [x + dx * along - dz * aside, z + dz * along + dx * aside];
  }

  /** Rückt alles ein Stück weiter. */
  move(dt: number): void {
    this.time += dt;
    const head = P.lead + this.time * P.pace;
    for (const { u, along, aside } of this.vehicles) {
      const [x, z] = this.spot(head - along, aside);
      Object.assign(u, { x, z, prevX: x, prevZ: z, y: heightAt(x, z), heading: this.heading, prevHeading: this.heading, turret: this.heading, prevTurret: this.heading, speed: P.pace });
    }
    for (const j of this.jets) {
      const s = (this.time - P.jets.waves[j.wave]!) * P.jets.speed - P.jets.from - Math.abs(j.row) * P.jets.gap;
      const [x, z] = this.spot(s, j.side * P.jets.gap + Math.abs(this.route.dx) * P.jets.nearer);
      Object.assign(j.u, { x, z, prevX: x, prevZ: z, heading: this.heading, prevHeading: this.heading, speed: P.jets.speed });
      Object.assign(j.u.flight!, { alt: P.jets.alt, prevAlt: P.jets.alt });
    }
  }

  /** Zwischen `begin` und `end` der Soldatenstapel aufrufen. */
  draw(dt: number, inView: (x: number, z: number) => boolean): void {
    for (const r of [...this.crowd, this.barriers, this.sticks, ...this.confetti]) r.begin();
    const { help, route } = this;
    const head = P.lead + this.time * P.pace;
    for (const m of this.marchers) {
      const [x, z] = this.spot(head - m.along, m.aside);
      const { renderer, model } = help.people(TEAM, m.type);
      moveSoldier(model, m.pose, { x, z, heading: this.heading, turret: this.heading, speed: P.pace, engaged: false }, dt);
      m.pose.lean = m.pose.bank = 0;
      if (inView(x, z)) renderer.draw(TEAM, m.pose, heightAt(x, z), this.heading);
      if (m.flag) this.flag(x + Math.sin(this.heading) * 0.35, z + Math.cos(this.heading) * 0.35, heightAt(x, z) + 0.7, 2.9, 0.95, 0.35);
    }
    for (const f of this.folk) {
      const ground = heightAt(f.x, f.z) + (route.kerb ? CROWD.kerb : 0);
      const model = this.townsfolk[f.kind];
      if (!model || !inView(f.x, f.z)) continue;
      moveSoldier(model, f.pose, { x: f.x, z: f.z, heading: f.heading, turret: f.heading, speed: 0, engaged: false, doing: 'jubeln' }, dt * f.pace);
      this.crowd[f.kind]!.draw(TEAM, f.pose, ground, f.heading);
      if (f.flag) this.flag(f.x, f.z, ground + 1.75, 0.95, 0.42, 0.35 + Math.sin(this.time * 5 * f.pace + f.x) * 0.5);
    }
    for (const side of [-1, 1]) for (let s = -P.route.reach + 8; s < P.route.reach - 6; s += 2.5) {
      const [x, z] = this.spot(s, side * (route.half + 0.15));
      if (inView(x, z)) this.barriers.push(pose(x, heightAt(x, z) + (route.kerb ? CROWD.kerb : 0), z, 1, 1, 1, 0, this.heading + Math.PI / 2));
    }
    for (const k of this.flakes) {
      k.y -= P.confetti.fall * k.fall * dt;
      if (k.y < 0) k.y += P.confetti.top;
      const [x, z] = this.spot(k.s + Math.sin(this.time * 0.9 + k.spin) * 0.6, k.a + Math.cos(this.time * 0.8 + k.spin) * 0.5);
      this.confetti[k.tone]!.push(pose(x, heightAt(x, z) + k.y + 0.05, z, 1, 1, 1, this.time * 4 * k.fall + k.spin, k.spin, this.time * 3));
    }
    // Gleichmäßig auf dem geflogenen Weg verteilt, sonst reißt die Fahne bei wenigen Bildern je Sekunde ab
    const puffs = Math.min(6, Math.round((dt * P.jets.speed) / P.jets.puffEvery));
    for (const j of this.jets) if (inView(j.u.x, j.u.z)) for (let i = 0; i < puffs; i++) {
      const back = 3.4 + (i / puffs) * dt * P.jets.speed;
      help.smoke(j.u.x - route.dx * back, P.jets.alt + 0.4, j.u.z - route.dz * back, j.tone);
    }
    for (const r of [...this.crowd, this.barriers, this.sticks, ...this.confetti]) r.end();
  }

  /** Fahne am Stock: Fuß, Länge des Stocks, Größe des Tuchs. */
  private flag(x: number, z: number, y: number, long: number, scale: number, wind: number): void {
    this.sticks.push(pose(x, y, z, 1, long, 1));
    this.help.cloth(this.country, x, y + long, z, scale, wind);
  }

  dispose(): void {
    for (const r of [...this.crowd, this.barriers, this.sticks, ...this.confetti]) r.dispose();
  }
}
