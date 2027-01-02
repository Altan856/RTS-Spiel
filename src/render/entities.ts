/** Zeichnet alle Einheiten, Gebäude, Wracks und Jets. Gleiche Modelle liegen in gemeinsamen Stapeln. */
import { BaseLife } from './baseLife';
import { Parade } from './parade';
import type { Route } from '../app/paradeRoute';
import { SHOCK } from '../data/animation';
import { WALL_BLAST } from '../data/animation';
import { WallBlast } from './wallBlast';
import { box } from './workshop';
import { TRENCH } from '../data/fieldcraft';
import { dugIn } from '../sim/fieldcraft';
import { Rails } from './rails';
import { RAILS } from '../data/animation';
import { gunSpot } from '../sim/guns';
import { HUMAN } from '../core/player';
import { footing } from '../sim/airlift';
import { rampInUse } from '../sim/landing';
import { DECK, LANDING, shipScale, HULL } from '../data/ships';
import { Wakes } from './wakes';
import { onSite, scaleOf } from './site';
import { isWall } from '../sim/walls';
import { type Facing, facingAngle, unturned } from '../core/facing';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WALLS } from '../data/walls';
import { clamp, lerp, lerpAngle, smoothstep, wrapAngle } from '../core/math';
import { BOMB_RUN, FLIGHT } from '../data/airfield';
import { BOMBING } from '../data/bombing';
import { BowWaves } from './bowWaves';
import { Burners } from './burners';
import { Signals } from './signals';
import { BOW } from '../data/wakes';
import { SHIELDS } from '../data/missiles';
import { BOMBER, CONTRAIL, ELEVATION, VAPOUR, HELI, JET, FLAG_MOUNTS, GATE, NAVAL_RECOIL, PARACHUTE, RUIN, CHEER, COMMANDER, SAILORS, SHIPBREAK, SOLDIER_MOTION, ASSEMBLY, BOARDING, TANK_HIT, TANK_WRECK, TURRETS } from '../data/animation';
import { BUILDINGS, type BuildingType } from '../data/buildings';
import type { Look } from '../data/construction';
import { COUNTRIES, type CountryType } from '../data/countries';
import { CRASH, FLARES, HARVEST, TRANSPORT, WRECKS } from '../data/rules';
import { rideWaves } from './sea';
import { Vapour } from './vapour';
import { SEA_LEVEL } from '../data/map';
import { isShip, UNITS, type UnitType } from '../data/units';
import { CELL, GRID, heightAt, WORLD } from '../map/terrain';
import { MOUNTAINS } from '../data/landscape';
import { liftDepth } from '../sim/carrier';
import { type Building, type Entity, type GameEvent, type House, MAX_TEAMS, type PerTeam, perTeam, type Team, type Unit, type World, type Wreck } from '../sim/types';
import { floorAt, AIR_HEIGHT, allied, fallRate, isSeen, isVisibleAt, TICK } from '../sim/world';
import { type HouseLook, houseLook } from './houseLook';
import { type BuildingMotion, BuildingRenderer } from './animated/buildings';
import { FlagRenderer } from './animated/flags';
import {
  advanceDeath, type ClipName, dieSoldier, fireSoldier, jerkSoldier, moveSoldier, newSoldierPose, type SoldierPose, SoldierRenderer,
} from './animated/soldiers';
import { FreighterRenderer, JetRenderer, type JetState, ShipRenderer, SpinningModel } from './animated/structures';
import { TrackMarks } from './animated/trackMarks';
import { BuildingLife } from './life';
import { fireVehicle, isVehicle, moveVehicle, newVehiclePose, shakeVehicle, type TurretOffset, type VehiclePose, VehicleRenderer, type VehicleType } from './animated/vehicles';
import type { Effects } from './effects';
import { InstanceBatch, paintFor, pose } from './instances';
import { type Model, type ModelAssets, type SoldierName } from './models/assets';
import type { SoldierModel } from './models/skeletonBake';
import { surfaceMaterial, TEAM_PAINT } from './surface';
import { CAPTIVES } from '../data/captives';
import { seatPath } from '../sim/captives';
import { parkHeading, slotPosition } from '../sim/jets';
import { GroundCrew } from './groundCrew';
import { GunParts } from './gunParts';
import { Workshop } from './workshop';

/** Wie schießt er im Stehen? Scharfschützen liegen, jeder dritte Schütze kniet. */
const stanceOf = (u: Unit): ClipName | undefined =>
  u.type === 'moerser' ? 'moerser' : u.type === 'scharfschuetze' ? 'liegen_feuern' : u.type !== 'kommando' && u.id % SOLDIER_MOTION.kneelEvery === 0 ? 'knien_feuern' : undefined;

type Killed = Extract<GameEvent, { type: 'killed' }>;

const isSoldier = (type: UnitType): type is SoldierName => UNITS[type].armor === 'infantry';
/** So hoch über dem Boden sitzt der Rumpf, wenn die Räder stehen. */
const LANDED = 0.25;
const HELICOPTERS = ['falke', 'adler', 'drohne', 'lastenheli', 'langdrohne', 'spaeher', 'kamikaze'] as const;
/** Ist ein Modell noch nicht geladen, springt ein ähnliches ein. */
/** Gebäude mit Geschütz oder Werfer, der sich dreht. */
type TurretType = Exclude<keyof typeof TURRETS, 'lift' | 'radar'>;
const isTurret = (type: string): type is TurretType => type in TURRETS && type !== 'lift' && type !== 'radar';
const STAND_INS: Partial<Record<string, string>> = {
  bordjet: 'sperber', sturzdrohne: 'sperber', sprengboot: 'patrouille', kamikaze: 'falke', sprengwagen: 'fuchs', technical: 'fuchs', transporter: 'fuchs', taifun: 'hagel', kuppel: 'hagel', schirm: 'stachel', lastenheli: 'falke', spaeher: 'falke', langdrohne: 'falke', glutwerfer: 'hagel', lichtlanze: 'stachel', wuestenjaeger: 'fuchs', donnerkeil: 'hagel', bergpanzer: 'bulle', railpanzer: 'bulle', kampfgespann: 'fuchs', jaguar: 'bulle', schlachtschiff: 'kreuzer',
  scharfschuetze: 'schuetze', moerser: 'rakete', sanitaeter: 'schuetze', pionier: 'schuetze', kommando: 'schuetze', offizier: 'schuetze',
};
/** Nachbarfelder einer Mauer, die ersten vier zeigen nach vorn, die anderen vier genau entgegengesetzt. */
const WALL_SIDES = [[1, 0], [0, 1], [1, 1], [-1, 1], [-1, 0], [0, -1], [-1, -1], [1, -1]] as const;
/** Waffen, bei denen nach dem Gefecht ein neues Magazin kommt. */
const MAGAZINES: ReadonlySet<string | undefined> = new Set(['mg', 'gatling']);
/** Höhe des Laderaums, solange jemand über die Bugklappe läuft. */
const onRamp = (u: Unit): number => (u.exit?.angle !== undefined && !u.exit.into ? SEA_LEVEL + LANDING.deck : -99);
/** Drehzahl des Rotors. */
const ROTOR_SPEED: Record<(typeof HELICOPTERS)[number], number> = { falke: 26, adler: 19, drohne: 44, lastenheli: 21, langdrohne: 34, spaeher: 34, kamikaze: 46 };
/** Drohnen mit Flügeln: Propeller drehen sich um die Längsachse. */
const WINGED = new Set<UnitType>(['langdrohne', 'spaeher', 'kamikaze']);
const JETS = ['sperber', 'habicht', 'bordjet', 'sturzdrohne'] as const;
/** Bordjets sind kleiner als ihre Geschwister an Land, damit sechs an Deck passen. */
const JET_SCALE: Partial<Record<UnitType, number>> = { bordjet: 1.14, sturzdrohne: 0.9, sperber: 1.14, habicht: 1.18 };
/** Rettungsinsel: zwei orange Schläuche mit spitzem Zeltdach. */
function raftGeometry(): THREE.BufferGeometry {
  const tint = (g: THREE.BufferGeometry, color: string): THREE.BufferGeometry => {
    const c = new THREE.Color(color);
    const n = g.attributes.position!.count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat()), 3));
    return g;
  };
  return mergeGeometries([
    tint(new THREE.TorusGeometry(0.85, 0.2, 7, 14).rotateX(Math.PI / 2), '#e0561c'),
    tint(new THREE.TorusGeometry(0.82, 0.17, 7, 14).rotateX(Math.PI / 2).translate(0, 0.28, 0), '#23262a'),
    tint(new THREE.ConeGeometry(0.86, 0.75, 8, 1, true).translate(0, 0.75, 0), '#f0731f'),
    tint(new THREE.SphereGeometry(0.07, 6, 5).translate(0, 1.15, 0), '#f4f1e4'),
  ]);
}

/** Wellengang: Heben, Nicken und Rollen, große Schiffe liegen ruhiger. */
const SINK_SECONDS = 11;
/** Nachschub aus der Luft: Abstand, Fallzeit und Höhe. */
const DROP = { every: 17, falls: 6.5, height: 17 };
type JetType = (typeof JETS)[number];
const isJet = (type: UnitType): type is JetType => (JETS as readonly string[]).includes(type);
type HelicopterType = (typeof HELICOPTERS)[number];
const isHelicopter = (type: UnitType): type is HelicopterType => (HELICOPTERS as readonly string[]).includes(type);
/** Diese Fahrzeuge hinterlassen Kettenspuren. */
const TRACKED: ReadonlySet<UnitType> = new Set(['bulle', 'walze', 'koloss', 'haubitze', 'stachel', 'schirm', 'bulldozer', 'glutwerfer', 'bergpanzer', 'railpanzer']);

interface Fallen {
  type: SoldierName;
  team: Team;
  pose: SoldierPose;
  heading: number;
  y: number;
  age: number;
  /** Fliegt noch: Höhe über dem Boden, Tempo und Drehung. */
  air?: { y: number; vy: number; vx: number; vz: number; spin: number };
}

interface Ruin {
  type: BuildingType;
  facing: Facing;
  team: Team;
  x: number;
  y: number;
  z: number;
  height: number;
  progress: number;
  turret: number;
  size: number;
  turn: number;
  lean: number;
  age: number;
  /** Bruchstücke, wenn es groß genug ist. */
  shards?: Shard[];
  wall?: readonly number[];
  /** Stadthaus, sieht in jedem Land gleich aus. */
  civil?: boolean;
}

/** Ein Brocken: Teil des Gebäudes, Lage seiner Mitte, wann er losbricht und wohin er kippt. */
interface Shard {
  part: [number, number, number, number];
  /** Mitte im Modell und ab der Gebäudemitte auf der Karte. */
  local: [number, number, number];
  dx: number;
  dz: number;
  delay: number;
  push: number;
  tilt: number;
  /** Fallhöhe und Sekunden bis zum Aufschlag. */
  drop: number;
  hitAt: number;
  landed: boolean;
}

/** Größter Sprung zwischen zwei Bildern. Mehr heißt: Die Einheit war außer Sicht. */
const MAX_JUMP = 3;
/** Fallzeit eines abgeschossenen Hubschraubers. */
const CRASH_SECONDS = CRASH.helicopter;
/** So weit rutscht ein großes Flugzeug nach dem Aufschlag. */
const CRASH_SLIDE = 11;

/** Lage eines Fahrzeugs in der Luft oder auf See. Bei Jets dazu Ruder, Kanzel, Schacht und Schub, alles weich nachgeführt. */
interface JetPose { roll: number; pitch: number; lift?: number; heading: number; speed?: number; vapour?: number; high?: number; aileron?: number; elevator?: number; canopy?: number; doors?: number; power?: number; parked?: number; dipped?: number; health?: number; alarm?: number }

export class EntityRenderer {
  /** Schlüssel überall: Aussehen des Landes und Art, ohne Aussehen gilt das Modell des Syndikats. */
  private readonly vehicles = new Map<string, VehicleRenderer>();
  private readonly soldiers = new Map<string, { renderer: SoldierRenderer; model: SoldierModel }>();
  private looks: PerTeam<Look> = perTeam(MAX_TEAMS, () => '');
  private countries: PerTeam<CountryType> = perTeam(MAX_TEAMS, () => 'syndikat');
  private readonly helicopters = new Map<string, SpinningModel>();
  private readonly buildings: BuildingRenderer;
  private readonly life: BuildingLife;
  private readonly fighters = new Map<string, JetRenderer>();
  private readonly ships = new Map<string, ShipRenderer>();
  private readonly gates = new WeakMap<Building, number>();
  private turrets = new WeakMap<Building, { pitch: number; since: [number, number] }>();
  private readonly vapour: Vapour;
  private readonly bombers = new Map<string, { batch: InstanceBatch; jets: readonly (readonly [number, number, number])[]; tips: readonly [number, number] }>();
  private readonly freighters = new Map<string, FreighterRenderer>();
  private readonly chutes: PerTeam<InstanceBatch>;
  private readonly canopies: InstanceBatch;
  private readonly rope: InstanceBatch;
  private readonly ropes = new WeakMap<Unit, { out: number; gone: number }>();
  /** Soldaten, die gerade am Seil hängen. */
  private climbers: Unit[] = [];
  private readonly crate: InstanceBatch;
  private readonly raftBatch: InstanceBatch;
  private readonly stretchers: InstanceBatch;
  private readonly baseLife: BaseLife;
  private readonly wallBlast: WallBlast;
  private readonly workshop: Workshop;
  private readonly groundCrew: GroundCrew;
  private readonly burners: Burners;
  private readonly rails: Rails;
  private readonly bowWaves: BowWaves;
  private readonly signals: Signals;
  private readonly gunParts: GunParts;
  private readonly marks: TrackMarks;
  private readonly flags: FlagRenderer;

  private vehiclePoses = new WeakMap<Unit, VehiclePose>();
  private soldierPoses = new WeakMap<Unit, SoldierPose>();
  private wreckPoses = new WeakMap<Wreck, VehiclePose>();
  private banks = new WeakMap<Unit, JetPose>();
  private blades = new WeakMap<Unit, number>();
  private landed = new WeakSet<Wreck>();
  private fallen: Fallen[] = [];
  /** Im Feuer Gefallene brennen noch so viele Sekunden. */
  private readonly charred = new WeakMap<object, number>();
  private ruins: Ruin[] = [];
  private time = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly effects: Effects,
    private readonly assets: ModelAssets,
    private readonly inView: (x: number, z: number) => boolean,
  ) {
    const { models, soldiers } = assets;
    for (const [name, model] of Object.entries(models)) this.addModel('', name, model);
    for (const name of ['schuetze', 'rakete', 'pilot', 'fahrer'] as const) this.soldiers.set(name, { renderer: new SoldierRenderer(scene, soldiers[name]), model: soldiers[name] });
    this.buildings = new BuildingRenderer(scene, models);
    this.life = new BuildingLife(scene, assets);
    this.freighters.set('frachter', new FreighterRenderer(scene, models.frachter));
    const canopy = (team: Team): InstanceBatch => new InstanceBatch(scene, parachute(true), (this.canopyPaint[team] = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })), { castShadow: true }, 8);
    this.chutes = perTeam(MAX_TEAMS, canopy);
    this.canopies = new InstanceBatch(scene, parachute(false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }), { castShadow: true }, 8);
    this.rope = new InstanceBatch(scene, new THREE.CylinderGeometry(0.035, 0.035, 1, 5).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#2a2620', roughness: 0.9 }), { castShadow: true }, 8);
    this.crate = new InstanceBatch(scene, new THREE.BoxGeometry(0.95, 0.75, 0.8).translate(0, 0.38, 0), new THREE.MeshStandardMaterial({ color: '#8a7a4e', roughness: 0.9 }), { castShadow: true, receiveShadow: true }, 4);
    this.raftBatch = new InstanceBatch(scene, raftGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), { castShadow: true, receiveShadow: true }, 8);
    this.stretchers = new InstanceBatch(scene, mergeGeometries([box(0.86, 0.05, 2.2, 0, 0.2, 0, '#7d8a5a'), ...[-0.43, 0.43].map((x) => box(0.07, 0.07, 2.8, x, 0.2, 0, '#5b4a33')), ...[-0.43, 0.43].flatMap((x) => [-0.85, 0.85].map((z) => box(0.06, 0.18, 0.06, x, 0.09, z, '#3b3f3a')))]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { castShadow: true, receiveShadow: true }, 12);
    this.baseLife = new BaseLife(scene, assets, (team, type) => this.soldierOf(team, type), (x, y, z, dt) => this.effects.weldSparks(x, y, z, dt));
    this.wallBlast = new WallBlast(scene, (x, y, z, dx, dz, strength) => this.effects.wallDust(x, y, z, dx, dz, strength));
    this.workshop = new Workshop(scene);
    this.groundCrew = new GroundCrew(scene, assets);
    this.burners = new Burners(scene);
    this.rails = new Rails(scene);
    this.bowWaves = new BowWaves(scene);
    this.signals = new Signals(scene);
    this.gunParts = new GunParts(scene);
    this.vapour = new Vapour(scene);
    this.marks = new TrackMarks(scene);
    this.wakes = new Wakes(scene);
    this.flags = new FlagRenderer(scene);
  }

  /** Nimmt ein Fahrzeug oder Flugzeug auf. Anderes wird übergangen. */
  private addModel(look: Look, type: string, model: Model): void {
    if (isVehicle(type)) this.vehicles.set(look + type, new VehicleRenderer(this.scene, model, type === 'sammler' ? this.assets.models.vorrat : undefined));
    else if (type === 'bomber') {
      const hull = model.parts.hull!;
      // Die Modelle der Länder bringen ihre Düsen und Flügelspitzen mit
      const { jets = BOMBER.jets, tips = BOMBER.tips } = hull.extras as { jets?: readonly (readonly [number, number, number])[]; tips?: readonly [number, number] };
      this.bombers.set(look + type, { batch: new InstanceBatch(this.scene, hull.geometry, surfaceMaterial(model.maps), { castShadow: true }, 6), jets, tips });
    } else if (type === 'frachter') this.freighters.set(look + type, new FreighterRenderer(this.scene, model));
    else if (isHelicopter(type as UnitType)) this.helicopters.set(look + type, new SpinningModel(this.scene, model, 'hull', 'rotor', WINGED.has(type as UnitType), HELI.disc[type] ?? 0));
    else if (type in UNITS && isShip(type as UnitType)) this.ships.set(look + type, new ShipRenderer(this.scene, model));
    else if (isJet(type as UnitType)) this.fighters.set(look + type, new JetRenderer(this.scene, model));
  }

  /** Modell einer Einheit im Aussehen ihres Landes. */
  private pick<T>(from: Map<string, T>, team: Team, type: string): T | undefined {
    const stand = STAND_INS[type];
    // Lädt das Land noch, hilft das allgemeine Modell oder das des eigenen Landes aus
    return from.get(this.looks[team] + type) ?? from.get(type) ?? from.get(this.stock + type) ?? (stand === undefined ? undefined : this.pick(from, team, stand));
  }

  private readonly added = new Set<string>();
  /** Das zuerst geladene Land. Seine Modelle springen ein, solange andere noch laden. */
  private stock: Look = '';
  setDaylight(color: THREE.Color): void {
    this.vapour.setDaylight(color);
    this.bowWaves.setLight(((color.r + color.g + color.b) / 3) * 1.1);
  }

  setStock(look: Look): void {
    this.stock = this.buildings.stock = look;
  }

  /** Modelle eines nachgeladenen Landes aufnehmen. */
  addLook(look: Look): void {
    const assets = this.assets.looks.get(look);
    if (!assets || this.added.has(look)) return;
    this.added.add(look);
    this.buildings.addLook(look, assets);
    for (const [type, model] of assets.soldiers) this.soldiers.set(look + type, { renderer: new SoldierRenderer(this.scene, model), model });
    for (const [type, model] of assets.models) this.addModel(look, type, model);
  }

  /** Schiffe und Hafen eines Landes, das schon geladen ist. */
  addFleet(look: Look, models: Map<string, Model>): void {
    const key = `${look} ${[...models.keys()][0]}`;
    if (this.added.has(key)) return;
    this.added.add(key);
    this.buildings.addLook(look, { models, soldiers: new Map() });
    for (const [type, model] of models) this.addModel(look, type, model);
  }

  private soldierOf(team: Team, type: SoldierName): { renderer: SoldierRenderer; model: SoldierModel } {
    return this.pick(this.soldiers, team, type)!;
  }

  clear(): void {
    this.wakes.clear();
    this.vehiclePoses = new WeakMap();
    this.soldierPoses = new WeakMap();
    this.wreckPoses = new WeakMap();
    this.banks = new WeakMap();
    this.signals.clear();
    this.turrets = new WeakMap();
    this.fallen = [];
    this.wallBlast.reset();
    this.ruins = [];
    this.rafts = [];
    this.marks.clear();
  }

  handle(e: GameEvent): void {
    // Fällt etwas Großes, jubeln die Soldaten in der Nähe
    if (e.type === 'killed' && this.shownWorld && e.entity.def.cost >= CHEER.from) {
      for (const u of this.shownWorld.units) {
        if (u.dead || u.def.armor !== 'infantry' || allied(this.shownWorld, u.team, e.entity.team) || Math.hypot(u.x - e.entity.x, u.z - e.entity.z) > CHEER.radius || Math.random() > CHEER.share) continue;
        const [from, to] = CHEER.seconds;
        this.reacts.set(u, { clip: 'jubeln', until: this.time + from + Math.random() * (to - from), next: this.time + to });
      }
    }
    if (e.type === 'shot' && this.inView(e.x, e.z) && this.shownWorld && isVisibleAt(this.shownWorld, e.x, e.z)) this.gunParts.shot(e);
    if (e.type === 'shot' && e.shooter.kind === 'unit') {
      const vehicle = this.vehiclePoses.get(e.shooter);
      // Das MG auf dem Turm lässt das Rohr nicht zurückspringen
      if (vehicle && e.mount === undefined) fireVehicle(vehicle, e.shooter.type === 'koloss' ? e.shooter.side : 1);
      if (e.shooter.def.armor === 'ship' && e.weapon in NAVAL_RECOIL) {
        let list = this.recoils.get(e.shooter);
        if (!list) this.recoils.set(e.shooter, (list = []));
        list[(e.mount ?? -1) + 1] = NAVAL_RECOIL[e.weapon as 'cannon'];
      }
      // Schwere Geschütze drücken das Schiff zur anderen Seite
      const hull = e.shooter.def.armor === 'ship' && (e.weapon === 'cannon' || e.weapon === 'artillery') ? this.banks.get(e.shooter) : undefined;
      if (hull) hull.roll += Math.sin(e.yaw - e.shooter.heading) * (e.weapon === 'artillery' ? 0.022 : 0.006) * (8 / e.shooter.def.body.width);
      const soldier = this.soldierPoses.get(e.shooter);
      if (soldier) {
        e.y -= SOLDIER_MOTION.muzzleDrop[soldier.clip] ?? 0;
        fireSoldier(soldier);
      }
    } else if (e.type === 'shot' && e.shooter.kind === 'building') {
      if (e.mount === undefined) this.turretOf(e.shooter).since[e.shooter.side === 1 || e.shooter.type === 'luftabwehr' ? 0 : 1] = 0;
    } else if (e.type === 'killed') this.killed(e);
    else if (e.type === 'impact') this.takeCover(e);
    else if (e.type === 'garrison' && e.inside && e.unit) this.goesIn(e.unit, e.shelter);
    else if (e.type === 'stepsOut') this.comesOut(e.unit, e.shelter);
  }

  /* ---------- Ein- und Aussteigen ---------- */

  /** Wer gerade einsteigt, ist im Spiel schon drin und wird noch bis hinter die Tür gezeichnet. */
  private boarding: { team: Team; type: SoldierName; pose: SoldierPose; shelter: Entity; side: number }[] = [];
  /** Wer aussteigt, steht im Spiel schon draußen und läuft im Bild erst dorthin. */
  private readonly leaving = new WeakMap<Unit, { shelter: Entity; start: number; from: number }>();
  /** Wann der Nächste aus dieser Tür kommt, und bis wann die Rampe offen bleibt. */
  private readonly doorway = new WeakMap<Entity, { next: number; open: number }>();
  private readonly hatches = new WeakMap<Unit, number>();

  /** Türschwelle draußen oder Platz drinnen, in Weltkoordinaten. Häuser und Bunker betritt man an der Seite, an der man steht. */
  private doorOf(h: Entity, inside: boolean, x: number, z: number, side: number): [number, number, number] {
    if (h.kind === 'building') {
      const half = (h.def.size * CELL) / 2 - (inside ? 1.6 : 0.1);
      return [clamp(x, h.x - half, h.x + half), h.y + (inside ? 0.3 : 0.1), clamp(z, h.z - half, h.z + half)];
    }
    const [across, up, ahead] = BOARDING[h.def.armor === 'air' ? 'helicopter' : 'truck'][inside ? 'in' : 'out'];
    const [sin, cos] = [Math.sin(h.heading), Math.cos(h.heading)];
    const [wx, wz] = [h.x + sin * ahead + cos * across * side, h.z + cos * ahead - sin * across * side];
    return [wx, heightAt(wx, wz) + up, wz];
  }

  private goesIn(u: Unit, h: Entity): void {
    if (!isSoldier(u.type) || (h.kind === 'unit' && h.def.armor === 'ship')) return;
    const pose = this.soldierPoses.get(u) ?? newSoldierPose(u.x, u.z, u.id, u.heading);
    const side = Math.sin(Math.atan2(u.x - h.x, u.z - h.z) - (h.kind === 'unit' ? h.heading : 0)) >= 0 ? 1 : -1;
    this.boarding.push({ team: u.team, type: u.type, pose, shelter: h, side });
  }

  private comesOut(u: Unit, h: Entity): void {
    if (!isSoldier(u.type) || (h.kind === 'unit' && h.def.armor === 'ship')) return;
    const door = this.doorway.get(h) ?? { next: 0, open: 0 };
    // Der Erste wartet, bis die Rampe unten ist
    const start = Math.max(door.next, this.time + (h.kind === 'unit' && !(this.hatches.get(h)! > 0.9) ? BOARDING.ramp : 0));
    this.doorway.set(h, { next: start + BOARDING.every, open: start + BOARDING.linger });
    this.leaving.set(u, { shelter: h, start, from: this.time });
  }

  private drawBoarding(w: World, dt: number): void {
    this.boarding = this.boarding.filter((b) => {
      const { shelter: h, pose: p } = b;
      if (h.dead) return false;
      const door = this.doorway.get(h) ?? { next: 0, open: 0 };
      this.doorway.set(h, { ...door, open: this.time + BOARDING.linger });
      const [ox, , oz] = this.doorOf(h, false, p.x, p.z, b.side);
      const [ix, iy, iz] = this.doorOf(h, true, p.x, p.z, b.side);
      const whole = Math.hypot(ox - ix, oz - iz);
      const left = Math.hypot(ix - p.x, iz - p.z);
      // Erst vor die Tür, dann geradeaus hinein
      const beside = left > whole + 0.2 && Math.hypot(ox - p.x, oz - p.z) > 0.35;
      const [tx, tz] = beside ? [ox, oz] : [ix, iz];
      const far = Math.hypot(tx - p.x, tz - p.z);
      const way = BOARDING.pace * dt;
      if (!beside && far <= way) return false;
      const heading = Math.atan2(tx - p.x, tz - p.z);
      const [x, z] = [p.x + Math.sin(heading) * Math.min(way, far), p.z + Math.cos(heading) * Math.min(way, far)];
      const { model, renderer } = this.soldierOf(b.team, b.type);
      moveSoldier(model, p, { x, z, heading, turret: heading, speed: BOARDING.pace, engaged: false }, dt);
      const ground = heightAt(x, z);
      if (this.inView(x, z) && isVisibleAt(w, x, z)) renderer.draw(b.team, p, beside ? ground : lerp(iy, ground, clamp(left / whole, 0, 1)), p.heading);
      return true;
    });
  }

  /** Lage eines Aussteigenden. `null`: noch drin. */
  private stepOut(u: Unit, x: number, z: number): { x: number; y: number; z: number; heading: number } | null | undefined {
    const l = this.leaving.get(u);
    if (!l) return undefined;
    if (l.shelter.dead) return void this.leaving.delete(u);
    const t = this.time - l.start;
    if (t < 0) return null;
    const side = u.id % 2 ? 1 : -1;
    const [ix, iy, iz] = this.doorOf(l.shelter, true, x, z, side);
    const [ox, oy, oz] = this.doorOf(l.shelter, false, x, z, side);
    const k = t / BOARDING.step;
    if (k < 1) return { x: lerp(ix, ox, k), y: lerp(iy, oy, k), z: lerp(iz, oz, k), heading: Math.atan2(ox - ix, oz - iz) };
    let way = (t - BOARDING.step) * BOARDING.pace;
    // Wer nach vorn will, läuft außen am Fahrzeug vorbei
    let [fx, fz] = [ox, oz];
    for (const [tx, tz] of [...this.around(l.shelter, x, z), [x, z] as const]) {
      const far = Math.hypot(tx - fx, tz - fz);
      if (way < far) {
        const [px, pz] = [lerp(fx, tx, way / far), lerp(fz, tz, way / far)];
        return { x: px, y: heightAt(px, pz), z: pz, heading: Math.atan2(tx - fx, tz - fz) };
      }
      way -= far;
      [fx, fz] = [tx, tz];
    }
    return void this.leaving.delete(u);
  }

  /** Ecken um das Fahrzeug herum, wenn der Weg sonst durch die Wanne ginge. */
  private around(h: Entity, x: number, z: number): [number, number][] {
    if (h.kind === 'building') return [];
    const [sin, cos] = [Math.sin(h.heading), Math.cos(h.heading)];
    const [across, ahead] = [(x - h.x) * cos - (z - h.z) * sin, (x - h.x) * sin + (z - h.z) * cos];
    const [wide, long] = [h.def.body.width / 2 + 0.7, h.def.body.length / 2 + 0.4];
    if (ahead < -long) return [];
    const side = across < 0 ? -1 : 1;
    const corner = (forward: number): [number, number] => [h.x + sin * forward + cos * wide * side, h.z + cos * forward - sin * wide * side];
    return Math.abs(across) < wide && ahead > 0 ? [corner(-long), corner(Math.min(ahead, long))] : [corner(-long)];
  }

  /** Läuft er im Bild noch vom Fahrzeug zu seinem Platz? Dann hat er dort noch keinen Schatten. */
  readonly stillLeaving = (u: Unit): boolean => this.leaving.has(u);

  /** Ein fertiges Fahrzeug rollt von dem Platz los, an dem es montiert wurde, nicht aus der Tiefe der Halle. */
  private fromStation(w: World, u: Unit, x: number, z: number): [number, number] {
    if (!u.exit || u.exit.angle !== undefined || u.exit.into) return [x, z];
    const b = w.buildings.find((o) => o.id === u.exit!.building);
    if (b?.type !== 'fabrik') return [x, z];
    const turn = facingAngle(b.facing);
    return (x - b.x) * Math.sin(turn) + (z - b.z) * Math.cos(turn) < ASSEMBLY.ahead ? this.stationOf(b) : [x, z];
  }

  /** Heckrampe: offen, solange jemand ein- oder aussteigt oder gleich da ist. */
  private hatchOf(u: Unit, dt: number): number {
    const waits = this.shownWorld?.units.some((o) => o.order === 'enter' && o.houseId === u.id && !o.dead && Math.hypot(o.x - u.x, o.z - u.z) < BOARDING.near);
    const wanted = waits || this.time < (this.doorway.get(u)?.open ?? 0);
    const now = clamp((this.hatches.get(u) ?? 0) + ((wanted ? 1 : -1) * dt) / BOARDING.ramp, 0, 1);
    this.hatches.set(u, now);
    return now * now * (3 - 2 * now);
  }

  /** Reaktion eines Soldaten auf Einschläge und Treffer: welche Bewegung und bis wann. Nur Darstellung. */
  private readonly reacts = new WeakMap<Unit, { clip: ClipName; until: number; next: number }>();
  private readonly health = new WeakMap<Unit, number>();

  /** Granate, Rakete oder Bombe schlägt ein: Wer in der Nähe steht, wirft sich hin. */
  private takeCover(e: { damage: number; x: number; y: number; z: number }): void {
    const D = SOLDIER_MOTION.dive;
    if (e.damage < D.from || !this.shownWorld || e.y > heightAt(e.x, e.z) + 4) return;
    const reach = Math.min(D.most, Math.sqrt(e.damage) * D.perDamage);
    for (const u of this.shownWorld.units) {
      if (u.def.armor !== 'infantry' || Math.abs(u.x - e.x) > reach || Math.abs(u.z - e.z) > reach || u.dead || u.fall > 0 || u.speed > 0.5 || u.houseId) continue;
      const old = this.reacts.get(u);
      if ((old && this.time < old.next) || Math.random() > D.share) continue;
      const wait = Math.random() * 0.15;
      this.reacts.set(u, { clip: 'hinwerfen', until: this.time + wait + D.seconds + Math.random() * 0.8, next: this.time + D.again });
    }
  }

  /** Streifschuss: Wer auf einmal viel Leben verliert und steht, taumelt. */
  /** Druckwelle: wirft nahe Soldaten um, weiter weg taumeln sie, an Häusern bersten die Scheiben. Nur Darstellung. */
  shock(x: number, z: number, size: number): void {
    const w = this.shownWorld;
    if (!w || size < SHOCK.from) return;
    for (const u of w.units) {
      if (u.dead || u.def.armor !== 'infantry' || u.fall > 0 || u.dug || u.speed > 3) continue;
      const d = Math.hypot(u.x - x, u.z - z);
      if (d > SHOCK.reels * size || this.time < (this.reacts.get(u)?.next ?? 0)) continue;
      const near = d < SHOCK.throws * size;
      const until = this.time + (near ? SHOCK.down : SOLDIER_MOTION.stagger.seconds);
      this.reacts.set(u, { clip: near ? 'hinwerfen' : 'taumeln', until, next: until + SHOCK.again });
      if (near) this.hops.set(u, this.time);
    }
    for (const b of [...w.buildings, ...w.houses]) {
      if (b.dead || !b.done || b.type === 'mauer') continue;
      const [dx, dz] = [x - b.x, z - b.z];
      const d = Math.hypot(dx, dz);
      if (d > SHOCK.glass * size + b.radius || d < 0.5 || this.time < (this.shattered.get(b) ?? 0) || !this.inView(b.x, b.z)) continue;
      this.shattered.set(b, this.time + SHOCK.again);
      const [nx, nz] = [dx / d, dz / d];
      for (let i = 0; i < 4; i++) {
        const along = (Math.random() - 0.5) * b.radius * 1.3;
        this.effects.glass(b.x + nx * b.radius * 0.95 - nz * along, b.y + b.def.height * (0.25 + Math.random() * 0.5), b.z + nz * b.radius * 0.95 + nx * along, nx, nz, 4);
      }
    }
  }
  private readonly hops = new WeakMap<Unit, number>();
  private readonly shattered = new WeakMap<Building, number>();
  /** Höhe, in die es ihn gerade hebt. */
  private hop(u: Unit): number {
    const t = this.time - (this.hops.get(u) ?? -9);
    return t > 0.6 ? 0 : Math.max(0, SHOCK.hop * t * (1 - t / 0.6) * 1.6);
  }

  private staggers(u: Unit): void {
    const S = SOLDIER_MOTION.stagger;
    const lost = ((this.health.get(u) ?? u.hp) - u.hp) / u.maxHp;
    this.health.set(u, u.hp);
    if (lost < S.from || u.speed > 0.5 || this.time < (this.reacts.get(u)?.until ?? 0)) return;
    this.reacts.set(u, { clip: 'taumeln', until: this.time + S.seconds, next: this.time + S.seconds });
  }

  private parade: Parade | null = null;
  /** Stellt die Siegesparade auf. Ab dann wird ihre Welt gezeichnet. */
  startParade(scene: THREE.Scene, w: World, route: Route, country: CountryType): Parade {
    this.endParade();
    return (this.parade = new Parade(scene, w, route, country, this.assets.townsfolk ?? [], {
      people: (team, type) => this.soldierOf(team, type),
      cloth: (c, x, y, z, scale, wind) => this.flags.cloth(c, x, y, z, scale, wind),
      smoke: (x, y, z, color) => this.effects.paradeSmoke(x, y, z, color),
    }));
  }
  endParade(): void {
    this.parade?.dispose();
    this.parade = null;
  }

  update(w: World, dt: number, alpha: number): void {
    this.time += dt;
    for (const s of [this.burners, this.bowWaves, this.signals]) s.tick(this.time);
    this.countries = w.countries;
    this.climbers = w.units.filter((u) => u.onRope && u.fall > 0 && !u.dead);
    this.looks = perTeam(w.teams.length, (t) => COUNTRIES[w.countries[t]].look);
    const all = [
      ...this.vehicles.values(), ...[...this.soldiers.values()].map((s) => s.renderer), ...this.helicopters.values(), this.buildings, this.life, ...this.fighters.values(), ...this.ships.values(), ...[...this.bombers.values()].map((b) => b.batch), this.vapour.batch, ...this.freighters.values(), ...this.chutes, this.canopies, this.rope, this.crate, this.raftBatch, this.stretchers, this.workshop, this.groundCrew, this.burners, this.rails, this.bowWaves, this.signals, this.gunParts,
    ];
    for (const r of all) r.begin();
    for (const s of this.ships.values()) s.time = this.time;
    this.shownWorld = w;
    this.wakes.begin(dt);
    this.flags.begin(dt);
    for (const h of w.houses) if (this.inView(h.x, h.z)) this.drawHouse(h);
    if (this.parade) this.parade.draw(dt, this.inView);
    else this.baseLife.draw(w, this.inView, this.distance, dt);
    for (const c of w.variety?.crates ?? []) {
      const high = (c.lands - w.time) * PARACHUTE.crateFall;
      if (high > 0) this.openChute(0, pose(c.x, heightAt(c.x, c.z) + high + PARACHUTE.above + 1.2, c.z, PARACHUTE.size * 1.1, PARACHUTE.size * 1.1, PARACHUTE.size * 1.1, 0, c.id, Math.sin(this.time * 2) * PARACHUTE.swing));
    }
    for (const u of w.units) if (this.inView(u.x, u.z) && isSeen(w, u)) this.drawUnit(w, u, dt, alpha);
    for (const b of w.buildings) if (this.inView(b.x, b.z) && isSeen(w, b)) {
      if (isWall(b)) this.drawWall(w, b, dt);
      else this.drawBuilding(w, b, dt, alpha);
    }
    for (const r of w.wrecks) {
      // Wer noch fällt, ist dort zu sehen, wo er gerade ist
      const k = r.crash ? Math.min(1, r.age / (r.big ? CRASH.giant : CRASH.jet)) : 1;
      const [x, z] = k < 1 ? [lerp(r.crash!.x, r.x, k), lerp(r.crash!.z, r.z, k)] : [r.x, r.z];
      if ((this.inView(x, z) || (k < 1 && this.inView(x, z - 12)) || (r.big && this.inView(x, z - 8))) && isVisibleAt(w, x, z)) this.drawWreck(r, dt);
    }
    this.drawFallen(w, dt);
    this.wallBlast.draw(w, dt, this.inView);
    this.drawRuins(w, dt);
    this.drawRafts(dt);
    this.drawCaptives(w, dt, alpha);
    this.drawBoarding(w, dt);
    this.gunParts.draw(dt, this.inView);
    for (const r of all) r.end();
    this.flags.end();
    this.marks.update(dt);
    this.wakes.end(dt);
  }

  /* ---------- Einheiten ---------- */

  private drawUnit(w: World, u: Unit, dt: number, alpha: number): void {
    const x = lerp(u.prevX, u.x, alpha);
    const z = lerp(u.prevZ, u.z, alpha);
    const heading = lerpAngle(u.prevHeading, u.heading, alpha);
    const turret = lerpAngle(u.prevTurret, u.turret, alpha);
    if (isShip(u.type)) this.drawShip(w, u, x, z, heading, turret, dt, alpha);
    else if (isVehicle(u.type)) this.drawVehicle(u, u.type, ...this.fromStation(w, u, x, z), heading, turret, dt);
    else if (isSoldier(u.type)) {
      const out = this.stepOut(u, x, z);
      if (out === null) return;
      let p = this.soldierPoses.get(u);
      if (out) {
        if (!p) this.soldierPoses.set(u, (p = newSoldierPose(out.x, out.z, u.id, out.heading)));
        const { model, renderer } = this.soldierOf(u.team, u.type);
        moveSoldier(model, p, { x: out.x, z: out.z, heading: out.heading, turret: out.heading, speed: BOARDING.pace, engaged: false }, dt);
        renderer.draw(u.team, p, out.y, p.heading);
        return;
      }
      if (!p || Math.hypot(x - p.x, z - p.z) > MAX_JUMP) this.soldierPoses.set(u, (p = newSoldierPose(x, z, u.id, heading)));
      const { model, renderer } = this.soldierOf(u.team, u.type);
      const wall = u.speed > 0.5 || u.fall > 0 ? null : this.wallBeside(w, x, z);
      const waits = wall && u.order === 'idle' && !u.target && p.sinceShot > SOLDIER_MOTION.aimHold && !p.reloading;
      if (w.time - u.lastHit < 0.05 && p.lean > -0.05) jerkSoldier(p);
      this.staggers(u);
      moveSoldier(model, p, {
        x, z, heading: waits ? Math.atan2(wall.x - x, wall.z - z) : heading, turret, speed: u.speed, engaged: u.target !== null,
        // Über die Mauer schießt er im Stehen, dahinter wartet er geduckt
        doing: this.activityOf(w, u, p) ?? (waits ? 'deckung' : undefined), shooting: wall ? undefined : stanceOf(u), reloads: MAGAZINES.has(u.def.weapon?.kind),
      }, dt);
      // Fällt gleichmäßig zwischen zwei Schritten der Simulation
      const y = Math.max(heightAt(x, z), onRamp(u), footing(w, u)?.y ?? -99) + Math.max(0, u.fall + (u.fall > 0 ? (1 - alpha) * TICK * fallRate(u) : 0));
      if (u.fall > 0) this.drawDescent(u, x, y, z);
      renderer.draw(u.team, p, y + this.hop(u) - (u.dug ? TRENCH.deep * Math.min(1, (w.time - u.dug.since) / TRENCH.seconds) : 0), p.heading);
    } else if (u.sortie && u.sortie.type !== 'jet') this.drawBigPlane(u, x, z, heading, dt);
    else if (u.def.hauler) this.drawFreighter(u, x, z, heading, dt, alpha);
    else if (isJet(u.type)) this.drawJet(u, u.type, x, z, heading, dt, alpha);
    else if (isHelicopter(u.type)) this.drawHelicopter(u, u.type, x, z, heading, dt);
  }

  /** Was macht der Soldat gerade außer Laufen und Schießen? */
  private activityOf(w: World, u: Unit, p: SoldierPose): ClipName | undefined {
    if (u.fall > 0) return u.onRope ? 'seil' : 'schirm';
    if (u.speed > 0.5) return undefined;
    if (u.dug) return dugIn(w, u) ? (u.target ? undefined : 'deckung') : 'arbeiten';
    if ((u.prone ?? 0) > w.time) return 'hinwerfen';
    const react = this.reacts.get(u);
    if (react && this.time < react.until) return react.clip;
    if (u.stormAt !== undefined) return u.stormAt - w.time < 0.5 ? 'arbeiten' : 'sichern';
    if (u.aid !== undefined) return 'heilen';
    if (u.order === 'idle' && w.captives.some((c) => c.puller === u.id)) return 'ziehen';
    if (u.order === 'capture' && u.workLeft > 0) return 'arbeiten';
    if (u.def.heals && w.units.some((o) => o !== u && o.team === u.team && w.time - o.healedAt < 0.2 && Math.hypot(o.x - u.x, o.z - u.z) < u.def.heals!.radius)) return 'heilen';
    if (w.result && !u.target && allied(w, u.team, 0) === (w.result === 1)) return 'jubeln';
    if (u.order !== 'idle' || u.target || p.still < SOLDIER_MOTION.guardAfter || p.reloading || (p.clip === 'deckung' && p.still > 0)) return undefined;
    if (u.def.leads) return (this.time + u.id * 1.7) % SOLDIER_MOTION.signalEvery < SOLDIER_MOTION.signalSeconds ? 'zeichen' : undefined;
    if (!u.def.weapon || u.type === 'moerser') return undefined;
    if (u.id % 3 === 1) return 'sichern';
    return (this.time + u.id * 3.1) % SOLDIER_MOTION.relaxEvery < SOLDIER_MOTION.relaxSeconds ? 'ruhen' : undefined;
  }

  /** Fallschirm mit Leinen oder Seil bis hinauf zum Hubschrauber. */
  private drawDescent(u: Unit, x: number, y: number, z: number): void {
    // Das Seil zeichnet der Hubschrauber, so hängt es auch noch, wenn gerade niemand daran ist
    if (u.onRope) return;
    const swing = Math.sin(this.time * 2.1 + u.id) * PARACHUTE.swing;
    this.openChute(u.team, pose(x + swing * 3, y + PARACHUTE.above, z, PARACHUTE.size, PARACHUTE.size, PARACHUTE.size, 0, u.id, swing));
  }

  private shownWorld: World | null = null;
  /** Fahrzeuge, die gerade am Schirm hängen. */
  private readonly falling = new Set<Unit>();

  private drawHeavyChutes(u: Unit, x: number, y: number, z: number): void {
    const { size, above, apart } = PARACHUTE.heavy;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + u.id;
      const breath = Math.sin(this.time * 1.9 + i * 2 + u.id) * 0.06;
      const tilt = 0.2 + breath;
      this.openChute(u.team, pose(x + Math.sin(a) * apart, y + above + (i - 1) * 0.35, z + Math.cos(a) * apart, size, size, size, Math.cos(a) * tilt, 0, -Math.sin(a) * tilt));
    }
  }

  private drawVehicle(u: Unit, type: VehicleType, x: number, z: number, heading: number, turret: number, dt: number): void {
    let p = this.vehiclePoses.get(u);
    if (!p || Math.hypot(x - p.x, z - p.z) > MAX_JUMP) this.vehiclePoses.set(u, (p = newVehiclePose(type, x, z, heading, turret)));
    const before = p.velocity;
    // Kräftiger Treffer seit dem letzten Bild: Der Panzer schaukelt
    const lost = ((p.hp ?? u.hp) - u.hp) / u.maxHp;
    p.hp = u.hp;
    if (lost > TANK_HIT.from) shakeVehicle(p, clamp(lost / TANK_HIT.full, 0.25, 1));
    moveVehicle(p, x, z, heading, turret, dt);
    p.ground = Math.max(p.ground, onRamp(u));
    const step = this.shownWorld && u.exit?.into ? footing(this.shownWorld, u) : null;
    if (step) {
      p.ground = step.y;
      p.groundPitch = lerp(p.groundPitch, step.pitch, 1 - Math.exp(-dt * 9));
      p.groundRoll = 0;
      p.sinceMark = 0;
    }
    if (u.fall > 0) {
      p.ground = heightAt(x, z) + u.fall;
      p.groundPitch = Math.sin(this.time * 1.7 + u.id) * 0.05;
      p.groundRoll = Math.cos(this.time * 1.3 + u.id) * 0.06;
      p.sinceMark = 0;
      this.drawHeavyChutes(u, x, p.ground, z);
      this.falling.add(u);
    } else if (this.falling.delete(u)) {
      // Aufprall: Federn tief eintauchen, Staub ringsum
      p.pitchSpeed += 1.4;
      this.effects.touchdown(x, heightAt(x, z), z);
    }
    if (p.sinceMark > p.motion.markSpacing) {
      p.sinceMark = 0;
      if (TRACKED.has(type)) this.marks.add(p);
    }
    if (u.fall <= 0) this.effects.vehicleDust(p, dt, p.velocity - before);
    // Der Bulldozer senkt sein Schild nur an der Baustelle.
    const load = type === 'bulldozer' ? this.bladeOf(u, dt) : type === 'transporter' ? this.hatchOf(u, dt) : u.cargo / HARVEST.capacity;
    const model = this.pick(this.vehicles, u.team, type);
    model?.draw(u.team, p, load);
    if (model && lost > 0) this.ducks.set(u, this.time + COMMANDER.down);
    if (model) this.commander(u, model, turret, dt);
    const mount = FLAG_MOUNTS[type];
    if (mount) {
      // Kleine Landesflagge an der Antenne, sie weht nach hinten und dreht mit dem Turm.
      const [sin, cos] = [Math.sin(turret), Math.cos(turret)];
      const [side, height, forward] = mount;
      this.flags.draw(this.countries[u.team], u.team, x + sin * forward + cos * side, p.ground + height, z + cos * forward - sin * side, 0.52, heading + Math.PI / 2 + 0.25);
    }
  }

  /** Bis wann der Kommandant wegen eines Treffers unten bleibt, und wie weit er gerade draußen ist. */
  private readonly ducks = new WeakMap<Unit, number>();
  private readonly commanders = new WeakMap<Unit, { up: number; pose: SoldierPose }>();
  private readonly hatchSpot = new THREE.Vector3();

  /** Kommandant schaut aus der Luke, solange kein Gegner in der Nähe ist, und taucht bei Gefahr ab. */
  private commander(u: Unit, model: VehicleRenderer, turret: number, dt: number): void {
    if (this.distance > COMMANDER.closer || !(COMMANDER.types as readonly string[]).includes(u.type) || u.fall > 0 || !model.hatchAt(this.hatchSpot)) return;
    const { x, y, z } = this.hatchSpot;
    let c = this.commanders.get(u);
    if (!c) this.commanders.set(u, (c = { up: 1, pose: newSoldierPose(x, z, u.id, turret) }));
    if (u.target || u.stun > 0) this.ducks.set(u, this.time + COMMANDER.down * 0.6);
    const down = (this.ducks.get(u) ?? 0) > this.time;
    c.up = clamp(c.up + (down ? -dt * 2.5 : dt / COMMANDER.pace), 0, 1);
    if (c.up < 0.05) return;
    const { renderer, model: man } = this.soldiers.get('fahrer')!;
    // Er sieht sich langsam um
    const look = turret + Math.sin(this.time * 0.35 + u.id) * 0.9;
    moveSoldier(man, c.pose, { x, z, heading: look, turret: look, speed: 0, engaged: false, doing: 'frei_stehen' }, dt);
    const ease = c.up * c.up * (3 - 2 * c.up);
    renderer.draw(u.team, { ...c.pose, x, z }, y - COMMANDER.sunk - (1 - ease) * 0.75, look);
  }

  /** Rücklauf je Geschütz, an Stelle 0 der Hauptturm. */
  private readonly recoils = new WeakMap<Unit, number[]>();

  /** Schiff im Seegang, mit Bugwelle und Kielwasser. */
  private readonly ramps = new WeakMap<Unit, number>();
  private readonly passengers = new WeakMap<Unit, SoldierPose[]>();

  /** Bugklappe: öffnet sich, sobald jemand hinüber will. */
  private rampOf(w: World, u: Unit, dt: number): number {
    const wanted = u.dropping || (u.order === 'idle' && rampInUse(w, u)) ? 1 : 0;
    const now = this.ramps.get(u) ?? 0;
    const next = clamp(now + (wanted ? dt : -dt) / LANDING.ramp.seconds, 0, 1);
    this.ramps.set(u, next);
    return next * next * (3 - 2 * next);
  }

  /** Wer an Bord ist, steht auch sichtbar im Laderaum. */
  private drawPassengers(u: Unit, x: number, y: number, z: number, heading: number): void {
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const poses = this.passengers.get(u) ?? [];
    this.passengers.set(u, poses);
    const { side, first, gap } = LANDING.rows;
    let [men, tanks] = [0, 0];
    for (const o of u.occupants) {
      const foot = isSoldier(o.type);
      const across = foot ? (men % 2 ? -side : side) : 0;
      const ahead = foot ? first - Math.floor(men / 2) * gap : (LANDING.vehicles[tanks] ?? 0);
      const [px, pz] = [x + sin * ahead + cos * across, z + cos * ahead - sin * across];
      if (isSoldier(o.type)) {
        const { renderer } = this.soldierOf(u.team, o.type);
        const pose = (poses[men] ??= newSoldierPose(px, pz, u.id * 3 + men, heading));
        Object.assign(pose, { x: px, z: pz, clip: 'stehen', time: this.time + men * 1.7, blend: 1 });
        renderer.draw(u.team, pose, y + LANDING.deck, heading);
        men++;
      } else if (isVehicle(o.type)) {
        this.pick(this.vehicles, u.team, o.type)?.draw(u.team, { ...newVehiclePose(o.type, px, pz, heading, heading), ground: y + LANDING.deck, groundPitch: 0, groundRoll: 0 }, 0);
        tanks++;
      }
    }
  }

  private readonly lifts = new WeakMap<Unit, number[]>();

  /** Rohrerhöhung je Turm, an Stelle 0 der Hauptturm: je weiter das Ziel, desto steiler. */
  private elevate(u: Unit, dt: number): number[] {
    let list = this.lifts.get(u);
    if (!list) this.lifts.set(u, (list = []));
    const toward = (t: Entity | null, range: number): number => (t && !t.dead ? ELEVATION.near + (ELEVATION.far - ELEVATION.near) * Math.min(1, Math.hypot(t.x - u.x, t.z - u.z) / range) : ELEVATION.rest);
    const share = 1 - Math.exp(-dt * ELEVATION.rate);
    [toward(u.target, u.def.weapon?.range ?? 30), ...(u.def.mounts ?? []).map((d, i) => toward(u.mounts[i]!.target, d.weapon.range))].forEach((want, i) => (list[i] = (list[i] ?? ELEVATION.rest) + (want - (list[i] ?? ELEVATION.rest)) * share));
    return list;
  }

  private drawShip(w: World, u: Unit, x: number, z: number, heading: number, turret: number, dt: number, alpha: number): void {
    let b = this.banks.get(u);
    if (!b) this.banks.set(u, (b = { roll: 0, pitch: 0, heading }));
    const turn = dt > 0 ? clamp(Math.atan2(Math.sin(heading - b.heading), Math.cos(heading - b.heading)) / dt, -1.5, 1.5) : 0;
    // Mit Wasser im Rumpf liegt es schief, schwarzer Qualm zieht heraus
    const heel = u.leaks ? (u.id % 2 ? 1 : -1) * 0.075 * u.leaks : 0;
    if (heel) this.effects.leaking(x, z, heading, u.def.body.width, u.def.body.length, Math.sign(heel), dt);
    // In der Kurve legt sich das Schiff nach außen, kleine Boote stark, große kaum. Schnelle Boote heben den Bug
    const { length } = u.def.body;
    const way = u.speed / u.def.speed;
    b.roll += (clamp(turn / u.def.turnRate!, -1, 1) * way * Math.min(HULL.lean.most, HULL.lean.small / length) + heel - b.roll) * (1 - Math.exp(-dt * (heel ? 0.5 : 1.3)));
    b.pitch += (Math.min(HULL.lift.most, HULL.lift.small / length) * way * way - b.pitch) * (1 - Math.exp(-dt * 1.2));
    b.heading = heading;
    const list = this.recoils.get(u);
    list?.forEach((v, i) => (list[i] = v * Math.exp(-dt * NAVAL_RECOIL.back)));
    const lifts = this.elevate(u, dt);
    const wave = rideWaves(x, z, heading, u.def.body.length, u.def.body.width);
    const y = SEA_LEVEL + wave.y;
    this.pick(this.ships, u.team, u.type)?.draw(
      u.team, x, y, z, wave.pitch - b.pitch, heading, wave.roll + b.roll, wrapAngle(turret - heading),
      u.def.mounts, (i) => lerpAngle(u.mounts[i]!.prev, u.mounts[i]!.angle, alpha), false, (i) => list?.[i + 1] ?? 0, u.type === 'landungsboot' ? this.rampOf(w, u, dt) : 0, u.id, shipScale(u.type), (i) => lifts[i + 1] ?? 0, u.def.squadron ? liftDepth(w.units.find((j) => j.flight?.base === u.id && j.flight.phase === 'hoist')?.flight?.hoist ?? 0) : 0,
    );
    if (u.type === 'landungsboot') this.drawPassengers(u, x, y, z, heading);
    this.shipLife(u, x, y, z, heading, wave.pitch - b.pitch, wave.roll + b.roll, b, dt);
    if (u.def.squadron) this.groundCrew.deck(u, w.units.filter((j) => j.flight?.base === u.id && !j.dead), x, z, heading, dt);
    this.effects.wake(x, z, heading, u.speed, u.def.body.width, u.def.body.length, dt);
    this.wakes.ship(u, x, z, heading, u.speed, u.def.body.width * (u.def.squadron ? 0.72 : 1), u.def.body.length);
  }

  /** Kamera-Abstand, wird vor dem Zeichnen gesetzt. Matrosen gibt es nur aus der Nähe. */
  distance = 60;

  /** Bugwelle, Gischt über Deck, Signale im Verband und die Mannschaft. */
  private shipLife(u: Unit, x: number, y: number, z: number, heading: number, pitch: number, roll: number, b: JetPose, dt: number): void {
    const { width, length } = u.def.body;
    this.bowWaves.add(x, z, heading, u.speed, width, length, u.id);
    const { spray } = BOW;
    if (dt > 0 && u.speed > spray.speed && length > 9 && pitch > spray.dip && (b.dipped ?? 0) < this.time) {
      b.dipped = this.time + spray.every * (0.8 + Math.random() * 0.5);
      this.effects.overBow(x, z, heading, u.speed, width, length);
    }
    const ship = this.pick(this.ships, u.team, u.type);
    if (!ship) return;
    const scale = shipScale(u.type);
    const mast = ship.mast.y * scale;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    if (u.formation && (u.leads || u.escort)) {
      const [mx, mz] = [x + sin * ship.mast.z * scale, z + cos * ship.mast.z * scale];
      this.signals.ship(u.id, `${u.formation}${u.order === 'idle' ? '' : `${Math.round(u.goalX)}/${Math.round(u.goalZ)}`}`, u.leads !== undefined, mx, y, mz, mast, heading, this.time, () => dt > 0 && this.effects.signalLamp(mx, y + mast * 0.8, mz));
    }
    if (this.distance > SAILORS.closer || u.def.squadron || length < 14) return;
    const struck = u.hp < (b.health ?? u.hp);
    b.health = u.hp;
    if (struck || (u.target && !u.target.dead) || u.mounts.some((m) => m.target)) b.alarm = this.time + SAILORS.alarmFor;
    this.groundCrew.warship(u, ship.walks(scale), scale, x, z, heading, (b.alarm ?? 0) > this.time, (ax, az, dy) => y + dy - Math.sin(pitch) * az + Math.sin(roll) * ax, (...way) => this.effects.hose(...way, dt), dt);
  }

  private readonly hulls = { stern: new THREE.Matrix4(), bow: new THREE.Matrix4(), fold: new THREE.Matrix4(), shift: new THREE.Matrix4() };

  /** Großes Schiff: Der Rumpf reißt mittschiffs, Bug und Heck richten sich auf und gehen nacheinander unter. */
  private drawBreaking(r: Wreck, dt: number): void {
    const S = SHIPBREAK;
    if (r.age >= S.until) return;
    const { length } = UNITS[r.type].body;
    const scale = shipScale(r.type);
    const side = r.id % 2 ? 1 : -1;
    // Nicht jedes bricht an derselben Stelle
    const at = (((r.id * 7) % 5) / 4 - 0.5) * 0.18 * (length / scale);
    const fold = smoothstep(S.breaks, S.breaks + S.folds, r.age);
    const down = clamp((r.age - S.breaks) / (S.until - S.breaks), 0, 1);
    const roll = side * Math.min(1, r.age / 5) * 0.2;
    const half = (out: THREE.Matrix4, way: 1 | -1, most: number, late: number): void => {
      // Die Bruchstelle sackt ab, das freie Ende steigt aus dem Wasser und folgt erst danach
      const sink = down * down * (length * 0.75 + 4) * late + fold * length * 0.05;
      pose(r.x, SEA_LEVEL - sink, r.z, 1, 1, 1, 0, r.heading, roll * (1 - fold * 0.5), out);
      out.multiply(this.hulls.shift.makeTranslation(0, 0, at * scale + way * fold * S.apart));
      out.multiply(this.hulls.fold.makeRotationX(-way * most * fold));
      out.multiply(this.hulls.shift.makeScale(scale, scale, scale)).multiply(this.hulls.shift.makeTranslation(0, 0, -at));
    };
    half(this.hulls.stern, -1, S.stern, side > 0 ? 0.85 : 1.1);
    half(this.hulls.bow, 1, S.bow, side > 0 ? 1.1 : 0.85);
    this.pick(this.ships, r.team, r.type)?.drawBroken(r.team, this.hulls.stern, this.hulls.bow, at, r.turretAngle, UNITS[r.type].mounts ?? [], scale);
    if (dt <= 0) return;
    this.effects.sinking(r.x, r.z, r.heading, length, Math.min(0.95, down * 0.95), dt);
    if (r.age >= S.breaks && r.age - dt < S.breaks) {
      this.effects.hullBreak(r.x + Math.sin(r.heading) * at * scale, r.z + Math.cos(r.heading) * at * scale, length);
      for (let i = 0; i < S.rafts; i++) {
        const a = r.heading + (i % 2 ? 1 : -1) * (Math.PI / 2 + (Math.random() - 0.5) * 0.8);
        const along = (Math.random() - 0.5) * length * 0.7;
        const out = UNITS[r.type].body.width * 0.6 + 2;
        this.rafts.push({ x: r.x + Math.sin(r.heading) * along + Math.sin(a) * out, z: r.z + Math.cos(r.heading) * along + Math.cos(a) * out, a, turn: Math.random() * 6, age: -i * 0.7 });
      }
    }
  }

  private rafts: { x: number; z: number; a: number; turn: number; age: number }[] = [];

  /** Rettungsinseln treiben vom Wrack weg und schaukeln in den Wellen. */
  private drawRafts(dt: number): void {
    const S = SHIPBREAK;
    for (const r of this.rafts) {
      r.age += dt;
      if (r.age < 0) continue;
      const speed = S.raftDrift + 2.4 * Math.exp(-r.age * 0.5);
      r.x += Math.sin(r.a) * speed * dt;
      r.z += Math.cos(r.a) * speed * dt;
      if (!this.inView(r.x, r.z)) continue;
      const wave = rideWaves(r.x, r.z, r.turn, 2, 2);
      // Sie bläst sich auf und wird am Ende von der See verschluckt
      const size = Math.min(1, r.age * 2.2) * Math.min(1, (S.raftsFor - r.age) / 2);
      this.raftBatch.push(pose(r.x, SEA_LEVEL + wave.y + 0.12, r.z, size, size, size, wave.pitch, r.turn + r.age * 0.12, wave.roll));
    }
    this.rafts = this.rafts.filter((r) => r.age < S.raftsFor);
  }

  /** Getroffenes Schiff: kippt zur Seite, bricht über den Bug weg und verschwindet mit Rauch und Gischt. */
  private drawSinking(r: Wreck, dt: number): void {
    if (UNITS[r.type].body.length >= SHIPBREAK.from) return this.drawBreaking(r, dt);
    const t = r.age / SINK_SECONDS;
    if (t >= 1) return;
    const side = r.id % 2 ? 1 : -1;
    const { length } = UNITS[r.type].body;
    this.pick(this.ships, r.team, r.type)?.draw(r.team, r.x, SEA_LEVEL - t * t * (3 + length * 0.42), r.z, t * t * 0.55, r.heading, side * Math.min(1, t * 1.6) * 0.42, r.turretAngle, UNITS[r.type].mounts, (i) => UNITS[r.type].mounts![i]!.rest, true, () => 0, 0, 0, shipScale(r.type));
    if (dt > 0) this.effects.sinking(r.x, r.z, r.heading, length, t, dt);
  }

  /** Boden unter einem Flugzeug: das Gelände oder die Platte eines Flughafens. */
  private floor(x: number, z: number): number {
    for (const b of this.shownWorld?.buildings ?? []) {
      const reach = b.def.flat && !b.dead ? b.def.size * CELL * 0.5 + 6 : 0;
      if (Math.abs(x - b.x) < reach && Math.abs(z - b.z) < reach) return floorAt(b, x, z);
    }
    return heightAt(x, z);
  }

  private bladeOf(u: Unit, dt: number): number {
    const working = u.order === 'build' && u.workSpot !== null && Math.hypot(u.x - u.workSpot[0], u.z - u.workSpot[1]) < 9;
    const now = this.blades.get(u) ?? 1;
    const next = now + clamp((working ? 0 : 1) - now, -dt * 1.5, dt * 1.5);
    this.blades.set(u, next);
    return next;
  }

  private drawHelicopter(u: Unit, type: HelicopterType, x: number, z: number, heading: number, dt: number): void {
    let b = this.banks.get(u);
    if (!b) this.banks.set(u, (b = { roll: 0, pitch: 0, heading }));
    // Senkt beim Beschleunigen kräftig die Nase, bäumt sich beim Bremsen auf und legt sich in die Kurve
    const surge = dt > 0 ? clamp((u.speed - (b.speed ?? u.speed)) / dt, -14, 14) : 0;
    b.speed = u.speed;
    const turn = dt > 0 ? clamp(Math.atan2(Math.sin(heading - b.heading), Math.cos(heading - b.heading)) / dt, -3, 3) : 0;
    const share = 1 - Math.exp(-dt * 4);
    b.roll += (clamp(-turn * u.speed * HELI.bank, -0.6, 0.6) - b.roll) * share;
    b.pitch += (clamp(u.speed * HELI.pitch + surge * HELI.surge, -HELI.most * 0.6, HELI.most) - b.pitch) * share;
    b.heading = heading;
    const air = u.hover;
    // Gelandet steht er auf den Rädern, in der Luft schaukelt er leicht
    const ground = this.floor(x, z);
    const ease = air * air * (3 - 2 * air);
    // Über Brücken steigen sie, Kamikaze-Drohnen stürzen am Ende hinab: Die Höhe kommt aus der Spiellogik
    b.high = b.high === undefined || Math.abs(b.high - u.y) > 12 ? u.y : b.high + (u.y - b.high) * (1 - Math.exp(-dt * 9));
    const y = lerp(ground + LANDED, air >= 1 ? b.high : AIR_HEIGHT, ease) + Math.sin(this.time * 1.8 + u.id) * 0.25 * ease;
    // Der Abwind wirbelt Staub auf, tief und langsam am meisten
    if (dt > 0 && !u.def.crew && y - ground < HELI.washBelow && !WINGED.has(type)) this.effects.downwash(x, ground, z, dt, air < 0.75 ? 1 : 0.34 * clamp(1 - u.speed / 14, 0.15, 1));
    const scale = HELI.scale[type] ?? 1;
    if (dt > 0 && air > 0.2) this.effects.strobe(x - Math.sin(heading) * 1.2, y - 0.55 * scale, z - Math.cos(heading) * 1.2, this.time + u.id * 0.37, dt);
    if (u.def.carries) this.drawRopes(u, x, y, z, heading, dt);
    // Beim Ausweichen legt er sich auf die Seite
    const dodge = u.evade > 0 ? Math.sin((u.evade / FLARES.evadeSeconds) * Math.PI) * -0.75 * u.steerSide : 0;
    this.pick(this.helicopters, u.team, type)?.draw(u.team, x, y, z, b.pitch, heading, b.roll + dodge, this.time * ROTOR_SPEED[type] + u.id, false, scale);
  }

  /** Zwei Seile: fallen heraus, straffen sich, solange jemand daran hängt, und werden am Ende abgeworfen. */
  private drawRopes(u: Unit, x: number, y: number, z: number, heading: number, dt: number): void {
    const busy = u.dropping || this.climbers.some((o) => Math.hypot(o.x - u.x, o.z - u.z) < 4);
    let r = this.ropes.get(u);
    if (!r && !u.dropping) return;
    if (!r) this.ropes.set(u, (r = { out: 0, gone: 0 }));
    r.out += dt;
    r.gone = busy ? 0 : r.gone + dt;
    if (r.gone > 1.1) {
      this.ropes.delete(u);
      return;
    }
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const ground = this.floor(x, z);
    const unrolled = clamp(r.out / 0.65, 0, 1);
    const fallen = clamp((r.gone - 0.35) / 0.6, 0, 1);
    for (const side of [-1, 1]) {
      const [rx, rz] = [x + cos * side * TRANSPORT.ropeSide, z - sin * side * TRANSPORT.ropeSide];
      const top = lerp(y + 0.2, ground + 0.2, fallen * fallen);
      const length = Math.max(0.05, (top - ground) * unrolled * (1 - fallen * 0.9));
      const sway = (busy ? 0.02 : 0.05) * Math.sin(this.time * 3 + side) * (1 - unrolled * 0.5);
      this.rope.push(pose(rx, top - length, rz, 1, length, 1, sway, 0, sway * 0.6));
    }
  }

  /* ---------- Gebäude ---------- */

  /** Mauer: Stücke zu den Nachbarn, Pfosten an Enden, Ecken und in regelmäßigem Abstand. */
  private drawWall(w: World, b: Building, dt: number): void {
    const look = this.looks[b.team]!;
    const next = (dx: number, dz: number): Building | null => {
      const id = w.occupied[(b.cellZ + dz) * GRID + b.cellX + dx];
      const o = id ? this.wallsById(w).get(id) : undefined;
      return o && o.team === b.team && !o.dead ? o : null;
    };
    const rise = (o: Building): number => WALLS.tall * Math.max(0.1, o.progress) * (o.done ? 1 - 0.32 * clamp((0.8 - o.hp / o.maxHp) / 0.8, 0, 1) : 1);
    if (b.gate) {
      this.drawGate(w, b, look, rise(b), dt, next);
      return;
    }
    const lean = b.done ? (0.8 - Math.min(0.8, b.hp / b.maxHp)) * ((b.id % 5) - 2) * 0.07 : 0;
    // Zum Tor hin reicht die Mauer nur bis an den Pfeiler
    const doors = WALL_SIDES.map(([dx, dz]) => next(dx, dz)?.gate === (dz ? 2 : 1) && !(dx && dz));
    WALL_SIDES.forEach(([dx, dz], i) => {
      if (doors[i]) this.buildings.drawWallPiece(look, b.team, b, { x: b.x + dx * CELL * 0.5, y: heightAt(b.x + dx * CELL * 0.5, b.z + dz * CELL * 0.5), z: b.z + dz * CELL * 0.5 }, rise(b), lean);
    });
    if (b.occupants.length) this.drawWatch(b, next);
    const sides = WALL_SIDES.map(([dx, dz]) => {
      const o = next(dx, dz);
      return o?.gate ? null : o;
    });
    // Schräge Stücke nur, wo die Mauer nicht schon über Eck verbunden ist
    const joined = WALL_SIDES.map(([dx, dz], i) => sides[i] !== null && (!dx || !dz || (!next(dx, 0) && !next(0, dz))));
    for (let i = 0; i < 4; i++) if (joined[i]) this.buildings.drawWallPiece(look, b.team, b, sides[i]!, Math.min(rise(b), rise(sides[i]!)), lean);
    const linked = joined.map((j, i) => j || doors[i]);
    const straight = linked.filter(Boolean).length === 2 && [0, 1, 2, 3].some((i) => linked[i] && linked[i + 4]);
    if (!straight || (b.cellX + b.cellZ) % 5 === 0) this.buildings.drawWallPost(look, b.team, b.x, b.y, b.z, rise(b), lean);
  }

  /** Soldaten auf dem Wehrgang: nebeneinander längs der Mauer, Blick zum Gegner. */
  private drawWatch(b: Building, next: (dx: number, dz: number) => Building | null): void {
    const poses = this.watch.get(b) ?? [];
    this.watch.set(b, poses);
    const along = WALL_SIDES.find(([dx, dz]) => next(dx, dz)) ?? [1, 0];
    const size = Math.hypot(along[0], along[1]);
    b.occupants.forEach((o, i) => {
      if (!isSoldier(o.type)) return;
      const off = b.occupants.length > 1 ? (i - (b.occupants.length - 1) / 2) * 2 * WALLS.apart : 0;
      const [x, z] = [b.x + (along[0] / size) * off, b.z + (along[1] / size) * off];
      const { renderer } = this.soldierOf(b.team, o.type);
      const p = (poses[i] ??= newSoldierPose(x, z, b.id * 3 + i, b.turret));
      const turn = Math.atan2(Math.sin(b.turret - p.heading), Math.cos(b.turret - p.heading));
      // Wer gerade schießt, hat kurz danach noch Nachladezeit übrig
      Object.assign(p, { x, z, heading: p.heading + turn * 0.12, clip: (o.cooldown > 0.36 ? 'feuern' : 'sichern') satisfies ClipName, time: this.time + i * 1.7 + b.id, blend: 1 });
      renderer.draw(b.team, p, b.y + WALLS.walk, p.heading);
    });
  }
  private readonly watch = new WeakMap<Building, SoldierPose[]>();

  /** Wie weit ein Torflügel offen ist, 0 bis 1. */
  private readonly doors = new WeakMap<Building, number>();

  /** Tor: versinkt, sobald eigene Truppen kommen, an den Enden stehen Pfeiler. */
  private drawGate(w: World, b: Building, look: Look, rise: number, dt: number, next: (dx: number, dz: number) => Building | null): void {
    const { opensAt, seconds } = WALLS.gate;
    const [dx, dz] = b.gate === 1 ? [1, 0] : [0, 1];
    const turn = b.gate === 1 ? Math.PI / 2 : 0;
    const wanted = b.done && w.units.some((u) => !u.dead && u.y < 3 && Math.abs(u.x - b.x) < opensAt && Math.abs(u.z - b.z) < opensAt && (Math.abs(u.speed) > 0.4 || Math.hypot(u.x - b.x, u.z - b.z) < 2.6) && allied(w, u.team, b.team));
    const open = clamp((this.doors.get(b) ?? 0) + ((wanted ? 1 : -1) * dt) / seconds, 0, 1);
    this.doors.set(b, open);
    const eased = open * open * (3 - 2 * open);
    this.buildings.drawGateLeaf(look, b.team, b.x, b.y, b.z, turn, rise, eased);
    if (dt > 0 && open > 0 && open < 1) this.effects.gateDust(b.x, b.y, b.z, dx, dz);
    for (const s of [-1, 1]) {
      if (next(dx * s, dz * s)?.gate) continue;
      const [x, z] = [b.x + dx * s * CELL * 0.5, b.z + dz * s * CELL * 0.5];
      this.buildings.drawGatePillar(look, b.team, x, heightAt(x, z), z, turn, rise);
    }
  }

  /** Mauer direkt neben einem Soldaten. */
  private wallBeside(w: World, x: number, z: number): Building | null {
    const walls = this.wallsById(w);
    if (!walls.size) return null;
    const [cx, cz] = [Math.floor(x / CELL), Math.floor(z / CELL)];
    let best: Building | null = null;
    let nearest: number = WALLS.cover.reach;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const b = walls.get(w.occupied[(cz + dz) * GRID + cx + dx] ?? 0);
      const d = b?.done ? Math.hypot(b.x - x, b.z - z) : Infinity;
      if (d < nearest) [nearest, best] = [d, b!];
    }
    return best;
  }

  /** Mauerstücke nach Kennung, je Bild höchstens einmal neu gesammelt. */
  private wallsById(w: World): Map<number, Building> {
    if (this.wallsAt !== this.time) {
      this.wallsAt = this.time;
      this.walls = new Map(w.buildings.filter(isWall).map((b) => [b.id, b]));
    }
    return this.walls;
  }

  private drawBuilding(w: World, b: Building, dt: number, alpha: number): void {
    const damage = b.done ? clamp((0.74 - b.hp / b.maxHp) / 0.62, 0, 1) : 0;
    if (isTurret(b.type)) {
      this.buildings.draw(this.looks[b.team], b.type, b.team, b.x, b.y + 0.02, b.z, b.facing, b.progress, { ...this.aimTurret(b, b.type, dt, alpha), damage });
    } else {
      this.buildings.draw(this.looks[b.team], b.type, b.team, b.x, b.y + 0.02, b.z, b.facing, b.progress, {
        angle: this.time * 0.7 + b.id, radar: this.time * 1.9, spin: b.stun > 0 ? 0 : this.time * 1.5, damage, gate: b.type === 'fabrik' ? this.gateOf(w, b, dt) : 0,
      });
    }
    this.drawGuns(b, damage, alpha, w.time);
    if (b.alertUntil > w.time && dt > 0) this.effects.siren(b.x, b.y + b.def.height + 1.2, b.z, this.time, dt);
    this.life.draw(w, b, this.looks[b.team], this.time, dt);
    if (b.done && b.type === 'abfang' && this.distance < SAILORS.closer) this.groundCrew.battery(b, SHIELDS.abfang.stock - Math.floor(b.charge), facingAngle(b.facing), dt);
    if (b.done && b.type === 'fabrik') this.assembly(w, b, dt);
    if (b.done && b.type === 'flugfeld') this.groundCrew.airfield(b, w.units.filter((u) => u.flight?.base === b.id && !u.dead), (slot) => { const [x, z] = slotPosition(b, slot); return { x, z, heading: parkHeading(b, slot) }; }, dt);
    if (b.done && b.type === 'handel' && this.looks[b.team] === 'usa') this.drawSupplyDrop(b);
    const flag = b.done && this.buildings.flagOf(this.looks[b.team], b.type);
    // Bei Abend und Nacht blinkt ein rotes Licht auf der Mastspitze
    if (flag && dt > 0 && w.daytime !== 'tag') this.effects.strobe(onSite(b, flag[0], flag[2])[0], b.y + flag[1] * scaleOf(b) + 0.35, onSite(b, flag[0], flag[2])[1], this.time + b.id * 0.41, dt);
    if (flag) this.flags.draw(this.countries[b.team], b.team, onSite(b, flag[0], flag[2])[0], b.y + flag[1] * scaleOf(b), onSite(b, flag[0], flag[2])[1], (b.type === 'hq' ? 1.45 : 1.05) * scaleOf(b));
  }

  /** Kleine Stellungen auf der Fläche einer Abwehranlage. */
  private drawGuns(b: Building, damage: number, alpha: number, now: number): void {
    b.def.guns?.forEach((g, i) => {
      const s = b.guns?.[i];
      const [x, z] = gunSpot(b, g);
      const T = TURRETS[g.as];
      const t = s?.target;
      const height = b.y + g.weapon.muzzle.height * g.scale;
      const pitch = t && !t.dead ? Math.max(T.least, Math.atan2(t.y + 1 - height, Math.hypot(t.x - x, t.z - z))) : T.rest;
      const since = s ? now - s.fired : 99;
      const back = since < T.back ? (since / T.back) * T.recoil : T.recoil * (1 - clamp((since - T.back) / T.forth, 0, 1));
      const angle = (s ? lerpAngle(s.prev, s.angle, alpha) : b.turret) - facingAngle(b.facing);
      // Einen Hauch höher als die große Platte, sonst flimmern beide ineinander
      this.buildings.draw(this.looks[b.team], g.as, b.team, x, b.y + 0.09, z, b.facing, b.progress, { angle, pitch, recoil: s?.side === 1 ? [back, 0] : [0, back], radar: this.time * TURRETS.radar + b.id + i, damage }, g.scale);
    });
  }

  /** Versorgungszentrum: Alle paar Sekunden schwebt eine Kiste am Fallschirm auf den Landekreis. */
  private drawSupplyDrop(b: Building): void {
    const t = (this.time + b.id * 3.7) % DROP.every;
    if (t > DROP.falls + 1.6) return;
    const [x, z] = onSite(b, 0.75, 0.85);
    const k = Math.min(1, t / DROP.falls);
    const sway = Math.sin(t * 1.7) * (1 - k);
    const y = b.y + 0.25 + (1 - k) * DROP.height;
    this.crate.push(pose(x + sway, y, z, 1, 1, 1, 0, t * 0.3, sway * 0.1));
    // Unten fällt der Schirm zusammen
    const folded = Math.max(0.05, 1 - Math.max(0, t - DROP.falls) / 1.3);
    this.openChute(b.team, pose(x + sway * 1.3, y + 2.6 * folded + 0.5, z, 1.5, 1.5 * folded, 1.5, 0, b.id, sway * 0.12));
  }

  /** Das Fabriktor geht auf, kurz bevor ein Fahrzeug fertig ist, und schließt, sobald die Einfahrt frei ist. */
  private gateOf(w: World, b: Building, dt: number): number {
    const waiting = b.queue.length > 0 && b.queueProgress > (isVehicle(b.queue[0]!) ? 0 : GATE.opensAt);
    const passing = w.units.some((u) => {
      const [side, ahead] = unturned(b.facing, u.x - b.x, u.z - b.z);
      return u.def.armor === 'vehicle' && Math.abs(side) < 2.6 * scaleOf(b) && ahead > -3 * scaleOf(b) && ahead < GATE.clear * scaleOf(b);
    });
    const now = this.gates.get(b) ?? 0;
    const next = clamp(now + (waiting || passing ? dt / GATE.opening : -dt / GATE.closing), 0, 1);
    this.gates.set(b, next);
    return next * next * (3 - 2 * next);
  }

  /** Vor der Fabrik entsteht das nächste Fahrzeug unter dem Portalkran. */
  private assembly(w: World, b: Building, dt: number): void {
    const [x, z] = this.stationOf(b);
    const turn = facingAngle(b.facing);
    const type = b.queue[0];
    const t = b.queueProgress;
    let load: number | null = null;
    if (type && isVehicle(type) && t > 0.01 && !w.units.some((u) => !u.dead && Math.abs(u.x - x) < ASSEMBLY.clear && Math.abs(u.z - z) < ASSEMBLY.clear && u.def.armor === 'vehicle')) {
      const p = this.stationPose;
      Object.assign(p, newVehiclePose(type, x, z, turn, turn));
      p.ground = Math.max(p.ground, b.y + 0.3);
      load = this.pick(this.vehicles, b.team, type)?.assemble(b.team, p, t) ?? null;
      if (dt > 0 && b.stun <= 0 && ASSEMBLY.weld.some(([from, to]) => t > from && t < to)) {
        // Alle zwei Sekunden eine andere Naht, dazwischen kurze Pausen
        const seam = Math.floor(this.time / 2 + b.id);
        if (this.time % 2 < 1.5) {
          const [side, ahead] = [seam % 2 ? 1.35 : -1.35, ((seam * 7) % 5) * 0.8 - 1.4];
          this.effects.weld(x + Math.cos(turn) * side + Math.sin(turn) * ahead, p.ground + 1.1 + (seam % 3) * 0.3, z - Math.sin(turn) * side + Math.cos(turn) * ahead, dt);
        }
      }
    }
    this.workshop.draw(x, b.y + 0.25, z, turn, load ?? ASSEMBLY.gantry.height - 0.7);
  }
  private readonly stationPose = newVehiclePose('bulle', 0, 0, 0, 0);
  private stationOf(b: Building): [number, number] {
    const turn = facingAngle(b.facing);
    return [b.x + Math.sin(turn) * ASSEMBLY.ahead, b.z + Math.cos(turn) * ASSEMBLY.ahead];
  }

  private readonly houseLooks = new WeakMap<House, HouseLook>();

  /** Stoff der Fallschirme je Seite. */
  private readonly canopyPaint: THREE.MeshStandardMaterial[] = [];

  /** Farbe der eigenen Fallschirme, null = Teamfarbe. Alle anderen behalten ihre Teamfarbe. */
  setOwnCanopy(color: string | null): void {
    this.canopyPaint.forEach((m, team) => (m.color = color && team === HUMAN ? new THREE.Color(color) : TEAM_PAINT[team]!.value));
  }

  /** Zivilgebäude. Ölpumpen nicken nur, wenn jemand sie betreibt. */
  private drawHouse(h: House): void {
    const damage = clamp((0.74 - h.hp / h.maxHp) / 0.62, 0, 1);
    const taken = h.occupants.length > 0;
    const pitch = h.type === 'oelpumpe' ? 0.12 + (taken ? Math.sin(this.time * 1.5 + h.id) * 0.3 : 0.12) : 0;
    let look = this.houseLooks.get(h);
    if (!look) this.houseLooks.set(h, (look = houseLook(h)));
    this.buildings.draw('', h.type, 0, h.x, h.y + 0.02, h.z, look.facing, 1, { angle: 0, pitch, damage, tall: look.tall, wall: look.wall });
    if (taken) this.flags.drawWithPole(this.countries[h.team], h.team, h.x + h.def.size * 0.55, h.y + h.def.height * look.tall * (h.type === 'oelpumpe' ? 0.36 : 0.86), h.z - h.def.size * 0.4);
  }

  private readonly wakes: Wakes;
  private wallsAt = -1;
  private walls = new Map<number, Building>();

  private turretOf(b: Building): { pitch: number; since: [number, number] } {
    let t = this.turrets.get(b);
    if (!t) this.turrets.set(b, (t = { pitch: 0, since: [9, 9] }));
    return t;
  }

  /** Rohre folgen dem Ziel nach oben und unten, laufen beim Schuss einzeln zurück und wippen beim Suchen leicht. */
  private aimTurret(b: Building, type: TurretType, dt: number, alpha: number): BuildingMotion {
    const T = TURRETS[type];
    const state = this.turretOf(b);
    let wanted = T.rest + Math.sin(this.time * 0.6 + b.id) * 0.05;
    if (b.target && !b.target.dead) {
      const t = b.target;
      const height = b.y + (b.def.weapon?.muzzle.height ?? 3) * (b.def.scale ?? 1);
      wanted = Math.max(T.least, Math.atan2(t.y + (t.kind === 'building' ? 2 : 1) - height, Math.hypot(t.x - b.x, t.z - b.z)));
    }
    state.pitch += (wanted - state.pitch) * (1 - Math.exp(-dt * TURRETS.lift));
    const recoil = state.since.map((s, i) => {
      state.since[i] = s + dt;
      if (s < T.back) return (s / T.back) * T.recoil;
      const k = clamp((s - T.back) / T.forth, 0, 1);
      return T.recoil * (1 - k * k * (3 - 2 * k));
    }) as [number, number];
    // Das Geschütz zielt auf der Karte, gezeichnet wird es ab der Drehung des Gebäudes.
    return { angle: lerpAngle(b.prevTurret, b.turret, alpha) - facingAngle(b.facing), pitch: state.pitch, recoil, radar: b.stun > 0 ? 0 : this.time * TURRETS.radar + b.id };
  }

  /* ---------- Kampfjets ---------- */

  private drawJet(u: Unit, type: JetType, x: number, z: number, heading: number, dt: number, alpha: number): void {
    const f = u.flight!;
    let b = this.banks.get(u);
    if (!b) this.banks.set(u, (b = { roll: 0, pitch: 0, heading }));
    const flying = clamp(f.alt / 4, 0, 1);
    const turn = dt > 0 ? clamp(Math.atan2(Math.sin(heading - b.heading), Math.cos(heading - b.heading)) / dt, -2.5, 2.5) : 0;
    const share = 1 - Math.exp(-dt * 5);
    b.roll += (-turn * 0.52 * flying - b.roll) * share;
    b.pitch += (clamp((f.prevAlt - f.alt) * 1.6, -0.32, 0.2) - b.pitch) * share;
    b.heading = heading;
    // Über Berge steigt er rechtzeitig hinweg, am weichsten, wenn er schon vorher hinaufsieht
    const reach = Math.max(4, u.speed * 0.5);
    const top = flying > 0.8 && !u.def.crew ? Math.max(heightAt(x, z), heightAt(clamp(x + Math.sin(heading) * reach, 1, WORLD - 1), clamp(z + Math.cos(heading) * reach, 1, WORLD - 1))) + MOUNTAINS.clear : 0;
    b.lift = (b.lift ?? 0) + (Math.max(0, top - f.alt) - (b.lift ?? 0)) * (1 - Math.exp(-dt * 3.5));
    const alt = lerp(f.prevAlt, f.alt, alpha) + b.lift;
    const scale = JET_SCALE[type] ?? 1;
    const state = this.jetState(u, b, turn, dt);
    // Das Deck liegt 0,9 unter der Höhe, mit der die Spiellogik rechnet.
    const y = (u.def.crew ? SEA_LEVEL - 0.9 : this.floor(x, z) * Math.max(0, 1 - alt / 6)) + alt + 0.9 * scale;
    // Ausweichmanöver: eine ganze Rolle, dabei fallen Täuschkörper
    const k = u.evade > 0 ? 1 - u.evade / FLARES.evadeSeconds : 0;
    const spin = k * k * (3 - 2 * k) * Math.PI * -2 * u.steerSide;
    if (u.evade > 0 && dt > 0) this.effects.flareTrail(x, y, z, dt);
    const fighter = this.pick(this.fighters, u.team, type);
    // Jäger mit Raketen: Für jeden Schuss hängt eine unter dem Flügel, die festen Lasten des Modells bleiben weg
    if (fighter && u.def.weapon?.kind === 'rocket' && u.def.jet!.ammo === RAILS.pairs * 2) {
      state.load = 0;
      this.rails.add(fighter.rails, f.ammo, x, y, z, b.pitch, heading, b.roll + spin, scale);
    }
    fighter?.draw(u.team, x, y, z, b.pitch, heading, b.roll + spin, 1 - clamp((alt - JET.gear.below + JET.gear.travel) / JET.gear.travel, 0, 1), false, scale, f.phase === 'parked' ? 0 : this.time * 41 + u.id, state);
    this.landing(u, x, y, z, heading, dt);
    // Enge Kurven und Ausweichmanöver pressen den Dampf aus der Luft über den Flügeln
    const pulling = flying > 0.9 ? clamp((Math.abs(turn) - VAPOUR.from) / (VAPOUR.full - VAPOUR.from), u.evade > 0 || f.flee ? 0.75 : 0, 1) : 0;
    b.vapour = (b.vapour ?? 0) + (pulling - (b.vapour ?? 0)) * (1 - Math.exp(-dt * (pulling > (b.vapour ?? 0) ? VAPOUR.rise : VAPOUR.fall)));
    if (b.vapour > 0.03) this.vapour.add(x, y, z, b.pitch, heading, b.roll + spin, scale, b.vapour, this.time, u.id);
    if (dt > 0 && u.def.crew && f.phase === 'roll' && alt < DECK.freeAt) this.effects.catapult(x, y - 0.8, z, heading, dt);
    // Vor dem Start läuft das Triebwerk gegen den Strahlabweiser hoch, bei der Landung raucht der Gummi
    if (dt > 0 && u.def.crew && f.spool) this.effects.spoolUp(x, y - 0.8, z, heading, f.spool / DECK.spool, dt);
    if (dt > 0 && u.def.crew && f.phase === 'rollout' && u.speed > 7) this.effects.hookSmoke(x, y - 0.8, z, heading, dt);
    if (dt <= 0 || u.speed < 4) return;
    // Beschädigt zieht er Rauch hinter sich her, kurz vor dem Ende brennt er
    const health = u.hp / u.maxHp;
    if (flying > 0.5 && health < JET.damage.smoke) this.effects.woundedTrail(x - Math.sin(heading) * 1.6 * scale, y + 0.2, z - Math.cos(heading) * 1.6 * scale, health < JET.damage.fire, dt);
    // Nachbrenner beim Start, Kondensstreifen an den Flügelspitzen in engen Kurven
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const nozzle = this.pick(this.fighters, u.team, type)?.nozzle ?? { x: 0.27, y: 0.05, z: -2.9 };
    const tips = CONTRAIL.tips[type === 'habicht' ? 'habicht' : 'sperber'];
    if (flying > 0.9 && dt > 0 && (Math.abs(turn) > 0.35 || f.flee || u.speed > u.def.speed * 0.94)) this.contrails(u, x, y, z, sin, cos, tips[0] * scale, tips[1] * scale, CONTRAIL.jet);
    for (const s of [-1, 1]) {
const [side, up, back] = [nozzle.x * scale, nozzle.y * scale, nozzle.z * scale];
      this.effects.jetExhaust(x + sin * back + cos * side * s, y + up, z + cos * back - sin * side * s, dt);
      this.burners.add(x + sin * back + cos * side * s, y + up - Math.sin(b.pitch) * back, z + cos * back - sin * side * s, b.pitch, heading, b.power ?? 0, scale * (nozzle.x > 0.12 ? 1 : 1.25), u.id + s);
      if (flying > 0.9 && (Math.abs(turn) > 0.7 || f.flee || f.split)) this.effects.vapour(x - sin * 1.2 + cos * 2.2 * s, y, z - cos * 1.2 - sin * 2.2 * s, dt);
    }
  }

  /** Ruder, Kanzel, Bombenschacht, Lasten und Nachbrenner folgen weich dem, was der Jet gerade tut. */
  private jetState(u: Unit, b: JetPose, turn: number, dt: number): JetState {
    const f = u.flight!;
    const toward = (from: number, to: number, pace: number): number => from + clamp(to - from, -pace * dt, pace * dt);
    const C = JET.controls;
    b.aileron = toward(b.aileron ?? 0, clamp(turn * C.aileron, -C.most, C.most), 2.4);
    b.elevator = toward(b.elevator ?? 0, clamp((f.alt - f.prevAlt) * C.climb + Math.abs(turn) * C.elevator, -C.most, C.most), 2);
    // Kanzel offen, solange er geparkt ist und nicht gleich wieder los soll
    b.parked = f.phase === 'parked' ? (b.parked ?? 9) + dt : 0;
    b.canopy = toward(b.canopy ?? (f.phase === 'parked' ? 1 : 0), b.parked > JET.canopy.after && u.order === 'idle' ? 1 : 0, JET.canopy.pace);
    const { weapon, jet } = u.def;
    const near = weapon?.kind === 'bomb' && f.phase === 'fly' && f.ammo > 0 && u.target ? Math.hypot(u.target.x - u.x, u.target.z - u.z) : Infinity;
    b.doors = toward(b.doors ?? 0, near < BOMBING.glide.lead + BOMB_RUN.window + JET.doors.before ? 1 : 0, JET.doors.pace);
    const full = f.phase === 'roll' || (f.phase === 'out' && f.spool) || f.flee ? 1 : f.phase === 'fly' && f.alt < FLIGHT.altitude * 0.8 ? 0.85 : f.phase === 'fly' && (u.evade > 0 || f.split) ? 0.7 : f.phase === 'fly' && u.target ? 0.3 : 0;
    b.power = toward(b.power ?? 0, full, JET.burner.grow);
    const { holes } = JET.damage;
    const health = u.hp / u.maxHp;
    return { aileron: b.aileron, elevator: b.elevator, canopy: b.canopy * JET.canopy.open, doors: b.doors * JET.doors.open, load: f.ammo / jet!.ammo, damage: health < holes ? 0.12 + (1 - health / holes) * 0.88 : 0 };
  }

  /** Aufsetzen auf der Landebahn: Gummi qualmt, dahinter öffnet sich der Bremsschirm. */
  private landing(u: Unit, x: number, y: number, z: number, heading: number, dt: number): void {
    const f = u.flight!;
    if (f.phase !== 'rollout') {
      if (f.phase === 'fly' || f.phase === 'home') this.landedPlanes.delete(u);
      return;
    }
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    if (!this.landedPlanes.has(u) && dt > 0) {
      this.landedPlanes.add(u);
      if (!u.def.crew) for (const s of [-0.75, 0.75]) this.effects.tyreSmoke(x + cos * s, y - 0.8, z - sin * s, sin, cos);
    }
    if (u.def.crew || u.speed < JET.chute.above) return;
    const { behind, size } = JET.chute;
    const open = size * clamp((u.speed - JET.chute.above) / 2, 0.25, 1);
    const sway = Math.sin(this.time * 9 + u.id) * 0.08;
    // Die Kappe liegt waagerecht hinter dem Heck, die Leinen laufen nach vorn
    this.canopies.push(pose(x - sin * behind + cos * sway * 3, y + 0.35, z - cos * behind - sin * sway * 3, open, open, open, -Math.PI / 2 + 0.06, heading + sway));
  }

  /** Zerstörte Gebäude kippen und sacken in sich zusammen, zurück bleibt für eine Weile ein Trümmerhaufen. */
  private drawRuins(w: World, dt: number): void {
    for (const r of this.ruins) {
      r.age += dt;
      if (!this.inView(r.x, r.z) || !isVisibleAt(w, r.x, r.z)) continue;
      const t = Math.min(1, r.age / RUIN.collapse);
      if (r.shards) this.drawShards(r, dt);
      else if (t < 1 && r.type !== 'mauer') this.buildings.draw(this.looks[r.team], r.type, r.team, r.x, r.y - t * t * r.height, r.z, r.facing, r.progress, { angle: r.turret - facingAngle(r.facing), damage: 1, lean: t * t * r.lean || 0.0001 });
      const rise = Math.min(1, Math.max(0, r.shards ? (r.age - RUIN.shards.rubbleAt) / RUIN.shards.rubbleFor : (r.age - RUIN.collapse * 0.45) / (RUIN.collapse * 0.5)));
      const sink = Math.max(0, r.age - RUIN.lieFor) * RUIN.sinkSpeed;
      if (rise > 0) this.buildings.drawRubble(r.x, r.y - 0.9 * (1 - rise) - sink, r.z, r.size, r.turn);
      if (dt > 0 && r.type !== 'mauer' && (!r.shards || r.age > RUIN.shards.rubbleAt)) this.effects.burningRuin(r.x, r.y, r.z, r.size, r.age, dt);
    }
    this.ruins = this.ruins.filter((r) => r.age < RUIN.lieFor + 1.5 / RUIN.sinkSpeed);
    // Wird an der Stelle neu gebaut, verschwinden die Trümmer sofort.
    for (const b of w.buildings) this.ruins = this.ruins.filter((r) => Math.abs(r.x - b.x) > (r.size + b.def.size * 2) / 2 || Math.abs(r.z - b.z) > (r.size + b.def.size * 2) / 2);
  }

  private captivePoses = new Map<number, SoldierPose>();

  /** Gefangene: Piloten mit erhobenen Händen, Verletzte am Boden, Abgeführte mit den Händen am Kopf. */
  private drawCaptives(w: World, dt: number, alpha: number): void {
    if (!w.captives.length) {
      this.captivePoses.clear();
      return;
    }
    const pilots = this.soldiers.get('pilot')!;
    const seen = new Set<number>();
    for (const c of w.captives) {
      seen.add(c.id);
      if (w.time < c.lands) continue;
      const [x, z] = [lerp(c.prevX, c.x, alpha), lerp(c.prevZ, c.z, alpha)];
      if (!this.inView(x, z) || !isVisibleAt(w, x, z)) continue;
      const { renderer, model } = c.kind === 'pilot' ? pilots : c.kind === 'besatzung' ? this.soldiers.get('fahrer')! : this.soldierOf(c.team, c.soldier && isSoldier(c.soldier) ? c.soldier : 'schuetze');
      let p = this.captivePoses.get(c.id);
      if (!p) this.captivePoses.set(c.id, (p = newSoldierPose(x, z, c.id, c.heading)));
      const walking = c.jail !== null || c.to !== undefined;
      moveSoldier(model, p, { x, z, heading: c.heading, turret: c.heading, speed: 0, engaged: false, doing: c.flee ? 'fliehen' : c.hoist ? 'seil' : c.to !== undefined ? 'frei_gehen' : walking ? 'abgefuehrt' : c.kind === 'verwundet' ? 'verwundet' : 'ergeben' }, dt);
      // Wer aus der Luke klettert, springt erst vom Panzer herunter
      const out = c.flee ? clamp(1 - (w.time - c.lands) / CAPTIVES.crew.climb, 0, 1) : 0;
      const wave = c.sea ? rideWaves(x, z, c.heading, 2, 2) : null;
      const foot = wave ? SEA_LEVEL + wave.y + 0.22 : heightAt(x, z) + 2 * Math.sqrt(out);
      const heli = c.hoist && w.units.find((o) => o.id === c.hoist!.by);
      if (heli) {
        // Am Seil hinauf in den Hubschrauber, das Seil kommt erst herunter
        const k = clamp((c.hoist!.k - 0.25) / 0.75, 0, 1);
        const top = heli.y - 1.3;
        const at = lerp(foot, top - 1.2, k);
        this.rope.push(pose(x, heli.y - (heli.y - at - 1.4) * clamp(c.hoist!.k / 0.25, 0, 1), z, 1, (heli.y - at - 1.4) * clamp(c.hoist!.k / 0.25, 0, 1), 1));
        renderer.draw(c.team, p, at, p.heading + k * 3);
      } else renderer.draw(c.team, p, foot + (c.stable !== undefined && c.jail === null ? 0.26 : 0), p.heading);
      // Verbunden liegt er auf einer Trage
      if (c.stable !== undefined && c.jail === null) this.stretchers.push(pose(x, foot, z, 1, 1, 1, 0, p.heading));
      if (wave) this.raftBatch.push(pose(x, SEA_LEVEL + wave.y + 0.12, z, 0.62, 0.62, 0.62, wave.pitch, c.heading, wave.roll));
    }
    for (const id of this.captivePoses.keys()) if (!seen.has(id)) this.captivePoses.delete(id);
  }

  /** Teilt ein Gebäude in Brocken: vier Ecken je Stockwerk. */
  private breakUp(b: Building): Shard[] | undefined {
    const S = RUIN.shards;
    if (b.def.size < S.from || b.progress < 1 || b.type === 'mauer') return undefined;
    const scale = b.def.scale ?? 1;
    const height = b.def.height / scale;
    const floors = Math.max(1, Math.min(S.most, Math.round(b.def.height / S.storey)));
    const storey = height / floors;
    const quarter = (b.def.size * CELL) / scale / 4;
    const turn = facingAngle(b.facing);
    const list: Shard[] = [];
    for (let level = 0; level < floors; level++) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const local: [number, number, number] = [sx * quarter, (level + 0.5) * storey, sz * quarter];
      const [dx, dz] = [(local[0] * Math.cos(turn) + local[2] * Math.sin(turn)) * scale, (local[2] * Math.cos(turn) - local[0] * Math.sin(turn)) * scale];
      // Unten knickt es zuerst ein, darüber stürzt es nach
      const drop = local[1] * scale - storey * scale * (0.16 + Math.random() * 0.14);
      list.push({ part: [sx, sz, floors * 10 + level, storey], local, dx, dz, delay: S.start + Math.random() * S.spread + level * S.perFloor, push: S.push * (0.35 + Math.random() * 0.9) * (0.7 + level * 0.35), tilt: S.tilt * (0.35 + Math.random() * 0.75) * (Math.random() < 0.18 ? -1 : 1), drop, hitAt: Math.sqrt((2 * Math.max(0.1, drop)) / S.gravity), landed: false });
    }
    return list;
  }

  private readonly chunk = { place: new THREE.Matrix4(), turn: new THREE.Matrix4(), rest: new THREE.Matrix4(), axis: new THREE.Vector3() };

  /** Jeder Brocken fällt für sich, kippt nach außen, schlägt auf und versinkt später im Schutt. */
  private drawShards(r: Ruin, dt: number): void {
    const S = RUIN.shards;
    if (r.age > S.until) return;
    const scale = BUILDINGS[r.type].scale ?? 1;
    const { place, turn, rest, axis } = this.chunk;
    const facing = facingAngle(r.facing);
    for (const s of r.shards!) {
      const t = Math.max(0, r.age - s.delay);
      const falling = Math.min(t, s.hitAt);
      const after = t - falling;
      const away = Math.hypot(s.dx, s.dz) || 1;
      // Nach dem Aufschlag rutscht und kippt er noch ein Stück
      const slide = falling + 0.35 * (1 - Math.exp(-after * 5));
      const out = s.push * slide;
      const [x, z] = [r.x + s.dx + (s.dx / away) * out, r.z + s.dz + (s.dz / away) * out];
      const bounce = after > 0 && after < 0.28 ? Math.sin((after / 0.28) * Math.PI) * 0.22 : 0;
      const y = r.y + s.local[1] * scale - Math.min(s.drop, 0.5 * S.gravity * falling * falling) + bounce - Math.max(0, r.age - S.sinkAt) * S.sink;
      const angle = s.tilt * Math.min(1, (falling / s.hitAt) ** 1.6 * 0.75 + 0.25 * (1 - Math.exp(-after * 6)));
      turn.makeRotationAxis(axis.set(s.dz / away, 0, -s.dx / away), angle);
      place.makeTranslation(x, y, z).multiply(turn).multiply(rest.makeRotationY(facing)).multiply(rest.makeScale(scale, scale, scale)).multiply(rest.makeTranslation(-s.local[0], -s.local[1], -s.local[2]));
      this.buildings.drawShard(r.civil ? '' : this.looks[r.team], r.type, r.team, place, s.part, r.wall);
      if (after <= 0 || s.landed) continue;
      s.landed = true;
      if (dt > 0) this.effects.thud(x, z);
    }
    // Der Turm einer Abwehranlage wird hochgeschleudert und landet daneben
    const fly = 1.5;
    if (r.age > fly + 2) return;
    const k = Math.min(1, r.age / fly);
    const side = Math.sin(r.turn) * r.size * 0.55;
    const ahead = Math.cos(r.turn) * r.size * 0.55;
    place.makeTranslation(r.x + side * k, r.y + r.height * 0.6 * (1 - k) + 4 * k * (1 - k) * 5 + 0.3 - Math.max(0, r.age - fly - 0.8) * 1.4, r.z + ahead * k).multiply(turn.makeRotationAxis(axis.set(ahead, 0, -side).normalize(), k * 4.2)).multiply(rest.makeScale(scale, scale, scale));
    this.buildings.drawBlownTop(this.looks[r.team], r.type, r.team, place);
  }

  /* ---------- Gefallene und Wracks ---------- */

  private killed(e: Killed): void {
    const { entity: t } = e;
    if (t.kind === 'building') {
      if (t.type === 'mauer') this.wallBlast.blow(t, e.fromX, e.fromZ);
      const house = this.houseLooks.get(t as unknown as House);
      this.ruins.push({ type: t.type, facing: t.facing, team: t.team, x: t.x, y: t.y, z: t.z, height: t.def.height, progress: Math.min(t.progress, 0.9999), turret: t.turret, size: t.def.size * CELL, turn: Math.random() * 6.28, lean: (Math.random() - 0.5) * 0.5, age: 0, shards: this.breakUp(house ? { ...t, facing: house.facing } : t), ...(house && { facing: house.facing, wall: house.wall, civil: true }) });
      return;
    }
    // Schwer Verletzte bleiben liegen und werden bei den Gefangenen gezeichnet
    if (!isSoldier(t.type) || t.fall > 1 || e.wounded) return;
    const p = this.soldierPoses.get(t) ?? newSoldierPose(t.x, t.z, t.id);
    const fromAngle = Math.atan2(e.fromX - t.x, e.fromZ - t.z);
    const known = e.fromX !== t.x || e.fromZ !== t.z;
    let { heading } = t;
    let clip: ClipName;
    if (e.weapon === 'mg' || e.weapon === 'sniper' || e.weapon === 'gatling' || e.weapon === null) clip = known && Math.cos(fromAngle - heading) < 0 ? 'sterben_vorn' : 'sterben_hinten';
    // Feuer wirft niemanden um: brennend nach vorn zusammenbrechen
    else if (e.weapon === 'flame') clip = 'sterben_vorn';
    else {
      // Von der Explosion weg geschleudert
      clip = 'sterben_explosion';
      heading = known ? fromAngle + (Math.random() - 0.5) * 0.8 : Math.random() * 6.28;
    }
    dieSoldier(p, clip);
    if (e.weapon === 'flame') this.charred.set(p, 3.4);
    // Stand er eben noch auf einer Mauer, fliegt er in hohem Bogen herunter
    const wall = this.wallUnder(t);
    const away = Math.atan2(t.x - e.fromX, t.z - e.fromZ);
    const push = clip === 'sterben_explosion' ? 1 : 0.25;
    // Auch am Boden hebt es ihn aus und wirft ihn vom Einschlag weg
    const tossed = clip === 'sterben_explosion' && known;
    const between = ([a, b]: readonly [number, number]): number => a + Math.random() * (b - a);
    const out = wall ? WALL_BLAST.thrown.out * push : between(SHOCK.dead.out);
    this.fallen.push({ type: t.type, team: t.team, pose: p, heading, y: heightAt(t.x, t.z), age: 0, ...((wall || tossed) && { air: { y: wall ? WALLS.walk : 0.05, vy: wall ? WALL_BLAST.thrown.up * push : between(SHOCK.dead.up), vx: Math.sin(away) * out, vz: Math.cos(away) * out, spin: push === 1 ? 5 + Math.random() * 4 : 0 } }) });
  }

  /** Mauer, auf der dieser Soldat gerade noch stand. Er wird für seinen Sturz dicht daneben abgesetzt. */
  private wallUnder(t: { x: number; z: number; id: number }): boolean {
    return this.manned.some((b) => Math.abs(b.x - t.x) < 2.2 && Math.abs(b.z - t.z) < 2.2) && !this.soldierPoses.has(t as Unit);
  }
  /** Mauerstücke mit Besatzung im letzten Bild. */
  private manned: { x: number; z: number }[] = [];

  private drawFallen(w: World, dt: number): void {
    this.manned = w.buildings.filter((b) => b.type === 'mauer' && b.occupants.length > 0);
    for (const f of this.fallen) {
      f.age += dt;
      if (f.air && dt > 0) {
        const a = f.air;
        a.vy -= WALL_BLAST.gravity * dt;
        a.y += a.vy * dt;
        f.pose.x += a.vx * dt;
        f.pose.z += a.vz * dt;
        f.y = heightAt(f.pose.x, f.pose.z);
        f.heading += a.spin * dt;
        if (a.y <= 0) {
          f.air = undefined;
          this.effects.wallDust(f.pose.x, f.y, f.pose.z, 0, 0, 0.15);
        }
      }
      advanceDeath(f.pose, dt);
      const fire = this.charred.get(f.pose) ?? 0;
      if (fire > 0 && isVisibleAt(w, f.pose.x, f.pose.z)) {
        this.effects.burnAt(f.pose.x, f.y, f.pose.z, 0.75, Math.min(1, fire), f.pose.x);
        this.charred.set(f.pose, fire - dt);
      }
      if (!this.inView(f.pose.x, f.pose.z) || !isVisibleAt(w, f.pose.x, f.pose.z)) continue;
      const sink = Math.max(0, f.age - SOLDIER_MOTION.lieFor) * SOLDIER_MOTION.sinkSpeed;
      this.soldierOf(f.team, f.type).renderer.draw(f.team, f.pose, f.y + (f.air?.y ?? 0) - sink, f.heading);
    }
    this.fallen = this.fallen.filter((f) => f.age < SOLDIER_MOTION.lieFor + 2);
  }

  private drawWreck(r: Wreck, dt: number): void {
    const sink = Math.max(0, r.age - (WRECKS.life - 2.5)) * TANK_WRECK.sinkSpeed;
    if (r.big) {
      this.drawGiantCrash(r, r.big, sink, dt);
      return;
    }
    if (isHelicopter(r.type)) {
      this.drawCrash(r, r.type, sink, dt);
      return;
    }
    if (isShip(r.type)) {
      this.drawSinking(r, dt);
      return;
    }
    if (isJet(r.type)) {
      this.drawFallingJet(r, r.type, sink, dt);
      return;
    }
    if (!isVehicle(r.type)) return;
    let p = this.wreckPoses.get(r);
    if (!p) this.wreckPoses.set(r, (p = newVehiclePose(r.type, r.x, r.z, r.heading, r.heading + r.turretAngle)));
    moveVehicle(p, r.x, r.z, r.heading, r.heading + r.turretAngle, dt);
    this.pick(this.vehicles, r.team, r.type)?.draw(r.team, p, 0, { sink, turret: this.turretOffset(r, p), torn: this.tornTrack(r) });
    if (dt <= 0) return;
    this.effects.burningWreck(r.x, p.ground, r.z, r.age, dt);
    const [from, to] = TANK_WRECK.hatch;
    if (!r.turret && UNITS[r.type].heavyTurret && r.age > from && r.age < to) this.effects.hatchFire(r.x, p.ground + TANK_WRECK.hatchAt, r.z, (r.age - from) / (to - from), dt);
  }

  /** Abgeschossener Jet: Treffer, Schleudersitz, dann schraubt er sich brennend zu Boden. */
  private drawFallingJet(r: Wreck, type: JetType, sink: number, dt: number): void {
    const from = r.crash ?? { x: r.x, y: heightAt(r.x, r.z) + 0.6, z: r.z };
    const t = Math.min(1, r.age / CRASH.jet);
    const ground = heightAt(r.x, r.z) + 0.35;
    const [sin, cos] = [Math.sin(r.heading), Math.cos(r.heading)];
    // Weite Schraube um die eigentliche Bahn, am Boden wieder auf dem Punkt
    const wide = Math.sin(t * Math.PI) * 1.7;
    const turn = r.age * 5.2 + r.id;
    const x = lerp(from.x, r.x, t) + cos * Math.cos(turn) * wide;
    const y = lerp(from.y, ground, t ** 2.1) + Math.sin(turn) * wide * 0.5 - sink;
    const z = lerp(from.z, r.z, t) - sin * Math.cos(turn) * wide;
    const rolls = r.crash ? t * 9.4 + t * t * 5 : 0.1;
    // Ein Flügel bricht ab und trudelt für sich hinunter
    const lost = r.crash && t > JET.wing.at ? (r.id % 2 ? 1 : -1) : 0;
    const jet = this.pick(this.fighters, r.team, type);
    jet?.draw(r.team, x, y, z, r.crash ? 0.08 + 0.62 * t * (1.25 - t) : 0, r.heading + (r.crash ? Math.sin(turn) * 0.12 : 0), t < 1 ? rolls : 0.16, 0, t > 0.55, 1, 0, { lost, damage: r.crash ? 0.75 + t * 0.25 : 0.6, load: 0 });
    if (lost && t < 1) {
      const k = (t - JET.wing.at) / (1 - JET.wing.at);
      const out = lost * JET.wing.drift * k;
      const wy = lerp(lerp(from.y, ground, JET.wing.at ** 2.1), ground, k * k);
      jet?.draw(r.team, lerp(from.x, r.x, t) - sin * k * 3 + cos * out, wy, lerp(from.z, r.z, t) - cos * k * 3 - sin * out, r.age * 1.7, r.heading + r.age * 2.1, r.age * JET.wing.spin * lost, 0, false, 1, 0, { only: lost, damage: 0.8, load: 0 });
      if (dt > 0 && k < 0.8) this.effects.woundedTrail(lerp(from.x, r.x, t) - sin * k * 3 + cos * out, wy, lerp(from.z, r.z, t) - cos * k * 3 - sin * out, false, dt);
    }
    if (r.crash && !this.struck.has(r)) {
      this.struck.add(r);
      this.effects.airHit(x, y, z, 1);
    }
    if (r.crash) this.drawEjected(r, from, dt);
    if (t >= 1 && !this.landed.has(r)) {
      this.landed.add(r);
      if (r.crash) this.effects.crash(r.x, r.z);
    }
    if (dt <= 0) return;
    if (t < 1) this.effects.fallingFire(x, y, z, sin, cos, 1, dt);
    else this.effects.burningWreck(x, y - 0.6, z, (r.age - CRASH.jet) * 0.7, dt);
  }

  /** Der Pilot kommt mit dem Schleudersitz heraus und schwebt davon. Reine Kulisse. */
  private drawEjected(r: Wreck, from: { x: number; y: number; z: number }, dt: number): void {
    // Bordjets und unbemannte Maschinen haben keinen
    if ((UNITS[r.type].crew && r.type !== 'bordjet') || r.age < CAPTIVES.seat.delay || r.age > 19 || r.id % 4 === 0) return;
    const t = r.age - CAPTIVES.seat.delay;
    // Dieselbe Bahn, mit der das Spiel den Landepunkt bestimmt
    const { x, y, z } = seatPath(from, r.heading, t);
    if (y < Math.max(SEA_LEVEL, heightAt(x, z)) + 0.2) return;
    if (t < 0.45 && dt > 0) this.effects.seatRocket(x, y, z);
    const open = clamp((t - 0.6) / 0.5, 0, 1);
    if (open > 0) {
      const swing = Math.sin(this.time * 2 + r.id) * PARACHUTE.swing * 1.6;
      const size = PARACHUTE.size * 0.92 * (0.3 + 0.7 * open);
      this.openChute(r.team, pose(x, y + PARACHUTE.above, z, size, size * open, size, 0, r.id, swing));
    }
    const { renderer } = this.soldiers.get('pilot')!;
    let p = this.pilots.get(r);
    if (!p) this.pilots.set(r, (p = newSoldierPose(x, z, r.id, r.heading)));
    Object.assign(p, { x, z, clip: 'schirm', time: this.time + r.id, blend: 1 });
    renderer.draw(r.team, p, y, r.heading);
  }
  private readonly pilots = new WeakMap<Wreck, SoldierPose>();
  private readonly struck = new WeakSet<Wreck>();

  /**
   * Ein großes Flugzeug stürzt ab: Ein Triebwerk geht hoch, der Flügel brennt, es kippt weg, Teile reißen ab,
   * dann der Aufschlag mit langer Feuerspur. Der Rumpf rutscht noch ein Stück und brennt aus.
   */
  private drawGiantCrash(r: Wreck, kind: 'frachter' | 'bomber', sink: number, dt: number): void {
    const from = r.crash!;
    const T = CRASH.giant;
    const t = Math.min(1, r.age / T);
    const side = r.id % 2 ? 1 : -1;
    const [sin, cos] = [Math.sin(r.heading), Math.cos(r.heading)];
    const ground = heightAt(r.x, r.z);
    // Rutscht nach dem Aufschlag aus. Der Aufschlag liegt so weit davor, dass der Rumpf auf der Wrackstelle liegen bleibt
    const after = Math.max(0, r.age - T);
    const slide = CRASH_SLIDE * (1 - Math.min(1, after / 1.6)) ** 2;
    const [hitX, hitZ] = [r.x - sin * CRASH_SLIDE, r.z - cos * CRASH_SLIDE];
    const bend = Math.sin(t * Math.PI) * 5 * side;
    const x = t < 1 ? lerp(from.x, hitX, t) + cos * bend : r.x - sin * slide;
    const z = t < 1 ? lerp(from.z, hitZ, t) - sin * bend : r.z - cos * slide;
    // Erst fängt es sich noch, dann sackt es durch
    const fall = t < 0.28 ? 0.05 * (t / 0.28) : 0.05 + 0.95 * ((t - 0.28) / 0.72) ** 1.9;
    const y = t < 1 ? lerp(from.y, ground, fall) : ground - 0.35 - sink * 1.4;
    const shake = t < 1 ? Math.sin(r.age * 23) * 0.025 * (1 + t * 2) : 0;
    const roll = t < 1 ? side * (0.16 * Math.min(1, t * 5) + 1.15 * t ** 2.3) + shake : side * lerp(1.0, 0.2, Math.min(1, after / 0.7));
    const pitch = t < 1 ? -0.06 * Math.sin(t * Math.PI * 1.6) + 0.5 * t ** 2.2 : lerp(0.35, -0.03, Math.min(1, after / 0.6));
    const heading = r.heading + side * (0.28 * t * t + Math.min(1, after / 1.6) * 0.45);
    const charred = t >= 1;
    if (kind === 'bomber') {
      paintFor(r.team);
      this.pick(this.bombers, r.team, 'bomber')?.batch.push(pose(x, y + (charred ? 0.7 : 0), z, 1, 1, 1, pitch, heading, roll));
    } else this.pick(this.freighters, r.team, 'frachter')?.drawWreck(r.team, x, y, z, pitch, heading, roll, charred, r.age * (30 - 16 * t), charred ? 0 : t > 0.45 ? 2 : 3);
    if (dt <= 0) return;
    const [hs, hc] = [Math.sin(heading), Math.cos(heading)];
    // Brennendes Triebwerk am Flügel, der nach unten kippt
    const [wing, high] = [side * -3.3, 2.9 - Math.sin(Math.abs(roll)) * 2.6];
    const [ex, ey, ez] = [x + hc * wing, y + high, z - hs * wing];
    if (!this.struck.has(r)) {
      this.struck.add(r);
      this.effects.airHit(ex, ey, ez, 1.7);
    }
    if (t < 1) {
      this.effects.fallingFire(ex, ey, ez, hs, hc, 1.8, dt);
      if (t > 0.3) this.effects.fallingFire(x - hs * 2.5, y + 2.6, z - hc * 2.5, hs, hc, 1.2, dt);
      // Zweite Explosion reißt Teile ab
      if (t > 0.42 && !this.broken.has(r)) {
        this.broken.add(r);
        this.effects.airHit(x + hc * wing * 1.4, ey, z - hs * wing * 1.4, 2.1);
        this.effects.shedParts(x + hc * wing, ey, z - hs * wing, hs * 14, hc * 14, 16);
      }
      return;
    }
    if (!this.landed.has(r)) {
      this.landed.add(r);
      this.effects.giantCrash(hitX, hitZ, sin, cos, CRASH_SLIDE);
    }
    if (after < 1.5) this.effects.slideDust(x, z, hs, hc, 1 - after / 1.5);
    this.effects.burningHulk(x, ground, z, hs, hc, after, dt);
  }
  private readonly broken = new WeakSet<Wreck>();

  /** Welche Kette reißt und wie weit sie schon abgelaufen ist. */
  private tornTrack(r: Wreck): number {
    const luck = (r.id * 0.618) % 1;
    if (luck > TANK_WRECK.torn) return 0;
    return (r.id % 2 ? 1 : -1) * clamp((r.age - TANK_WRECK.tornAt) / TANK_WRECK.tornFor, 0, 1);
  }

  /** Der abgesprengte Turm fliegt im Bogen zu der Stelle, die die Simulation festgelegt hat. */
  private turretOffset(r: Wreck, p: VehiclePose): TurretOffset {
    if (!r.turret) return { x: 0, y: 0.05, z: 0, rx: 0.06, ry: 0.12, rz: 0.09 };
    const t = Math.min(1, r.age / WRECKS.turretFlight);
    const [dx, dz] = [r.turret.x - r.x, r.turret.z - r.z];
    const [sin, cos] = [Math.sin(r.heading), Math.cos(r.heading)];
    const restY = r.turret.upsideDown ? -0.55 : -1.3;
    const restX = r.turret.upsideDown ? Math.PI - 0.12 : 0.1;
    const ground = heightAt(r.turret.x, r.turret.z) - p.ground;
    if (t >= 1 && !this.landed.has(r)) {
      this.landed.add(r);
      this.effects.thud(r.turret.x, r.turret.z);
    }
    return {
      x: (dx * cos - dz * sin) * t, z: (dx * sin + dz * cos) * t,
      y: lerp(0, restY + ground, t) + 4 * t * (1 - t) * 3.4,
      rx: ((r.turret.upsideDown ? 0 : Math.PI * 2) + restX) * t, ry: 1.4 * t, rz: 0,
    };
  }

  private drawCrash(r: Wreck, type: HelicopterType, sink: number, dt: number): void {
    const t = Math.min(1, r.age / CRASH_SECONDS);
    const ground = heightAt(r.x, r.z) + 0.55;
    const y = lerp(AIR_HEIGHT, ground, t * t) - sink;
    const spin = r.heading + (1 - (1 - t) ** 2) * 2.4;
    this.pick(this.helicopters, r.team, type)?.draw(r.team, r.x, y, r.z, 0.14 * t, spin, 0.3 * t, r.age < CRASH_SECONDS ? r.age * 14 : 14 * CRASH_SECONDS, true);
    if (t >= 1 && !this.landed.has(r)) {
      this.landed.add(r);
      this.effects.thud(r.x, r.z);
    }
    if (dt > 0) this.effects.burningWreck(r.x, y - 0.6, r.z, r.age, dt);
  }

  /* ---------- Flugzeuge der Generalsfähigkeiten ---------- */

  /** Kappe in Tarngrün mit Bahnen in der Teamfarbe. */
  private openChute(team: Team, at: THREE.Matrix4): void {
    this.chutes[team].push(at);
    this.canopies.push(at);
  }

  /** Motoren der Transportflugzeuge laufen langsam an und aus. */
  private readonly engines = new WeakMap<Unit, { speed: number; angle: number }>();

  /** Transportflugzeug vom Platz bis zum Absprung und zurück. */
  private drawFreighter(u: Unit, x: number, z: number, heading: number, dt: number, alpha: number): void {
    const f = u.flight!;
    let b = this.banks.get(u);
    if (!b) this.banks.set(u, (b = { roll: 0, pitch: 0, heading }));
    const flying = clamp(f.alt / 5, 0, 1);
    const turn = dt > 0 ? clamp(Math.atan2(Math.sin(heading - b.heading), Math.cos(heading - b.heading)) / dt, -1.5, 1.5) : 0;
    const share = 1 - Math.exp(-dt * 2.4);
    b.roll += (-turn * 0.46 * flying - b.roll) * share;
    // Beim Abheben zieht die Nase hoch, vor dem Aufsetzen auch
    const climb = (f.prevAlt - f.alt) * 1.35 - (f.phase === 'final' && f.alt < 4 ? 0.09 : 0);
    b.pitch += (clamp(climb, -0.24, 0.12) * clamp(f.alt * 2, 0, 1) - b.pitch) * share;
    b.heading = heading;
    const alt = lerp(f.prevAlt, f.alt, alpha);
    const y = u.y - f.alt + alt + 0.14 * (1 - flying) + Math.sin(this.time * 1.1 + u.id) * 0.12 * flying;
    const e = this.engines.get(u) ?? { speed: 1, angle: u.id };
    this.engines.set(u, e);
    const wanted = f.phase === 'parked' ? (f.lift ? 0.75 : 0) : 1;
    e.speed += clamp(wanted - e.speed, -dt * 0.35, dt * 0.55);
    e.angle += dt * 34 * e.speed;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    this.pick(this.freighters, u.team, 'frachter')?.draw(u.team, x, y, z, b.pitch, heading, b.roll, e.angle, f.door ?? 0, clamp((9 - alt) / 3, 0, 1));
    if (dt <= 0) return;
    if (f.phase === 'roll' || (f.phase === 'rollout' && u.speed > 7)) this.effects.runwayDust(x - sin * 4, y, z - cos * 4, sin, cos, u.speed / u.def.speed);
    if (u.hp < u.maxHp * 0.55) this.effects.burningTrail(x + cos * 2.4, y + 3, z - sin * 2.4, dt);
    // Aufsetzen: Gummi qualmt
    if (f.phase === 'rollout' && !this.landedPlanes.has(u)) {
      this.landedPlanes.add(u);
      for (const s of [-1.5, 1.5]) this.effects.tyreSmoke(x + cos * s, y, z - sin * s, sin, cos);
    } else if (f.phase === 'fly' || f.phase === 'home') this.landedPlanes.delete(u);
  }
  private readonly landedPlanes = new WeakSet<Unit>();

  private readonly tips = new WeakMap<Unit, { ends: [object, object]; at: number }>();
  /** Streifen an beiden Flügelspitzen. `side`, `back`: Lage der Spitze im Modell. */
  private contrails(u: Unit, x: number, y: number, z: number, sin: number, cos: number, side: number, back: number, look: { size: number; life: number; tint: readonly [number, number, number, number] }): void {
    let trail = this.tips.get(u);
    // Nach einer Pause beginnt ein neuer Streifen, sonst zöge sich eine Gerade über die Lücke
    if (!trail || this.time - trail.at > 0.2) this.tips.set(u, (trail = { ends: [{}, {}], at: 0 }));
    trail.at = this.time;
    for (const [i, s] of [-1, 1].entries()) this.effects.contrail(trail.ends[i]!, x + cos * side * s + sin * back, y, z - sin * side * s + cos * back, look);
  }

  private drawBigPlane(u: Unit, x: number, z: number, heading: number, dt: number): void {
    const y = u.flight!.alt + Math.sin(this.time * 1.3 + u.id) * 0.15;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    if (u.sortie!.type !== 'bomber') {
      const sway = Math.sin(this.time * 0.8 + u.id) * 0.03;
      this.pick(this.freighters, u.team, 'frachter')?.draw(u.team, x, y - 1.6, z, 0, heading, sway, this.time * 38 + u.id, 1, 0);
      if (dt > 0 && u.hp < u.maxHp * 0.6) this.effects.burningTrail(x - sin * 3, y, z - cos * 3, dt);
      return;
    }
    const scale = 1;
    paintFor(u.team);
    const plane = this.pick(this.bombers, u.team, 'bomber')!;
    plane.batch.push(pose(x, y, z, scale, scale, scale, 0, heading, Math.sin(this.time * 0.8 + u.id) * 0.03));
    // Vier Triebwerke mit Glut, an den Flügelspitzen lange Kondensstreifen
    if (dt > 0) {
      for (const [e, up, back] of plane.jets) this.effects.jetExhaust(x + cos * e + sin * back, y + up, z - sin * e + cos * back, dt);
      this.contrails(u, x, y, z, sin, cos, ...plane.tips, CONTRAIL.bomber);
      this.effects.strobe(x - sin * 6.5, y + 3, z - cos * 6.5, this.time + u.id * 0.37, dt);
    }
    // Angeschossen zieht er Rauch hinter sich her
    if (dt > 0 && u.hp < u.maxHp * 0.6) this.effects.burningTrail(x - sin * 2, y, z - cos * 2, dt);
  }
}

/**
 * Rundkappe wie bei Fallschirmjägern: 28 schmale Bahnen mit Scheitelöffnung, eingezogenem Rand und dünnen Leinen.
 * Höhe 0 ist die Mitte der Kappe. `team`: nur die Bahnen in der Teamfarbe, sonst olivgrüner Stoff und Leinen.
 */
function parachute(team: boolean): THREE.BufferGeometry {
  const [position, normal, color]: number[][] = [[], [], []];
  const GORES = 28;
  const rings = [[0.07, 0.6], [0.3, 0.58], [0.55, 0.49], [0.77, 0.33], [0.93, 0.1], [0.99, -0.1], [0.94, -0.24]] as const;
  const at = (ring: number, a: number, bulge: number): THREE.Vector3 => new THREE.Vector3(Math.sin(a) * rings[ring]![0] * bulge, rings[ring]![1], Math.cos(a) * rings[ring]![0] * bulge);
  const add = (points: THREE.Vector3[], shade: readonly [number, number, number], flat = false): void => {
    const n = points[1]!.clone().sub(points[0]!).cross(points[2]!.clone().sub(points[0]!)).normalize();
    for (const v of points) {
      // Weiche Wölbung: Die Normale zeigt vom Kappeninneren weg
      const m = flat ? n : new THREE.Vector3(v.x, v.y * 1.35 + 0.35, v.z).normalize();
      position!.push(v.x, v.y, v.z);
      normal!.push(m.x, m.y, m.z);
      color!.push(...shade);
    }
  };
  for (let g = 0; g < GORES; g++) {
    const [a, m, b] = [0, 0.5, 1].map((k) => ((g + k) / GORES) * Math.PI * 2) as [number, number, number];
    const accent = g % 7 === 0;
    const light = g % 2 ? 1 : 0.86;
    if (accent === team) for (let k = 1; k < rings.length; k++) {
      // Zum Rand hin etwas dunkler, an den Nähten eingezogen
      const tone = light * (1 - k * 0.035);
      const shade = team ? [tone, tone, tone] as const : [0.2 * tone, 0.235 * tone, 0.115 * tone] as const;
      for (const [from, to, f, t] of [[a, m, 1, 1.03], [m, b, 1.03, 1]] as const) {
        const [p0, p1, q0, q1] = [at(k - 1, from, f), at(k - 1, to, t), at(k, from, f), at(k, to, t)];
        add([p0, q0, q1], shade);
        add([p0, q1, p1], shade);
      }
    }
    if (team || g % 2) continue;
    const rim = at(rings.length - 1, a, 1);
    const side = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(0.007);
    add([rim.clone().add(side), rim.clone().sub(side), new THREE.Vector3(Math.sin(a) * 0.06, -1.55, Math.cos(a) * 0.06)], [0.3, 0.3, 0.26], true);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, data] of [['position', position], ['normal', normal], ['color', color]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data!), 3));
  return g;
}
