/** Bodenmannschaft an Flughafen und Trägerdeck: Einweiser, Startzeichen am Katapult, Waffenwagen und Raketen für leere Jets. Nur Darstellung. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GROUND_CREW as G, JET, LOADERS, SAILORS } from '../data/animation';
import { DECK, DECK_PLAN, shipScale } from '../data/ships';
import { SEA_LEVEL } from '../data/map';
import { floorAt } from '../sim/world';
import type { Building, Team, Unit } from '../sim/types';
import { type ClipName, moveSoldier, newSoldierPose, type SoldierPose, SoldierRenderer } from './animated/soldiers';
import { InstanceBatch, pose } from './instances';
import type { DeckWalk } from './decks';
import type { ModelAssets } from './models/assets';
import { box, tinted } from './workshop';

const K = shipScale('traeger');
/** Ort, an dem die Leute stehen: Schiff, Jet oder Stellplatz. Alles darauf rechnet seitlich und nach vorn. */
interface Frame { x: number; y: number; z: number; heading: number }
interface Man { pose: SoldierPose; x: number; z: number; heading: number; rest: number; leg: number; seen: number }
type Kind = 'deck' | 'waffen' | 'pilot';
const MODEL = { deck: 'decksmann', waffen: 'arbeiter', pilot: 'pilot' } as const;

function cartGeometry(): THREE.BufferGeometry {
  const parts = [box(0.8, 0.12, 1.9, 0, 0.42, 0, '#6d7358'), box(0.08, 0.3, 1.5, -0.3, 0.6, 0, '#3b4144'), box(0.08, 0.3, 1.5, 0.3, 0.6, 0, '#3b4144'), box(0.06, 0.06, 0.9, 0, 0.4, 1.3, '#2b2f31')];
  for (const x of [-0.42, 0.42]) for (const z of [-0.65, 0.65]) parts.push(tinted(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 10).rotateZ(Math.PI / 2).translate(x, 0.2, z), '#17191a'));
  return mergeGeometries(parts);
}
function missileGeometry(): THREE.BufferGeometry {
  const parts = [tinted(new THREE.CylinderGeometry(0.075, 0.075, 1.25, 8).rotateX(Math.PI / 2), '#e6e4da'), tinted(new THREE.ConeGeometry(0.075, 0.25, 8).rotateX(Math.PI / 2).translate(0, 0, 0.75), '#3a3f42'), tinted(new THREE.CylinderGeometry(0.078, 0.078, 0.08, 8).rotateX(Math.PI / 2).translate(0, 0, 0.35), '#d9a31f')];
  for (const z of [-0.5, 0.1]) parts.push(box(0.4, 0.015, 0.16, 0, 0, z, '#8d9294'), box(0.015, 0.4, 0.16, 0, 0, z, '#8d9294'));
  return mergeGeometries(parts);
}

export class GroundCrew {
  private readonly crews: Record<Kind, SoldierRenderer>;
  private readonly cart: InstanceBatch;
  private readonly missile: InstanceBatch;
  private readonly men = new Map<string, Man>();
  /** Jets, deren Pilot noch aussteigt: Sekunden seit dem Abstellen. */
  private readonly returned = new Map<number, number>();
  private round = 0;
  /** Matrosen in diesem Bild, über alle Schiffe. */
  private sailors = 0;

  constructor(scene: THREE.Scene, private readonly assets: ModelAssets) {
    this.crews = { deck: new SoldierRenderer(scene, assets.soldiers.decksmann), waffen: new SoldierRenderer(scene, assets.soldiers.arbeiter), pilot: new SoldierRenderer(scene, assets.soldiers.pilot) };
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.2 });
    this.cart = new InstanceBatch(scene, cartGeometry(), paint, { castShadow: true, receiveShadow: true }, 8);
    this.missile = new InstanceBatch(scene, missileGeometry(), paint, { castShadow: true }, 32);
  }

  begin(): void {
    this.round++;
    this.sailors = 0;
    for (const b of [...Object.values(this.crews), this.cart, this.missile]) b.begin();
  }

  end(): void {
    for (const b of [...Object.values(this.crews), this.cart, this.missile]) b.end();
    for (const [key, m] of this.men) if (this.round - m.seen > 30) this.men.delete(key);
  }

  /** Lässt einen Mann zu seinem Platz gehen und dort etwas tun. Gibt zurück, ob er da ist. */
  private act(key: string, kind: Kind, team: Team, f: Frame, x: number, z: number, face: number, doing: ClipName, dt: number, o: { from?: readonly [number, number]; walk?: ClipName; pace?: number } = {}): Man & { there: boolean } {
    let m = this.men.get(key);
    if (!m) {
      const [sx, sz] = o.from ?? [x, z];
      this.men.set(key, (m = { pose: newSoldierPose(sx, sz, key.length * 7 + this.men.size, face), x: sx, z: sz, heading: face, rest: 0, leg: 0, seen: this.round }));
    }
    m.seen = this.round;
    const [dx, dz] = [x - m.x, z - m.z];
    const far = Math.hypot(dx, dz);
    const there = far < 0.06;
    const pace = o.pace ?? G.pace;
    if (!there) {
      const way = Math.min(far, pace * dt);
      m.x += (dx / far) * way;
      m.z += (dz / far) * way;
    }
    const heading = there ? face : Math.atan2(dx, dz);
    // Bewegt sich in den Maßen des Decks, damit die Füße nicht mit dem Schiff rutschen
    moveSoldier(this.assets.soldiers[MODEL[kind]], m.pose, { x: m.x, z: m.z, heading, turret: heading, speed: 0, engaged: false, doing: there ? doing : pace > 3 ? 'fliehen' : (o.walk ?? 'frei_gehen') }, dt);
    const [wx, wz] = spot(f, m.x, m.z);
    this.crews[kind].draw(team, { ...m.pose, x: wx, z: wz }, f.y, m.pose.heading + f.heading);
    return Object.assign(m, { there });
  }

  /** Leben auf dem Trägerdeck. `jets`: alle, die zu diesem Schiff gehören. */
  deck(ship: Unit, jets: readonly Unit[], x: number, z: number, heading: number, dt: number): void {
    const f: Frame = { x, y: SEA_LEVEL + DECK_PLAN.height * K, z, heading };
    const id = `s${ship.id}`;
    // Startzeichen: Wer an der Linie steht oder gerade losrollt, bekommt es von seinem Mann am Katapult
    G.deck.shooters.forEach(([sx, sz, face], lane) => {
      const goes = jets.some((j) => (j.flight!.phase === 'roll' || (j.flight!.phase === 'out' && j.flight!.spool)) && (j.flight!.lane ?? 0) === lane && j.flight!.alt < DECK.freeAt);
      this.act(`${id}k${lane}`, 'deck', ship.team, f, sx * K, sz * K, face, goes ? 'startzeichen' : 'frei_stehen', dt);
    });
    const [lx, lz] = G.deck.landing;
    const lands = jets.some((j) => j.flight!.phase === 'final');
    this.act(`${id}l`, 'deck', ship.team, f, lx * K, lz * K, Math.PI, lands ? 'einwinken' : 'frei_stehen', dt);
    G.deck.walks.forEach(([ax, az, bx, bz], i) => {
      const key = `${id}w${i}`;
      const leg = this.men.get(key)?.leg ?? 0;
      const m = this.act(key, i % 2 ? 'waffen' : 'deck', ship.team, f, (leg % 2 ? bx : ax) * K, (leg % 2 ? bz : az) * K, i * 2 + leg, i % 2 ? 'arbeiten' : 'frei_stehen', dt, { from: [bx * K, bz * K] });
      if (m.there && (m.rest += dt) > G.rest + i) [m.rest, m.leg] = [0, m.leg + 1];
    });
    let served = 0;
    for (const j of jets) if (j.flight!.phase === 'parked' && !j.flight!.deck && served < G.most && this.arm(j, { x: j.x, y: f.y, z: j.z, heading: j.heading }, G.deck.cart, dt)) served++;
  }

  /** Raketenabwehr: Fehlen Abfangraketen, bringt ein Trupp neue vom Wagen zum Werfer. */
  battery(b: Building, missing: number, heading: number, dt: number): void {
    if (missing < LOADERS.from) return;
    const f: Frame = { x: b.x, y: b.y + G.ground, z: b.z, heading };
    this.haul(`a${b.id}`, b.team, f, LOADERS.cart, LOADERS.launcher, Math.min(LOADERS.most, missing), b.id, dt);
  }

  /**
   * Matrosen auf einem Kriegsschiff: gehen ihre Wege ab, rennen bei Alarm zu den Geschützen und löschen, wenn es brennt.
   * `lift`: Höhe des Decks an dieser Stelle, mit Seegang. `hose` wird mit Anfang und Ziel des Wasserstrahls gerufen.
   */
  warship(ship: Unit, walks: readonly DeckWalk[], scale: number, x: number, z: number, heading: number, alarm: boolean, lift: (ax: number, az: number, y: number) => number, hose: (x: number, y: number, z: number, tx: number, ty: number, tz: number) => void, dt: number): void {
    const burning = ship.hp < ship.maxHp * SAILORS.hoseBelow;
    walks.slice(0, SAILORS.each).forEach((l, i) => {
      if (this.sailors >= SAILORS.most) return;
      this.sailors++;
      const key = `m${ship.id}/${i}`;
      const old = this.men.get(key);
      const leg = old?.leg ?? i;
      const [ax, az, bx, bz] = [l.ax * scale, l.az * scale, l.bx * scale, l.bz * scale];
      const fights = burning && i < 2;
      // Beim Löschen bleibt er stehen, wo er gerade am nächsten zur Schiffsmitte ist
      const end = fights ? Math.abs(az) > Math.abs(bz) : leg % 2 === 1;
      const [tx, tz] = end ? [bx, bz] : [ax, az];
      const y = lift(old?.x ?? tx, old?.z ?? tz, l.y * scale);
      const toFire = Math.atan2(-tx, -tz);
      const m = this.act(key, i % 2 ? 'waffen' : 'deck', ship.team, { x, y, z, heading }, tx, tz, fights ? toFire : alarm ? Math.sign(tx || 1) * 1.57 : leg * 1.9 + i, fights || alarm ? 'arbeiten' : 'frei_stehen', dt, { pace: alarm || burning ? SAILORS.run : SAILORS.pace * (0.85 + ((ship.id + i) % 4) * 0.1), from: [(ax + bx) / 2, (az + bz) / 2] });
      if (fights && m.there) {
        const [px, pz] = spot({ x, y, z, heading }, m.x + Math.sin(toFire) * 0.5, m.z + Math.cos(toFire) * 0.5);
        const [fx, fz] = spot({ x, y, z, heading }, tx * 0.2, tz - Math.sign(tz) * Math.min(Math.abs(tz), SAILORS.hose));
        hose(px, y + 1.25, pz, fx, y + 1.6, fz);
      }
      if (m.there && !fights && (m.rest += dt) > (alarm ? 1.4 : SAILORS.rest + (i % 3))) [m.rest, m.leg] = [0, leg + 1];
    });
  }

  /** Leben auf dem Flughafen: Einweiser für heimkehrende Jets, Waffenwagen an den leeren. */
  airfield(base: Building, jets: readonly Unit[], slotOf: (slot: number) => { x: number; z: number; heading: number }, dt: number): void {
    let served = 0;
    for (const j of jets) {
      const fl = j.flight!;
      if (fl.slot < 0) continue;
      // Gerade abgestellt: Der Pilot steigt aus und geht zur Halle
      if (fl.phase === 'in') this.returned.set(j.id, 0);
      const since = this.returned.get(j.id);
      if (since !== undefined && fl.phase === 'parked') {
        this.returned.set(j.id, since + dt);
        if (since > JET.pilot.seconds) this.returned.delete(j.id);
        else if (since > JET.pilot.wait) this.act(`p${j.id}`, 'pilot', base.team, { x: j.x, y: floorAt(base, j.x, j.z) + G.ground, z: j.z, heading: j.heading }, JET.pilot.to[0], JET.pilot.to[1], Math.PI, 'frei_stehen', dt, { from: JET.pilot.from });
      }
      if (fl.phase === 'in' || fl.phase === 'rollout') {
        const s = slotOf(fl.slot);
        const f: Frame = { ...s, y: floorAt(base, s.x, s.z) + G.ground };
        this.act(`b${base.id}e${fl.slot}`, 'deck', base.team, f, G.guide.x, G.guide.z, Math.PI + 0.35, 'einwinken', dt, { from: G.guide.from, pace: 4.2 });
      } else if (fl.phase === 'parked' && served < G.most && this.arm(j, { x: j.x, y: floorAt(base, j.x, j.z) + G.ground, z: j.z, heading: j.heading }, G.cart, dt)) served++;
    }
  }

  /** Bewaffnet einen leeren Jet: Ein Mann trägt Rakete für Rakete vom Wagen unter den Flügel. */
  private arm(j: Unit, f: Frame, at: { cart: readonly [number, number]; wing: readonly [number, number] }, dt: number): boolean {
    const missing = j.def.jet!.ammo - j.flight!.ammo;
    if (missing <= 0) return false;
    this.haul(`j${j.id}`, j.team, f, at.cart, at.wing, missing, j.id, dt);
    return true;
  }

  /** Ein Mann trägt Rakete für Rakete vom Wagen `cart` nach `wing`. */
  private haul(key: string, team: Team, f: Frame, cart: readonly [number, number], wing: readonly [number, number], missing: number, seed: number, dt: number): void {
    const [cx, cz] = cart;
    const [wx, wz] = wing;
    const place = (x: number, y: number, z: number): void => {
      const [px, pz] = spot(f, x, z);
      this.missile.push(pose(px, f.y + y, pz, 1, 1, 1, 0, f.heading));
    };
    const [px, pz] = spot(f, cx, cz);
    this.cart.push(pose(px, f.y, pz, 1, 1, 1, 0, f.heading));
    for (let i = 0; i < Math.min(4, missing); i++) place(cx + (i % 2 ? 0.17 : -0.17), 0.74 + Math.floor(i / 2) * 0.2, cz);
    const leg = this.men.get(key)?.leg ?? 0;
    const loaded = leg % 2 === 0;
    const m = this.act(key, 'waffen', team, f, loaded ? wx : cx - Math.sign(cx) * 0.75, loaded ? wz : cz, loaded ? 0 : (Math.sign(cx) * Math.PI) / 2, 'arbeiten', dt, { from: [cx - Math.sign(cx) * 0.75, cz], walk: loaded ? 'tragen' : 'frei_gehen', pace: G.pace * (0.82 + ((seed * 7) % 5) * 0.09) });
    if (loaded && !m.there) place(m.x + Math.sin(m.pose.heading) * 0.36, 1.32, m.z + Math.cos(m.pose.heading) * 0.36);
    if (m.there && (m.rest += dt) > G.mount) [m.rest, m.leg] = [0, m.leg + 1];
  }
}

const spot = (f: Frame, x: number, z: number): [number, number] => {
  const [sin, cos] = [Math.sin(f.heading), Math.cos(f.heading)];
  return [f.x + sin * z + cos * x, f.z + cos * z - sin * x];
};
