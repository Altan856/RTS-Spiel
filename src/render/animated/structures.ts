/** Flugzeuge: Hubschrauber mit drehendem Rotor und Kampfjets mit einziehbarem Fahrwerk. */
import { type Rail, railsOf } from '../rails';
import { AIRLIFT } from '../../data/airlift';
import * as THREE from 'three';
import { LANDING, type MountDef } from '../../data/ships';
import type { Team } from '../../sim/types';
import { InstanceBatch, paintFor, pose } from '../instances';
import { type Model } from '../models/assets';
import { ducking } from '../bridges';
import { type DeckWalk, deckWalks } from '../decks';
import { type Deform, shadowMaterial } from '../fog';
import { surfaceMaterial } from '../surface';

const SHADOWS = { castShadow: true, receiveShadow: true };
const base = new THREE.Matrix4();
const top = new THREE.Matrix4();
const part = new THREE.Matrix4();
const barrel = new THREE.Matrix4();
const hinge = new THREE.Matrix4();

/** Halber Schiffsrumpf, der Schnitt mit gezackter Kante passiert im Shader. */
const HALVES: Deform = {
  key: 'rumpfhaelfte',
  code: `
    attribute vec4 iShard;
    varying vec3 vLocal;
    flat varying vec4 vShard;
    void deform(inout vec3 p, inout vec3 n) {
      vLocal = p;
      vShard = iShard;
      glowScale = 0.;
    }`,
};

let discLook: THREE.MeshBasicMaterial | null = null;
/** Flirrende Scheibe über den Rotorblättern: weiche Streifen, die mit den Blättern umlaufen, und ein heller Rand. */
function discMaterial(): THREE.MeshBasicMaterial {
  if (discLook) return discLook;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const sweep = ctx.createConicGradient(0, 128, 128);
  for (let i = 0; i <= 24; i++) sweep.addColorStop(i / 24, i % 6 === 0 ? 'rgba(20,24,28,.5)' : i % 6 === 1 ? 'rgba(210,220,226,.2)' : 'rgba(40,46,52,.13)');
  ctx.fillStyle = sweep;
  ctx.beginPath();
  ctx.arc(128, 128, 126, 0, 7);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(236,226,170,.34)';
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, 7);
  ctx.stroke();
  // Innen dünner, dort laufen die Blätter langsamer
  ctx.globalCompositeOperation = 'destination-out';
  const hole = ctx.createRadialGradient(128, 128, 0, 128, 128, 60);
  hole.addColorStop(0, 'rgba(0,0,0,.95)');
  hole.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hole;
  ctx.fillRect(0, 0, 256, 256);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return (discLook = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
}

/** Rumpf mit einem Oberteil, das sich um die eigene Achse dreht. */
export class SpinningModel {
  private readonly batches: Record<string, { body: InstanceBatch; tops: InstanceBatch[]; tail: InstanceBatch | null }> = {};
  private readonly tailAt: THREE.Vector3 | null;
  private readonly pivots: THREE.Vector3[];
  private readonly disc: InstanceBatch | null;

  /** `disc`: Radius der flirrenden Rotorscheibe, 0 = keine. */
  constructor(scene: THREE.Scene, model: Model, bodyName: string, topName: string, private readonly propeller = false, private readonly radius = 0) {
    this.disc = radius ? new InstanceBatch(scene, new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), discMaterial(), { renderOrder: 3 }, 4) : null;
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
    this.disc?.begin();
    for (const b of Object.values(this.batches)) {
      b.body.begin();
      for (const t of b.tops) t.begin();
      b.tail?.begin();
    }
  }

  end(): void {
    this.disc?.end();
    for (const b of Object.values(this.batches)) {
      b.body.end();
      for (const t of b.tops) t.end();
      b.tail?.end();
    }
  }

  draw(team: Team, x: number, y: number, z: number, pitch: number, heading: number, roll: number, angle: number, burnt = false, scale = 1): void {
    const b = this.batches[`${burnt}`]!;
    paintFor(team);
    pose(x, y, z, scale, scale, scale, pitch, heading, roll, base);
    b.body.push(base);
    this.pivots.forEach((p, i) => {
      const turn = i % 2 ? -angle : angle;
      if (this.disc && !burnt) this.disc.push(pose(p.x, p.y + 0.09, p.z, this.radius, 1, this.radius, 0, turn * 0.31, 0, top).premultiply(base));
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
/** Die Düsen leuchten im Modell: Mitte der glühenden Flächen am Heck. */
function nozzleOf(g: THREE.BufferGeometry): { x: number; y: number; z: number } {
  const [p, glow] = [g.getAttribute('position'), g.getAttribute('glow')];
  let [n, x, y, z] = [0, 0, 0, 0];
  if (glow) for (let i = 0; i < p.count; i++) {
    if (glow.getX(i) < 0.4 || p.getZ(i) > -1.2 || Math.abs(p.getX(i)) > 1.2) continue;
    n++;
    x += Math.abs(p.getX(i));
    y += p.getY(i);
    z += p.getZ(i);
  }
  return n ? { x: x / n, y: y / n, z: z / n - 0.1 } : { x: 0.27, y: 0.05, z: -2.9 };
}

/** Bewegliches am Jet, siehe `tools/models/airframe.ts`: Ruder, Leitwerk, Kanzel, Schachtklappen, Lasten, dazu ein abgebrochener Flügel. */
const AIRFRAME: Deform = {
  key: 'jet',
  code: `
    attribute vec4 _a;
    attribute vec2 _b;
    attribute vec4 iCtl; // Querruder, Leitwerk, Kanzel, Schacht
    attribute vec4 iJet; // Lasten 0 bis 1, Schaden, fehlender Flügel, nur dieser Flügel
    varying float vDamage;
    varying vec3 vLocal;
    void swing(inout vec2 p, inout vec2 n, vec2 c, float a) {
      mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
      p = r * (p - c) + c;
      n = r * n;
    }
    void deform(inout vec3 p, inout vec3 n) {
      vDamage = iJet.y;
      vLocal = p * 2.2;
      vec2 hinge = vec2(_a.y, _a.z);
      if (_a.x > 5.5) { if (_a.y > iJet.x) p = vec3(_b.x, _b.y + .1, _a.z); }
      else if (_a.x > 4.5) swing(p.xy, n.xy, vec2(_b.x, _a.y), _a.w * iCtl.w);
      else if (_a.x > 3.5) swing(p.yz, n.yz, hinge, -iCtl.z);
      else if (_a.x > 2.5) swing(p.xz, n.xz, vec2(_b.x, _a.z), iCtl.x * .8);
      else if (_a.x > 1.5) swing(p.yz, n.yz, hinge, (iCtl.y + iCtl.x * _a.w * .35) * _b.y);
      else if (_a.x > .5) swing(p.yz, n.yz, hinge, iCtl.x * _a.w);
      if (iJet.z * p.x > .8) p = vec3(iJet.z * .7, .05, -.6);
      if (iJet.w != 0. && iJet.w * p.x < .8) p = vec3(iJet.w * .8, .05, -.6);
    }`,
};

/** Wie der Jet gerade steht: Ruder in Bogenmaß, sonst 0 bis 1. `lost`, `only`: −1 oder 1 für den linken oder rechten Flügel. */
export interface JetState { aileron?: number; elevator?: number; canopy?: number; doors?: number; load?: number; damage?: number; lost?: number; only?: number }

export class JetRenderer {
  private readonly batches: Record<string, { hull: InstanceBatch; gear: InstanceBatch; prop: InstanceBatch | null }> = {};
  /** Nabe des Propellers, wenn es einer ist. */
  private readonly hub: THREE.Vector3 | null;
  /** Rechte Düse im Modell, links liegt sie gespiegelt. */
  readonly nozzle: { x: number; y: number; z: number };
  /** Plätze für die Raketen der Jäger. */
  readonly rails: readonly Rail[];
  /** Ältere Modelle ohne Markierungen bleiben starr. */
  private readonly moves: boolean;

  constructor(scene: THREE.Scene, model: Model) {
    this.hub = model.parts.rotor?.at ?? null;
    this.nozzle = nozzleOf(model.parts.hull!.geometry);
    this.moves = model.parts.hull!.geometry.hasAttribute('_a');
    this.rails = railsOf(model.parts.hull!.geometry);
    for (const burnt of [false, true]) {
      const material = surfaceMaterial(model.maps, { burnt });
      const hull = this.moves ? surfaceMaterial(model.maps, { burnt, deform: AIRFRAME, damage: !burnt }) : material;
      this.batches[`${burnt}`] = {
        hull: new InstanceBatch(scene, model.parts.hull!.geometry, hull, this.moves ? { ...SHADOWS, depthMaterial: shadowMaterial(AIRFRAME), attributes: { iCtl: 4, iJet: 4 } } : SHADOWS, 4),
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

  /** `gear`: Fahrwerk, 0 = eingefahren, 1 = draußen. */
  draw(team: Team, x: number, y: number, z: number, pitch: number, heading: number, roll: number, gear: number, burnt = false, scale = 1, spin = 0, o: JetState = {}): void {
    const b = this.batches[`${burnt}`]!;
    paintFor(team);
    pose(x, y, z, scale, scale, scale, pitch, heading, roll, base);
    if (this.moves) b.hull.push(base, o.aileron ?? 0, o.elevator ?? 0, o.canopy ?? 0, o.doors ?? 0, o.load ?? 1, o.damage ?? 0, o.lost ?? 0, o.only ?? 0);
    else if (!o.only) b.hull.push(base);
    if (o.only) return;
    if (gear > 0.02) b.gear.push(pose(0, (1 - gear) * 0.55, 0, 1, 0.4 + gear * 0.6, 1, 0, 0, 0, top).premultiply(base));
    if (b.prop && this.hub) b.prop.push(pose(this.hub.x, this.hub.y, this.hub.z, 1, 1, 1, 0, 0, spin, top).premultiply(base));
  }
}

/** Schiff: Rumpf, Hauptturm und beliebig viele weitere Geschütze, mit eigenem Material für den Untergang. */
export class ShipRenderer {
  private readonly batches: Record<string, Map<string, InstanceBatch>> = {};
  private readonly pivot: THREE.Vector3 | null;
  /** Drehpunkt der hebbaren Rohre im Turm, nur bei schweren Türmen. */
  private readonly tubes: THREE.Vector3 | null;
  private readonly platform: THREE.Vector3 | null;
  /** Suchradare an den Masten, sie drehen sich ständig. */
  private readonly radars: [string, THREE.Vector3][];
  /** Uhr der Darstellung, wird vor dem Zeichnen gesetzt. */
  time = 0;

  /** Höchster Punkt am Mast in Modelleinheiten, dort hängen Flaggen und Lampe. */
  readonly mast: THREE.Vector3;
  private paths: DeckWalk[] | null = null;

  private halves: InstanceBatch | null = null;

  constructor(private readonly scene: THREE.Scene, private readonly model: Model) {
    this.pivot = model.parts.turret?.at ?? null;
    this.tubes = model.parts.rohre?.at ?? null;
    this.platform = model.parts.aufzug?.at ?? null;
    this.radars = Object.entries(model.parts).filter(([name]) => name.startsWith('radar')).map(([name, part]) => [name, part!.at]);
    this.mast = this.radars[0]?.[1] ?? new THREE.Vector3(0, 4, 0);
    for (const burnt of [false, true]) {
      const material = surfaceMaterial(model.maps, { burnt, deform: ducking });
      this.batches[`${burnt}`] = new Map(Object.entries(model.parts).map(([name, part]) => [name, new InstanceBatch(scene, part!.geometry, material, SHADOWS, 4)]));
    }
  }

  begin(): void {
    for (const parts of Object.values(this.batches)) for (const b of parts.values()) b.begin();
    this.halves?.begin();
  }

  end(): void {
    for (const parts of Object.values(this.batches)) for (const b of parts.values()) b.end();
    this.halves?.end();
  }

  /** Freie Wege an Deck, einmal je Modell gesucht. */
  walks(scale: number): DeckWalk[] {
    return (this.paths ??= deckWalks(this.model.parts.hull!.geometry, scale));
  }

  /** Auseinandergebrochenes Schiff: Heck und Bug an ihrer eigenen Lage, Türme und Masten bleiben an ihrer Hälfte. `at`: Bruchstelle in Modelleinheiten. */
  drawBroken(team: Team, stern: THREE.Matrix4, bow: THREE.Matrix4, at: number, turret: number, mounts: readonly MountDef[], scale: number): void {
    if (!this.halves) {
      const material = surfaceMaterial(this.model.maps, { deform: HALVES, shards: true });
      material.side = THREE.DoubleSide;
      this.halves = new InstanceBatch(this.scene, this.model.parts.hull!.geometry, material, { receiveShadow: true, attributes: { iShard: 4 } }, 2);
    }
    paintFor(team);
    this.halves.push(stern, -1, 0, at, -1);
    this.halves.push(bow, 1, 0, at, -1);
    const parts = this.batches.true!;
    const half = (z: number): THREE.Matrix4 => (z > at ? bow : stern);
    if (this.pivot) parts.get('turret')?.push(pose(this.pivot.x, this.pivot.y, this.pivot.z, 1, 1, 1, 0, turret, 0, top).premultiply(half(this.pivot.z)));
    for (const [name, p] of this.radars) parts.get(name)!.push(pose(p.x, p.y, p.z, 1, 1, 1, 0, 0, 0, top).premultiply(half(p.z)));
    for (const { part: name, at: [mx, mz, my], rest } of mounts) if (name) parts.get(name === 'turm' ? 'turret' : name)?.push(pose(mx / scale, my / scale, mz / scale, 1, 1, 1, 0, rest, 0, top).premultiply(half(mz / scale)));
  }

  /** `turret`: Drehung des Hauptturms gegenüber dem Rumpf, `angles`: dasselbe für jedes Geschütz aus `mounts`. `recoil`: Rücklauf je Geschütz, −1 = Hauptturm. */
  draw(team: Team, x: number, y: number, z: number, pitch: number, heading: number, roll: number, turret: number, mounts: readonly MountDef[] = [], angles: (i: number) => number = () => 0, burnt = false, recoil: (i: number) => number = () => 0, ramp = 0, seed = 0, scale = 1, lift: (i: number) => number = () => 0, sunk = 0): void {
    const parts = this.batches[`${burnt}`]!;
    /** Schwerer Turm: Der Kasten bleibt, nur die Rohre heben sich und laufen zurück. */
    const heavy = (at: THREE.Matrix4, i: number): void => {
      const tubes = this.tubes;
      if (tubes) parts.get('rohre')!.push(part.makeRotationX(-lift(i)).multiply(barrel.makeTranslation(0, 0, -recoil(i) * 1.6)).premultiply(hinge.makeTranslation(tubes.x, tubes.y, tubes.z)).premultiply(at));
    };
    paintFor(team);
    pose(x, y, z, scale, scale, scale, pitch, heading, roll, base);
    parts.get('hull')!.push(base);
    if (this.pivot) {
      const back = this.tubes ? 0 : recoil(-1);
      const at = pose(this.pivot.x - Math.sin(turret) * back, this.pivot.y, this.pivot.z - Math.cos(turret) * back, 1, 1, 1, 0, turret, 0, top).premultiply(base);
      parts.get('turret')?.push(at);
      heavy(at, -1);
    }
    this.radars.forEach(([name, at], i) => parts.get(name)!.push(pose(at.x, at.y, at.z, 1, 1, 1, 0, (burnt ? 0 : this.time * (i ? -2.6 : 1.9)) + seed * 1.7, 0, top).premultiply(base)));
    // Aufzug des Trägers, `sunk` unter dem Deck
    if (this.platform) parts.get('aufzug')?.push(pose(this.platform.x, this.platform.y - sunk / scale, this.platform.z, 1, 1, 1, 0, 0, 0, top).premultiply(base));
    // Bugklappe: 0 = zu, 1 = liegt auf dem Strand
    const { at: [rx, ry, rz], closed, open } = LANDING.ramp;
    parts.get('klappe')?.push(pose(rx, ry, rz, 1, 1, 1, closed + (open - closed) * ramp, 0, 0, top).premultiply(base));
    mounts.forEach(({ part, at }, i) => {
      if (!part) return;
      const big = part === 'turm' && this.tubes !== null;
      const [a, back] = [angles(i), big ? 0 : recoil(i)];
      const spot = pose(at[0] / scale - Math.sin(a) * back, at[2] / scale, at[1] / scale - Math.cos(a) * back, 1, 1, 1, 0, a, 0, top).premultiply(base);
      parts.get(part === 'turm' ? 'turret' : part)?.push(spot);
      if (big) heavy(spot, i);
    });
  }
}
