/** Kurzlebige Effekte: Mündungsfeuer, Geschosse, Explosionen, Trümmer, Brandflecken, Rauch. */
import { SMOKE } from '../data/fieldcraft';
import { DECK } from '../data/ships';
import { HUMAN } from '../core/player';
import { QUALITY, type QualityLevel } from '../data/graphics';
import { FLAK } from '../data/flak';
import { Flak } from './flak';
import { onSite, scaleOf } from './site';
import { withFog } from './fog';
import { CRATERS } from '../data/landscape';
import { SORTIES } from '../data/sorties';
import * as THREE from 'three';
import { clamp, lerp, TAU } from '../core/math';
import { bombAt, interceptorAt, missileAt } from '../sim/missiles';
import { type MissileKind, MISSILES } from '../data/missiles';
import { CONTRAIL, HELI, JET, EXPLOSION, SKY_HIT, RUIN, SHIPBREAK, TANK_WRECK, CLUSTER, FLAMES, FOUNTAINS, TRAILS } from '../data/animation';
import { Fountains } from './earth';
import { Trails } from './trails';
import { Flames } from './flames';
import { type Look, SITES } from '../data/construction';
import { COUNTRIES } from '../data/countries';
import { FIELD_REPAIR } from '../data/powers';
import { HARVEST } from '../data/rules';
import { FALL_SECONDS } from '../data/superweapons';
import { SEA_LEVEL } from '../data/map';
import { FIRELIGHT } from '../data/light';
import { Firelight } from './firelight';
import { cellAt, heightAt, MAP, ROAD_CELLS, ROCK_CELLS } from '../map/terrain';
import { aimHeight } from '../sim/combat';
import type { Bomb, BombKind, Building, Entity, GameEvent, Unit, World } from '../sim/types';
import { isVisibleAt, TICK } from '../sim/world';
import { createInstances, HIDDEN, InstanceBatch, pose } from './instances';
import { type BlastKind, Blasts } from './blasts';
import type { VehiclePose } from './animated/vehicles';
import { strikeDirection } from '../sim/powers';
import { Beams } from './beams';
import { Doomsday } from './doomsday';
import { Particles, type Rgba, SPRITE } from './particles';

const MAX_SCORCH = 90;
/** Hier lagert Brennstoff, das gibt schwarzen Qualm. */
const FUEL: ReadonlySet<string> = new Set(['raffinerie', 'fabrik', 'kraftwerk']);
const rnd = Math.random;
/** Zufall zwischen -0,5 und 0,5. */
const mid = (): number => Math.random() - 0.5;
/** Schaden einer schweren Granate, an ihr wird die Größe der Einschläge gemessen. */
const CALIBRE = 92;
const isWaterAt = (x: number, z: number): boolean => heightAt(x, z) < SEA_LEVEL - 0.1;
/** Trifft im Mittel `perSecond`-mal pro Sekunde zu. */
const chance = (perSecond: number, dt: number): boolean => Math.random() < perSecond * dt;

const LEAF: Rgba = [0.3, 0.38, 0.16, 0.9];
const DUST: Rgba = [0.85, 0.66, 0.46, 0.3];
/** Auf Asphalt wirbelt nur wenig grauer Staub auf. */
const ASPHALT_DUST: Rgba = [0.62, 0.6, 0.57, 0.1];
/** Gischt und zerlaufendes Kielwasser. */
const TRAIL_WHITE: Rgba = [0.94, 0.92, 0.87, 0.78];
const FOAM: Rgba = [0.86, 0.93, 0.94, 0.5];
const WASH: Rgba = [0.74, 0.88, 0.9, 0.26];
const FLASH: Rgba = [1, 0.75, 0.3, 0.9];
const WHITE_SMOKE: Rgba = [0.9, 0.86, 0.8, 0.45];

/** Offenes Feuer an Gebäuden der GRF, Schlüssel ist der Name: x, Höhe, z, Größe. */
const FIRES: Record<string, readonly (readonly [number, number, number, number])[]> = {
  Lager: [[0.1, 0.85, 2.75, 1], [3.3, 0.85, 0, 1]], Schmelzofen: [[-1.32, 0.8, 0.25, 1.7], [3.2, 0.85, 1, 1], [-3, 5.6, -2.85, 1.2]], Ausbildungslager: [[0, 0.85, 0.6, 1]],
  Werkstatt: [[2.6, 0.85, 3.3, 1]], Bastelwerkstatt: [[-0.2, 0.85, 2.2, 1]], Raketenversteck: [[-1.2, 0.85, 2.9, 1]],
};

/** Dampf und Rauch der Kraftwerke je Land: x, Höhe, z, Farbe. Fehlt ein Land, sind es zwei Kühltürme. */
const STEAM: Rgba = [0.95, 0.93, 0.9, 0.26];
const EXHAUST: Rgba = [0.42, 0.4, 0.38, 0.36];
const PLUMES: Partial<Record<Look, readonly (readonly [number, number, number, Rgba])[]>> = {
  usa: [], europa: [], arabien: [], indien: [], japan: [], afrika: [], tuerkei: [[0.95, 3, -1.9, STEAM], [2, 3, -1.55, STEAM]], russland: [[-0.42, 4.7, -2.35, EXHAUST], [0.42, 4.7, -2.35, EXHAUST]],
  pakistan: [[-0.8, 0.4, 0.1, STEAM], [0.9, 0.4, 0.1, STEAM]], suedamerika: [[2.45, 2.7, 2.1, EXHAUST]],
};
/** Ab diesem Schaden gilt eine Lenkrakete als schwer: größer, mit längerer Fahne und stärkerem Einschlag. */
const HEAVY_MISSILE = 150;
const COOLING_TOWERS = [[-1.35, 4.6, -1, STEAM], [1.35, 4.6, -1, STEAM]] as const;

interface Tracer {
  x: number; y: number; z: number;
  tx: number; ty: number; tz: number;
  life: number;
}

interface Debris {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number;
  angle: number;
  size: number;
  /** Zieht eine Rauchfahne hinter sich her. */
  burning: boolean;
  /** Vom Himmel gefallen: glüht den ganzen Weg und zieht einen Feuerschweif. */
  sky?: boolean;
}

interface GroundGlow {
  x: number;
  z: number;
  size: number;
  life: number;
}

interface DelayedBlast {
  x: number;
  y: number;
  z: number;
  size: number;
  delay: number;
  small: boolean;
  kind: BlastKind;
}

interface DelayedWave {
  x: number;
  z: number;
  reach: number;
  delay: number;
}

export type ExplosionListener = (x: number, z: number, size: number, small: boolean) => void;

/** Kraterwall mit Radius 1: dunkler Grund, unregelmäßiger Rand, nach außen auslaufend. */
function craterShape(): THREE.BufferGeometry {
  // Abstand, Höhe, Helligkeit und Deckkraft je Ring
  const rings = [[0, 0.02, 0.26, 1], [0.3, 0.03, 0.27, 1], [0.52, 0.1, 0.34, 1], [0.7, 0.3, 0.52, 1], [0.84, 0.44, 0.78, 1], [0.98, 0.32, 0.82, 1], [1.16, 0.12, 0.8, 0.75], [1.42, 0.02, 0.8, 0.3], [1.72, 0.0, 0.8, 0]] as const;
  const N = 34;
  const [position, color, index]: [number[], number[], number[]] = [[], [], []];
  rings.forEach(([r, h, tone, alpha], k) => {
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU;
      const wild = 1 + Math.sin(a * 3 + k * 0.4) * 0.07 + Math.sin(a * 7 + 1) * 0.05 + Math.sin(a * 13 + k) * 0.03;
      position.push(Math.cos(a) * r * wild, h * (0.72 + 0.4 * Math.abs(Math.sin(a * 5 + k))), Math.sin(a) * r * wild);
      color.push(tone * 0.92, tone * 0.8, tone * 0.68, alpha);
      if (k) {
        const [p, q] = [(k - 1) * N + i, (k - 1) * N + ((i + 1) % N)];
        index.push(p, q, p + N, q, q + N, p + N);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(color), 4));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Fliegt das Ziel gerade? */
const isAirborne = (t: Entity): boolean => t.kind === 'unit' && t.def.armor === 'air' && t.y > 2.5;

/** So lange brennt jemand weiter, in Sekunden. */
const ALIGHT = 1.8;
/** So oft blitzt es je Zweikampf im Haus. */
const STORM_FLASHES = 9;

/** Flammen auf einem Wrack: Versatz und Größe. */
const WRECK_FIRE = [[0, -0.5, 1], [0.7, 0.5, 0.72], [-0.75, 0.25, 0.62]] as const;

export class Effects {
  /** Stärke des Bildwackelns, das neue Explosionen auslösen. Wird vom Aufrufer abgeholt. */
  shake = 0;

  private readonly fireballs: Blasts;
  private readonly smoke: Particles;
  private readonly flames: Flames;
  /** Rauchbänder hinter Raketen und Erdfontänen, beides rechnet die Grafikkarte. */
  private readonly ribbons: Trails;
  private readonly fountains: Fountains;
  private soil = new THREE.Color('#7a5a38');
  private time = 0;
  /** Seit wann eine Fläche brennt, damit sie auflodert statt aufzuploppen. */
  private readonly lit = new WeakMap<object, number>();
  private readonly alight = new WeakMap<Unit, number>();
  private readonly fire: Particles;
  private readonly tracerBatch: InstanceBatch;
  private readonly projectileBatch: InstanceBatch;
  private readonly rocketBatch: InstanceBatch;
  private readonly shellBatch: InstanceBatch;
  /** Wo der Schweif eines Geschosses zuletzt gezeichnet wurde. */
  private readonly trails = new WeakMap<object, { x: number; y: number; z: number }>();
  private readonly debrisBatch: InstanceBatch;
  /** Fallende Bomben und Raketen der Superwaffen. */
  private readonly bombBatch: InstanceBatch;
  private readonly gliderWings: InstanceBatch;
  private readonly scorchMarks: THREE.InstancedMesh;
  private scorchIndex = 0;
  private readonly craters: { x: number; z: number; radius: number; turn: number; age: number }[] = [];
  private readonly craterBatch: InstanceBatch;
  private world: World | null = null;
  private readonly tracers: Tracer[] = [];
  /** Fliegende Leuchtspurgeschosse der Schnellfeuerkanonen. */
  private readonly streaks: { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number }[] = [];
  private readonly beams: Beams;
  private readonly debris: Debris[] = [];
  private readonly blasts: DelayedBlast[] = [];
  private readonly waves: DelayedWave[] = [];
  private readonly glows: GroundGlow[] = [];
  /** Brennende Täuschkörper in der Luft. */
  private readonly burning: { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number }[] = [];
  private readonly glowBatch: InstanceBatch;
  private readonly firelight = new Firelight();
  private readonly droneBatch: InstanceBatch;
  private readonly doomsday: Doomsday;
  /** Raketen der Flugabwehr, die knapp vorbeigehen. */
  readonly flak = new Flak();

  constructor(
    scene: THREE.Scene,
    blastTexture: THREE.Texture,
    groundColor: THREE.Texture,
    private readonly look: { x: number; z: number },
    private readonly onExplosion: ExplosionListener,
  ) {
    this.fireballs = new Blasts(scene, blastTexture);
    this.smoke = new Particles(scene, 2400, THREE.NormalBlending, true);
    this.fire = new Particles(scene, 1400, THREE.AdditiveBlending, false);
    this.flames = new Flames(scene);
    this.ribbons = new Trails(scene);
    this.fountains = new Fountains(scene);
    this.doomsday = new Doomsday(scene, this.smoke, this.fire, (x, z, size, life) => this.glow(x, z, size, life));
    this.droneBatch = new InstanceBatch(scene, droneShape(), new THREE.MeshStandardMaterial({ color: '#4b4a42', roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide }), { castShadow: true }, 16, 64);
    this.beams = new Beams(scene);
    this.tracerBatch = new InstanceBatch(
      scene,
      new THREE.BoxGeometry(0.06, 0.06, 1),
      new THREE.MeshBasicMaterial({
        color: '#ffd27a', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false,
      }),
      {}, 160, 160,
    );
    // Glühendes Geschoss: weit heller als Weiß, damit es leuchtet
    this.projectileBatch = new InstanceBatch(
      scene,
      new THREE.CylinderGeometry(0.05, 0.13, 1, 6).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.6, 1.5), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
      {}, 160, 160,
    );
    this.rocketBatch = new InstanceBatch(
      scene, rocketShape(),
      new THREE.MeshStandardMaterial({ color: '#c9c6ba', roughness: 0.5, metalness: 0.25 }),
      { castShadow: true }, 32, 160,
    );
    this.shellBatch = new InstanceBatch(
      scene, bombShape().scale(0.62, 0.62, 0.7),
      new THREE.MeshStandardMaterial({ color: '#4a463a', roughness: 0.6, metalness: 0.4 }),
      { castShadow: true }, 16, 64,
    );
    this.debrisBatch = new InstanceBatch(
      scene,
      shard(),
      new THREE.MeshStandardMaterial({ color: '#2c2723', roughness: 0.85, flatShading: true }),
      {}, 120, 120,
    );
    this.gliderWings = new InstanceBatch(scene, new THREE.BoxGeometry(2.1, 0.035, 0.26), new THREE.MeshStandardMaterial({ color: '#8f9699', roughness: 0.5, metalness: 0.35 }), { castShadow: true }, 16);
    this.bombBatch = new InstanceBatch(
      scene,
      bombShape(),
      new THREE.MeshStandardMaterial({ color: '#4d5148', roughness: 0.55, metalness: 0.3 }),
      { castShadow: true }, 32, 200,
    );
    this.glowBatch = new InstanceBatch(
      scene,
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: glowTexture(), color: '#ffb45a', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false,
        polygonOffset: true, polygonOffsetFactor: -4,
      }),
      { renderOrder: 3 }, 32, 64,
    );
    this.craterBatch = new InstanceBatch(scene, craterShape(), withFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), undefined, {
      // Echte Erde vom Boden der Karte, zum Rand hin läuft sie aus
      key: 'krater',
      patch: (shader) => {
        shader.uniforms.groundColor = { value: groundColor };
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nprecision highp sampler2DArray;\nuniform sampler2DArray groundColor;')
          .replace('#include <color_fragment>', 'vec4 soil = texture(groundColor, vec3(vWorldXZ * .21, 1.));\n  diffuseColor.rgb = soil.rgb * vColor.rgb;\n  diffuseColor.a = smoothstep(.0, .55, vColor.a + (soil.a - .5) * .7 * step(vColor.a, .98));');
      },
    }), { receiveShadow: true, renderOrder: 1 }, 32);
    this.scorchMarks = createInstances(
      scene,
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: scorchTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
      }),
      MAX_SCORCH,
      { renderOrder: 1 },
    );
    this.clear();
  }

  clear(): void {
    this.craters.length = this.flak.flying.length = 0;
    this.doomsday.clear();
    this.fireballs.clear();
    this.firelight.clear();
    this.flames.clear();
    this.ribbons.clear();
    this.fountains.clear();
    this.soil.set(FOUNTAINS.soil[MAP.climate] ?? FOUNTAINS.soil.mild!);
    this.smoke.clear();
    this.fire.clear();
    this.beams.clear();
    this.tracers.length = this.streaks.length = this.debris.length = this.blasts.length = this.waves.length = this.glows.length = this.burning.length = this.columns.length = 0;
    this.shake = 0;
    for (let i = 0; i < MAX_SCORCH; i++) this.scorchMarks.setMatrixAt(i, HIDDEN);
    this.scorchMarks.instanceMatrix.needsUpdate = true;
  }

  /** Trichter mit aufgeworfenem Wall. Auf Straßen, unter Gebäuden und dicht an einem anderen entsteht keiner. */
  private crater(x: number, z: number, radius: number): void {
    if (ROAD_CELLS[cellAt(x, z)] || ROCK_CELLS[cellAt(x, z)] || this.world?.occupied[cellAt(x, z)]) return;
    const near = this.craters.find((c) => Math.hypot(c.x - x, c.z - z) < Math.max(c.radius, radius) * 0.8);
    if (near) {
      near.radius = Math.max(near.radius, radius);
      near.age = 0;
      return;
    }
    if (this.craters.length >= CRATERS.most) this.craters.shift();
    this.craters.push({ x, z, radius, turn: rnd() * TAU, age: 0 });
  }

  private drawCraters(dt: number): void {
    this.craterBatch.begin();
    for (const c of this.craters) {
      c.age += dt;
      // Zum Schluss sinkt der Wall langsam ein
      const left = Math.min(1, (CRATERS.seconds - c.age) / 12);
      if (left > 0) this.craterBatch.push(pose(c.x, heightAt(c.x, c.z) + 0.03, c.z, c.radius, c.radius * 0.62 * left * Math.min(1, c.age * 6), c.radius, 0, c.turn));
    }
    this.craterBatch.end();
    if (this.craters[0] && this.craters[0].age > CRATERS.seconds) this.craters.shift();
  }

  /* ---------- Ereignisse der Simulation ---------- */

  handle(w: World, e: GameEvent): void {
    switch (e.type) {
      case 'shot':
        if (e.weapon === 'flame' && e.target.kind === 'unit') this.alight.set(e.target, ALIGHT);
        if (isVisibleAt(w, e.shooter.x, e.shooter.z)) {
          this.muzzleFlash(e);
          const strays = FLAK.strays[e.weapon];
          if (strays && isAirborne(e.target)) this.flak.launch(e, e.yaw, e.target, strays);
        }
        break;
      case 'critical':
        // Etwas Wichtiges getroffen: greller Blitz, Feuerball und Funkenregen
        if (!isVisibleAt(w, e.x, e.z)) break;
        this.explode(e.x, e.y, e.z, 1.35, 'feuerball');
        break;
      case 'impact':
        if (!isVisibleAt(w, e.x, e.z)) break;
        // Je größer das Kaliber, desto größer der Einschlag
        const calibre = Math.sqrt(e.damage / CALIBRE);
        if (e.weapon === 'artillery') {
          this.explode(e.x, e.y, e.z, 1.35 * calibre, 'granate');
          this.dirtFountain(e.x, e.z, calibre);
          this.scorch(e.x, e.z, 4 * calibre);
        } else if (e.weapon === 'salvo') {
          this.explode(e.x, e.y, e.z, 0.95, rnd() < 0.5 ? 'granate' : 'feuerball', true);
          this.dirtFountain(e.x, e.z, 0.6);
          this.scorch(e.x, e.z, 2.8);
        } else if (e.weapon === 'mortar') {
          this.explode(e.x, e.y, e.z, 0.8, 'granate', true);
          this.dirtFountain(e.x, e.z, 0.7);
          this.scorch(e.x, e.z, 2.4);
        } else if (e.weapon === 'ballistic') {
          this.explode(e.x, e.y, e.z, 2.3, 'pilz');
          for (let i = 0; i < 5; i++) this.blasts.push({ x: e.x + mid() * 8, y: e.y, z: e.z + mid() * 8, size: 0.9 + rnd() * 0.5, delay: 0.05 + i * 0.05, small: true, kind: i % 2 ? 'oelbrand' : 'granate' });
          this.dirtFountain(e.x, e.z, 2.2);
          this.scorch(e.x, e.z, 11);
        } else if (e.damage > HEAVY_MISSILE) {
          this.explode(e.x, e.y, e.z, 1.9, 'feuerball');
          this.blasts.push({ x: e.x + mid() * 2, y: e.y + 0.6, z: e.z + mid() * 2, size: 1.2, delay: 0.07, small: true, kind: 'oelbrand' });
          this.dirtFountain(e.x, e.z, 1.6);
          this.scorch(e.x, e.z, 6);
        } else if (e.weapon === 'flak') {
          this.airBurst(e.x, e.y, e.z, 1.5, true);
          // Dazu weitere Wolken ringsum, bis der Himmel voll davon ist
          const { around, reach } = FLAK.sky;
          for (let i = 0; i < around * this.flak.share && this.smoke.room > 0.25; i++) this.airBurst(e.x + mid() * 2 * reach, Math.max(6, e.y + mid() * 9), e.z + mid() * 2 * reach, 0.85 + rnd() * 0.55, true);
          if (rnd() < 0.5) this.onExplosion(e.x, e.z, 0.3, true);
        } else if (e.weapon === 'torpedo') {
          // Unter dem Kiel: Eine Wassersäule reißt hoch, darin der Feuerball
          this.splashdown(e.x, e.z, 2);
          this.explode(e.x, e.y + 0.8, e.z, 1.25, 'granate');
          this.shockwave(e.x, e.z, 8);
        } else if (e.weapon === 'sam') this.explode(e.x, e.y, e.z, 0.85, 'feuerball');
        else if (e.weapon === 'rocket' || e.weapon === 'missile') {
          this.explode(e.x, e.y, e.z, 0.6, 'feuerball', true);
          if (e.y < 5) {
            this.dirtFountain(e.x, e.z, 0.45 + rnd() * 0.25);
            this.scorch(e.x, e.z, 2.4);
          }
        }
        else {
          this.explode(e.x, e.y, e.z, 0.72 * calibre, 'granate', true);
          if (isWaterAt(e.x, e.z)) this.dirtFountain(e.x, e.z, 0.6 * calibre);
        }
        break;
      case 'missileDown':
        if (e.down) this.skyHit(e.x, e.y, e.z, e.size);
        else this.airBurst(e.x, e.y, e.z, 1.3);
        break;
      case 'skyFire': {
        if (!isVisibleAt(w, e.x, e.z)) break;
        // Leuchtspur nach oben: Ein Feuerstoß fächert um das Ziel, darüber hinaus fliegt er weiter
        for (let i = 0; i < 4 && this.tracers.length < 160; i++) {
          const past = e.hit && i === 0 ? 1 : 1.15 + rnd() * 0.3;
          const wide = e.hit ? 0.8 : 2.6;
          this.tracers.push({ x: e.x, y: e.y, z: e.z, tx: e.x + (e.to.x + mid() * wide - e.x) * past, ty: e.y + (e.to.y + mid() * wide - e.y) * past, tz: e.z + (e.to.z + mid() * wide - e.z) * past, life: 0.07 + i * 0.03 });
        }
        break;
      }
      case 'jettison':
        if (isVisibleAt(w, e.unit.x, e.unit.z)) this.explode(e.unit.x, e.unit.y, e.unit.z, 0.7, 'feuerball', true);
        break;
      case 'interceptorMiss':
        this.airBurst(e.x, e.y, e.z, 1.1);
        break;
      case 'interceptorLaunch':
        if (isVisibleAt(w, e.x, e.z)) this.launchPuff(e.x, e.y, e.z, e.size);
        break;
      case 'storm':
        if (isVisibleAt(w, e.house.x, e.house.z)) this.storming(e.house, e.unit, e.what);
        break;
      case 'smoke':
        if (isVisibleAt(w, e.x, e.z)) this.smokeVolley(e.unit, e.x, e.z);
        break;
      case 'bombHit':
        if (isVisibleAt(w, e.x, e.z) || e.kind === 'taktik') this.bombHit(e.kind, e.x, e.z, e.radius);
        break;
      case 'emp':
        if (isVisibleAt(w, e.x, e.z)) this.pulse(e.x, e.z, e.radius);
        break;
      case 'superLaunch': {
        const centre = w.buildings.find((b) => b.team === e.team && b.type === 'waffe');
        if (centre && isVisibleAt(w, centre.x, centre.z)) this.launchPlume(centre);
        break;
      }
      case 'boost':
        if (isVisibleAt(w, e.x, e.z)) this.dome(e.x, e.z, e.radius, e.power);
        break;
      case 'flare':
        if (!e.dodge && isVisibleAt(w, e.unit.x, e.unit.z)) this.flares(e.unit);
        break;
      case 'intercepted':
        if (!isVisibleAt(w, e.x, e.z)) break;
        if (e.weapon === 'torpedo') this.splashdown(e.x, e.z, 1.1);
        else {
          // Leuchtspur vom Schiff, die Rakete zerplatzt in der Luft
          for (let i = 0; i < 5; i++) this.beams.add('laser', e.ship.x + mid() * 2, e.ship.y + 3, e.ship.z + mid() * 2, e.x + mid() * 1.5, e.y + mid(), e.z + mid() * 1.5);
          this.airBurst(e.x, e.y, e.z, 0.9);
          this.explode(e.x, e.y, e.z, 0.6, 'feuerball', true);
        }
        break;
      case 'damaged':
        if (isVisibleAt(w, e.building.x, e.building.z)) this.breach(e.building, e.stage);
        break;
      case 'killed':
        if (isVisibleAt(w, e.entity.x, e.entity.z)) this.death(e.entity);
        break;
    }
  }

  private bombHit(kind: BombKind, x: number, z: number, radius: number): void {
    const y = heightAt(x, z) + 0.3;
    if (kind === 'einschlag') {
      this.impact(x, y, z);
      return;
    }
    if (kind === 'hyper') {
      // Kaum zu sehen, dann schlägt es ein: weißer Blitz, Glutfächer, Druckwelle
      this.fire.add(x, y + 1.5, z, 0, 0, 0, 0.22, 26, 12, [1, 0.97, 0.9, 1]);
      this.explode(x, y, z, 2.7, 'pilz');
      for (let i = 0; i < 5; i++) this.blasts.push({ x: x + mid() * 9, y, z: z + mid() * 9, size: 1.1 + rnd() * 0.6, delay: 0.05 + i * 0.05, small: true, kind: i % 2 ? 'oelbrand' : 'feuerball' });
      this.waves.push({ x, z, reach: 17, delay: 0 }, { x, z, reach: 26, delay: 0.14 });
      this.dirtFountain(x, z, 2.4);
      this.scorch(x, z, 13);
      this.shake += 0.5 * Math.max(0.15, 1 - Math.hypot(x - this.look.x, z - this.look.z) / 70);
      return;
    }
    if (kind === 'rakete') {
      this.explode(x, y, z, 1.55, rnd() < 0.55 ? 'granate' : 'feuerball');
      this.scorch(x, z, 4.6);
      this.dirtFountain(x, z, 1);
      return;
    }
    if (kind === 'marsch') {
      this.explode(x, y, z, 2.3, 'pilz');
      for (let i = 0; i < 4; i++) this.blasts.push({ x: x + mid() * 7, y, z: z + mid() * 7, size: 1 + rnd() * 0.5, delay: 0.06 + i * 0.06, small: true, kind: i % 2 ? 'oelbrand' : 'granate' });
      this.waves.push({ x, z, reach: 15, delay: 0 });
      this.dirtFountain(x, z, 2);
      this.scorch(x, z, 9);
      this.crater(x, z, 3.2);
      return;
    }
    if (kind === 'atom') {
      this.nuke(x, y, z);
      return;
    }
    if (kind === 'taktik') {
      this.nuke(x, y, z, radius / 33);
      return;
    }
    if (kind === 'orbital') {
      // Strahl senkrecht aus dem All
      this.beams.add('railgun', x + 6, y + 60, z - 14, x, y, z);
      this.fire.add(x, y + 1, z, 0, 0, 0, 0.35, 9, 3, [0.7, 0.9, 1, 1]);
      this.explode(x, y, z, 1.25, rnd() < 0.5 ? 'granate' : 'oelbrand');
      this.scorch(x, z, 4.5);
      return;
    }
    if (kind === 'strahl') {
      this.scorch(x, z, 6 + rnd() * 2);
      if (rnd() < 0.3) this.explode(x + mid() * 3, y, z + mid() * 3, 1.1, rnd() < 0.5 ? 'granate' : 'oelbrand', true);
      this.sparks(x, y, z, 6);
      return;
    }
    if (kind === 'napalm') {
      // Rollende Feuerwalze: ein Ball am Boden, zwei quellen seitlich heraus, brennende Klumpen fliegen im Bogen davon
      this.explode(x, y, z, 1.5, 'oelbrand', true);
      for (let i = 0; i < 3; i++) {
        const a = rnd() * TAU;
        this.blasts.push({ x: x + Math.cos(a) * (2 + rnd() * 2.4), y: y + 0.2 + rnd() * 0.8, z: z + Math.sin(a) * (2 + rnd() * 2.4), size: 0.75 + rnd() * 0.45, delay: 0.07 + i * 0.1 + rnd() * 0.06, small: true, kind: i % 3 === 2 ? 'oelbrand' : 'feuerball' });
      }
      for (let i = 0; i < 7 && this.burning.length < 90; i++) {
        const a = rnd() * TAU;
        const v = 5 + rnd() * 7;
        this.burning.push({ x, y: y + 1, z, vx: Math.cos(a) * v, vy: 7 + rnd() * 6, vz: Math.sin(a) * v, life: 0.9 + rnd() * 0.6 });
      }
      this.scorch(x, z, 7);
      return;
    }
    if (kind === 'gift') {
      this.explode(x, y, z, 1.9, 'granate');
      this.scorch(x, z, 7);
      this.shockwave(x, z, 10);
      for (let i = 0; i < 34; i++) {
        const a = rnd() * TAU;
        const v = 3 + rnd() * 9;
        this.smoke.add(x, y + 1 + rnd() * 2, z, Math.cos(a) * v, 1 + rnd() * 3, Math.sin(a) * v, 2.6 + rnd() * 2, 2, 6.5, [0.5, 0.66, 0.18, 0.5]);
      }
      return;
    }
    if (kind === 'drohne') {
      this.explode(x, y, z, 1.15, rnd() < 0.5 ? 'granate' : 'feuerball');
      this.scorch(x, z, 3.6);
      return;
    }
    // Viele kleine Bomben: jede ein kurzer Feuerball mit hoher Erdfontäne, nur ab und zu quillt eine größer auf
    const large = rnd() < 0.16;
    this.explode(x, y, z, large ? 1.7 : 0.85 + rnd() * 0.3, large ? 'pilz' : rnd() < 0.6 ? 'granate' : 'feuerball', !large);
    this.dirtFountain(x, z, 0.75 + rnd() * 0.55);
    this.scorch(x, z, large ? 5.5 : 3.4);
    if (large) this.shockwave(x, z, 9);
  }

  /** Schutzschirm (blau) oder Sturmbefehl (rot): Ein Ring läuft nach außen, Funken steigen auf. */
  private dome(x: number, z: number, radius: number, kind: 'schild' | 'sturm'): void {
    const color: Rgba = kind === 'schild' ? [0.35, 0.75, 1, 0.9] : [1, 0.42, 0.2, 0.9];
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * TAU;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      this.fire.add(x + c * 1.5, heightAt(x, z) + 0.5, z + s * 1.5, c * radius * 1.5, 0.2, s * radius * 1.5, 0.65, 1.5, 0.7, color);
    }
    this.glow(x, z, radius * 1.6, 0.5);
  }

  /** Der große Einschlag: Lichtblitz, Feuerwand, mehrere Druckwellen und ein verbrannter Krater. */
  private impact(x: number, y: number, z: number): void {
    this.fire.add(x, y + 2, z, 0, 0, 0, 0.4, 80, 40, [1, 0.95, 0.85, 1]);
    this.glow(x, z, 38, 0.5);
    this.explode(x, y, z, 4.6, 'pilz');
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * TAU * 2 + rnd() * 0.3;
      const r = i % 3 === 0 ? 6 + rnd() * 3 : i % 3 === 1 ? 12 + rnd() * 4 : 18 + rnd() * 5;
      const kind = (['oelbrand', 'feuerball', 'pilz', 'granate'] as const)[i % 4]!;
      this.blasts.push({ x: x + Math.cos(a) * r, y, z: z + Math.sin(a) * r, size: 1.5 + rnd() * 1.1, delay: 0.06 + r * 0.028 + rnd() * 0.1, small: false, kind });
    }
    for (const [reach, delay] of [[18, 0], [30, 0.12], [42, 0.3]] as const) this.waves.push({ x, z, reach, delay });
    this.dirtFountain(x, z, 4);
    for (const size of [48, 34, 20]) this.scorch(x, z, size);
    this.shake += 1.2 * Math.max(0.25, 1 - Math.hypot(x - this.look.x, z - this.look.z) / 90);
  }

  /** Atombombe: Blitz, der alles überstrahlt, Feuerball, mehrere Druckwellen, danach steigt die Pilzwolke auf. */
  private nuke(x: number, y: number, z: number, size = 1): void {
    // Zur Kamera gerückt, sonst schneidet der Boden den Blitz ab
    this.fire.add(x, y + 38, z + 25, 0, 0, 0, 0.55, 90 * size, 60 * size, [1, 0.97, 0.9, 1]);
    this.fire.add(x, y + 20, z + 12, 0, 0, 0, 1.4, 34 * size, 20 * size, [1, 0.72, 0.36, 1]);
    this.glow(x, z, 90 * size, 1.4);
    this.doomsday.nuke(x, y, z, size);
    for (let i = 0; i < 34 * size; i++) {
      const a = rnd() * TAU;
      const r = 5 + Math.sqrt(rnd()) * 26 * size;
      this.blasts.push({ x: x + Math.cos(a) * r, y, z: z + Math.sin(a) * r, size: 1.3 + rnd() * 1.1, delay: 0.1 + r * 0.03 + rnd() * 0.15, small: i % 3 === 0, kind: (['oelbrand', 'feuerball', 'granate'] as const)[i % 3]! });
    }
    for (const [reach, delay] of [[22, 0], [38, 0.14], [56, 0.32], [40, 0.9]] as const) this.waves.push({ x, z, reach: reach * size, delay });
    for (const burnt of [66, 50, 34, 20]) this.scorch(x, z, burnt * size);
    this.shake += 2 * Math.max(0.35, 1 - Math.hypot(x - this.look.x, z - this.look.z) / 120);
  }

  /** Störimpuls: blauer Ring, der nach außen läuft, und überspringende Funken. */
  private pulse(x: number, z: number, radius: number): void {
    this.fire.add(x, 2, z, 0, 0, 0, 0.3, radius * 1.6, radius * 2.6, [0.35, 0.7, 1, 0.8]);
    const n = Math.round(radius * 9);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const v = radius * (1.6 + rnd() * 0.25);
      this.fire.add(x, heightAt(x, z) + 0.6, z, Math.cos(a) * v, 0.6, Math.sin(a) * v, 0.6, 1.1, 1.9, [0.3, 0.65, 1, 0.85]);
    }
    for (let i = 0; i < radius * 6; i++) {
      const a = rnd() * TAU;
      const r = Math.sqrt(rnd()) * radius;
      this.electric(x + Math.cos(a) * r, 0.6 + rnd() * 2, z + Math.sin(a) * r);
    }
    this.shake += 0.12;
  }

  private electric(x: number, y: number, z: number): void {
    this.fire.add(x, y, z, mid() * 5, 1 + rnd() * 3, mid() * 5, 0.25 + rnd() * 0.3, 0.3, 0.1, [0.5, 0.8, 1, 1], { sprite: SPRITE.soft });
  }

  /** Start aus der Waffenzentrale: Feuerstrahl und Qualmsäule über dem Schacht. */
  private launchPlume(b: Building): void {
    const [x, z] = onSite(b, 0.95, 0.35);
    for (let i = 0; i < 46; i++) {
      const v = 6 + rnd() * 26;
      this.smoke.add(x + mid(), b.y + 2, z + mid(), mid() * 2, v, mid() * 2, 1.8 + rnd() * 1.6, 1, 4.5, [0.86, 0.82, 0.76, 0.5]);
      this.fire.add(x, b.y + 2, z, mid() * 1.5, v * 1.3, mid() * 1.5, 0.5 + rnd() * 0.5, 1.8, 0.5, [1, 0.7, 0.3, 0.9]);
    }
    this.shockwave(x, z, 9);
    this.glow(x, z, 30, 0.9);
    this.shake += 0.3 * Math.max(0, 1 - Math.hypot(x - this.look.x, z - this.look.z) / 45);
  }

  private muzzleFlash(e: Extract<GameEvent, { type: 'shot' }>): void {
    const { x, y, z, target: t } = e;
    if (e.weapon === 'sniper') {
      // Ein einzelner heller Strich mit dünner Rauchspur
      const ty = aimHeight(t);
      if (this.tracers.length < 160) this.tracers.push({ x, y, z, tx: t.x, ty, tz: t.z, life: 0.12 });
      this.fire.add(x, y, z, 0, 0, 0, 0.08, 2, 1.2, FLASH, { sprite: SPRITE.flash });
      const way = Math.hypot(t.x - x, t.z - z);
      for (let i = 0; i < Math.min(14, way / 1.4); i++) {
        const k = i / Math.min(14, way / 1.4);
        this.smoke.add(lerp(x, t.x, k), lerp(y, ty, k), lerp(z, t.z, k), mid() * 0.2, 0.2, mid() * 0.2, 0.7, 0.12, 0.4, [0.86, 0.85, 0.82, 0.3]);
      }
      return;
    }
    if (e.weapon === 'laser') {
      this.laserBeam(x, y, z, t);
      return;
    }
    if (e.weapon === 'railgun') {
      this.railShot(x, y, z, e.yaw, t);
      return;
    }
    if (e.weapon === 'mortar') {
      this.fire.add(x, y + 0.3, z, 0, 5, 0, 0.12, 1.5, 0.6, [1, 0.72, 0.35, 1], { sprite: SPRITE.flash });
      for (let i = 0; i < 6; i++) this.smoke.add(x, y + 0.2, z, mid() * 1.6, 2.5 + rnd() * 4, mid() * 1.6, 0.8 + rnd() * 0.5, 0.35, 1.5, [0.84, 0.81, 0.76, 0.42]);
      this.glow(x, z, 5, 0.09);
      return;
    }
    if (e.weapon === 'mg' || e.weapon === 'gatling') {
      const ty = aimHeight(t);
      const air = isAirborne(t);
      if (air) {
        // Die Garbe streut und zieht am Flugzeug vorbei, dazwischen zerplatzen Sprenggranaten
        const { share, spread, from, past } = FLAK.burst;
        const wide = (): number => mid() * 2 * spread;
        const [sx, sy, sz] = [wide(), wide() * 0.6, wide()];
        if (rnd() < 0.35 && this.tracers.length < 160) this.tracers.push({ x, y, z, tx: x + (t.x + sx * 0.6 - x) * past, ty: y + (ty + sy * 0.6 - y) * past, tz: z + (t.z + sz * 0.6 - z) * past, life: 0.06 });
        this.stream(x, y, z, t);
        if (rnd() < share * this.flak.share && Math.hypot(sx, sy, sz) > from) this.airBurst(t.x + sx, Math.max(3, ty + sy), t.z + sz, 0.55);
      } else if (this.tracers.length < 160) this.tracers.push({ x, y, z, tx: t.x + mid(), ty, tz: t.z + mid(), life: 0.07 });
      this.fire.add(x, y, z, 0, 0, 0, 0.07, 1.5, 0.9, FLASH, { sprite: SPRITE.flash });
      this.glow(x, z, 3, 0.06);
      const [hx, hz] = [t.x + mid() * 1.4, t.z + mid() * 1.4];
      if (t.kind === 'unit' && t.def.armor !== 'infantry' && rnd() < 0.7) this.sparks(hx, ty, hz, 2);
      else if (t.y < 2 && rnd() < 0.6) this.smoke.add(hx, heightAt(hx, hz) + 0.2, hz, mid(), 2.2 + rnd(), mid(), 0.45, 0.2, 0.95, [0.78, 0.62, 0.44, 0.5]);
      return;
    }
    const sin = Math.sin(e.yaw);
    const cos = Math.cos(e.yaw);
    if (e.weapon === 'flak') {
      // Feuerstoß schräg nach oben, darüber steht heller Pulverdampf
      const rise = 0.75;
      this.fire.add(x, y, z, 0, 0, 0, 0.1, 5.2, 2.8, [1, 0.85, 0.5, 1], { sprite: SPRITE.flash });
      for (let i = 0; i < 3; i++) this.fire.add(x + sin * i * 0.3, y + rise * i * 0.3, z + cos * i * 0.3, sin * (6 + i * 6), rise * (6 + i * 6), cos * (6 + i * 6), 0.15, 2.4 - i * 0.3, 0.8, [1, 0.6, 0.22, 1]);
      for (let i = 0; i < 2; i++) this.smoke.add(x, y, z, sin * 4 * rnd() + mid(), rise * 5 * rnd() + 0.5, cos * 4 * rnd() + mid(), 1.1 + rnd() * 0.7, 0.5, 2.2, [0.82, 0.76, 0.66, 0.34]);
      this.glow(x, z, 11, 0.09);
      return;
    }
    if (e.weapon === 'flame') {
      this.flameJet(x, y, z, sin, cos, Math.hypot(t.x - x, t.z - z));
      return;
    }
    if (e.shooter.kind === 'unit' && e.shooter.def.armor === 'ship' && (e.weapon === 'cannon' || e.weapon === 'artillery')) {
      this.navalBlast(x, y, z, sin, cos, e.weapon === 'artillery' ? 1.7 : 0.8);
      return;
    }
    if (e.weapon === 'cannon' || e.weapon === 'artillery' || e.weapon === 'tower') {
      this.cannonBlast(x, y, z, sin, cos);
      return;
    }
    if (e.weapon === 'ballistic') {
      // Schwere Rakete hebt ab: Qualm quillt unter dem Fahrzeug hervor
      for (let i = 0; i < 40; i++) {
        const a = rnd() * TAU;
        const v = 4 + rnd() * 9;
        this.smoke.add(x - sin * 2.5, 0.7 + rnd(), z - cos * 2.5, Math.cos(a) * v, 0.6 + rnd() * 1.6, Math.sin(a) * v, 1.8 + rnd() * 1.4, 1.2, 4.6, [0.86, 0.82, 0.75, 0.5]);
      }
      this.glow(x, z, 20, 0.6);
      this.shake += 0.12 * Math.max(0, 1 - Math.hypot(x - this.look.x, z - this.look.z) / 45);
    }
    // Raketenstart: Feuer und Qualm schlagen nach hinten heraus
    for (let i = 0; i < 7; i++) {
      const v = 5 + rnd() * 9;
      this.smoke.add(x - sin * 0.6, y, z - cos * 0.6, -sin * v + mid() * 2, mid() * 1.5, -cos * v + mid() * 2, 0.7 + rnd() * 0.6, 0.45, 2.1, [0.84, 0.81, 0.76, 0.42]);
      if (i < 4) this.fire.add(x - sin * 0.5, y, z - cos * 0.5, -sin * v, 0, -cos * v, 0.11, 1.1, 0.3, [1, 0.7, 0.32, 0.95]);
    }
    this.fire.add(x, y, z, 0, 0, 0, 0.07, 2.1, 1.2, [1, 0.8, 0.45, 1], { sprite: SPRITE.flash });
    this.glow(x, z, 7, 0.1);
    for (let i = 0; i < 2; i++) {
      this.fire.add(x, y, z, sin * 6 * rnd(), rnd(), cos * 6 * rnd(), 0.12, 1.4, 0.6, [1, 0.7, 0.25, 0.9]);
      this.smoke.add(x, y, z, sin * 3 * rnd(), 1 + rnd(), cos * 3 * rnd(), 0.7, 0.7, 2, [0.8, 0.74, 0.66, 0.35]);
    }
  }

  /** Leuchtspurgarbe: einzelne Funken fliegen zum Ziel. Weil das Rohr mitwandert, biegt sich die Garbe wie auf echten Aufnahmen. */
  private stream(x: number, y: number, z: number, t: Entity): void {
    const { count, speed, spread, life, most } = FLAK.stream;
    const [dx, dy, dz] = [t.x - x, aimHeight(t) - y, t.z - z];
    const l = Math.hypot(dx, dy, dz) || 1;
    for (let i = 0; i < count && this.streaks.length < most; i++) {
      const v = speed * (0.92 + rnd() * 0.16);
      const wild = (): number => mid() * 2 * spread;
      const head = rnd() * 0.05;
      const [vx, vy, vz] = [(dx / l + wild()) * v, (dy / l + wild()) * v, (dz / l + wild()) * v];
      this.streaks.push({ x: x + vx * head, y: y + vy * head, z: z + vz * head, vx, vy, vz, life: life * (0.7 + rnd() * 0.5) });
    }
  }

  /** Sprengwolke in der Luft: Blitz, Funken und ein dunkler Ballen. `lasting`: Er bleibt lange am Himmel stehen. */
  private airBurst(x: number, y: number, z: number, size: number, lasting = false): void {
    this.fire.add(x, y, z, 0, 0, 0, 0.09, 4.6 * size, 2.2 * size, [1, 0.86, 0.55, 1], { sprite: SPRITE.flash });
    this.fire.add(x, y, z, 0, 0, 0, 0.2, 2 * size, 3 * size, [1, 0.5, 0.18, 0.9]);
    this.sparks(x, y, z, Math.round(5 * size));
    const stay = lasting ? 2.6 : 1;
    for (let i = 0; i < (lasting ? 3 : size > 0.8 ? 5 : 2); i++) {
      const tone = lasting ? 0.045 + rnd() * 0.05 : 0.1 + rnd() * 0.1;
      this.smoke.add(x + mid() * size, y + mid() * size, z + mid() * size, (mid() * 2.4 * size) / stay, (0.1 + mid()) / stay, (mid() * 2.4 * size) / stay, (1.5 + rnd() * 1.2) * stay, 0.8 * size, (lasting ? 2.1 : 2.7) * size, [tone, tone, tone * 0.96, lasting ? 0.92 : 0.62]);
    }
  }

  /** Fehlschüsse der Flugabwehr: fliegen mit Schweif, zerplatzen neben dem Flugzeug. */
  private drawFlak(w: World, dt: number): void {
    this.flak.step(dt, (s) => {
      if (!isVisibleAt(w, s.x, s.z)) return;
      this.airBurst(s.x, s.y, s.z, 1.15);
      this.explode(s.x, s.y, s.z, 0.42, 'feuerball', true);
    }, (s) => {
      for (let i = 0; i < 4; i++) this.smoke.add(s.x, s.y, s.z, -s.dx * 7 * rnd() + mid() * 2, mid(), -s.dz * 7 * rnd() + mid() * 2, 0.8 + rnd() * 0.5, 0.4, 1.8, [0.84, 0.81, 0.76, 0.4]);
      this.fire.add(s.x, s.y, s.z, 0, 0, 0, 0.08, 1.9, 1, [1, 0.8, 0.45, 1], { sprite: SPRITE.flash });
    });
    for (const s of this.flak.flying) {
      if (s.delay > 0 || !isVisibleAt(w, s.x, s.z)) continue;
      const flat = Math.hypot(s.dx, s.dz);
      this.rocketBatch.push(pose(s.x, s.y, s.z, 1.15, 1.15, 1.15, -Math.atan2(s.dy, flat), Math.atan2(s.dx, s.dz)));
      this.ribbons.extend(s, s.x, s.y, s.z, 0.7, TRAILS.life.rocket, [0.95, 0.93, 0.89, 0.7]);
      if (dt > 0) this.fire.add(s.x - s.dx * 0.9, s.y - s.dy * 0.9, s.z - s.dz * 0.9, mid(), 0, mid(), 0.07, 1.1, 0.35, [1, 0.66, 0.28, 1], { sprite: SPRITE.soft });
    }
  }

  /** Schiffsgeschütz: langer Feuerstoß aus jedem Rohr, dichter Pulverqualm, und der Druck drückt das Wasser neben dem Schiff platt. */
  private navalBlast(x: number, y: number, z: number, sin: number, cos: number, size: number): void {
    this.fire.add(x + sin * size, y, z + cos * size, 0, 0, 0, 0.1, 4.4 * size, 2.4 * size, [1, 0.9, 0.62, 1], { sprite: SPRITE.flash });
    for (let i = 0; i < 9; i++) {
      const v = (6 + i * 3.4) * size;
      this.fire.add(x + sin * i * 0.35 * size, y, z + cos * i * 0.35 * size, sin * v + mid() * 2, mid() * 1.2, cos * v + mid() * 2, 0.16 + rnd() * 0.12, (1.9 - i * 0.1) * size, 0.7 * size, [1, 0.62 + rnd() * 0.2, 0.22, 1]);
    }
    for (let i = 0; i < 12; i++) {
      const v = (3 + rnd() * 11) * size;
      const grey = 0.56 + rnd() * 0.22;
      this.smoke.add(x + sin * rnd() * 2, y + mid() * 0.4, z + cos * rnd() * 2, sin * v + mid() * 3, 0.5 + rnd() * 1.4, cos * v + mid() * 3, 1.5 + rnd() * 1.6, 0.8 * size, 3.6 * size, [grey, grey * 0.95, grey * 0.88, 0.5]);
    }
    // Gischt auf dem Wasser unter der Mündung
    for (let i = 0; i < 10; i++) {
      const [px, pz] = [x + sin * (1.5 + rnd() * 4) * size + mid() * 3, z + cos * (1.5 + rnd() * 4) * size + mid() * 3];
      this.smoke.add(px, SEA_LEVEL + 0.2, pz, sin * 3 + mid() * 3, 1.2 + rnd() * 1.8, cos * 3 + mid() * 3, 0.7 + rnd() * 0.5, 0.4, 1.9 * size, [0.9, 0.95, 0.98, 0.42]);
    }
    this.glow(x + sin * 2, z + cos * 2, 8 * size, 0.1);
    this.shake += 0.05 * size * Math.max(0, 1 - Math.hypot(x - this.look.x, z - this.look.z) / 45);
  }

  /** Ein Auto wird überrollt oder ein Mast umgeknickt. */
  crushed(x: number, y: number, z: number, car: boolean): void {
    this.sparks(x, y + 0.5, z, car ? 12 : 5);
    for (let i = 0; i < (car ? 7 : 3); i++) this.smoke.add(x + mid(), y + 0.3, z + mid(), mid() * 2, 0.8 + rnd(), mid() * 2, 0.9 + rnd() * 0.5, 0.5, 1.8, DUST);
    if (car) this.shake += 0.03;
  }

  setDaylight(color: string): void {
    this.smoke.setDaylight(new THREE.Color(color));
    this.ribbons.setDaylight(new THREE.Color(color));
    this.fountains.setDaylight(new THREE.Color(color));
  }

  /** Dampf aus der Katapultschiene und Nachbrenner beim Start vom Deck. */
  catapult(x: number, y: number, z: number, heading: number, dt: number): void {
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    this.afterburner(x - sin * 3.7, y + 1.1, z - cos * 3.7, dt);
    if (!chance(70, dt)) return;
    for (let i = 0; i < 3; i++) {
      const back = rnd() * 5;
      this.smoke.add(x - sin * back + mid() * 0.4, y, z - cos * back + mid() * 0.4, mid() * 0.8, 0.5 + rnd() * 0.7, mid() * 0.8, 1.6 + rnd(), 0.4, 2.4, [0.93, 0.95, 0.97, 0.5]);
    }
  }

  /** Jet auf dem Katapult: Nachbrenner wächst, der Strahlabweiser lenkt die Hitze nach oben, Dampf quillt aus der Schiene. */
  spoolUp(x: number, y: number, z: number, heading: number, power: number, dt: number): void {
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    if (power > 0.35) this.afterburner(x - sin * 3.7, y + 1.1, z - cos * 3.7, dt * power);
    if (!chance(30 + 40 * power, dt)) return;
    this.smoke.add(x - sin * 4.6 + mid() * 1.4, y + 0.6 + rnd(), z - cos * 4.6 + mid() * 1.4, mid() * 0.6 - sin * 0.8, 2.2 + rnd() * 1.6, mid() * 0.6 - cos * 0.8, 1.1 + rnd() * 0.5, 0.5, 2.1, [0.8, 0.79, 0.77, 0.24 * power]);
    this.smoke.add(x + sin * rnd() * 5, y, z + cos * rnd() * 5, mid() * 0.4, 0.5 + rnd() * 0.5, mid() * 0.4, 1.3 + rnd() * 0.6, 0.3, 1.5, [0.94, 0.96, 0.98, 0.42]);
  }

  /** Aufsetzen an Deck: kurze Wolken von den Reifen. */
  hookSmoke(x: number, y: number, z: number, heading: number, dt: number): void {
    if (!chance(46, dt)) return;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    for (const k of [-0.8, 0.8]) this.smoke.add(x - sin * 0.8 + cos * k, y, z - cos * 0.8 - sin * k, mid() * 0.5, 0.35, mid() * 0.5, 0.8 + rnd() * 0.4, 0.25, 1.1, [0.82, 0.82, 0.82, 0.34]);
  }

  /** Heulender Warnturm: Rundumlicht, zwei Suchscheinwerfer streichen über den Boden, Schallwellen gehen von den Trichtern aus. */
  siren(x: number, y: number, z: number, time: number, dt: number): void {
    const blink = Math.sin(time * 9) > 0 ? 1 : 0.35;
    if (chance(40, dt)) {
      const a = time * 8;
      this.fire.add(x + Math.sin(a) * 0.5, y, z + Math.cos(a) * 0.5, 0, 0, 0, 0.12, 3.6 * blink, 1.6, [1, 0.16, 0.1, 1]);
      for (const k of [0, Math.PI]) this.glow(x + Math.sin(a + k) * 8, z + Math.cos(a + k) * 8, 11, 0.07);
    }
    // Lichtkegel der Scheinwerfer: von der Kanzel schräg hinab, gegenläufig
    if (chance(45, dt)) for (const [k, pace] of [[0, 1.1], [2.4, -0.85]] as const) {
      const a = k + time * pace;
      const r = 13 + Math.sin(time * 0.9 + k) * 5;
      const [tx, tz] = [x + Math.sin(a) * r, z + Math.cos(a) * r];
      const ground = heightAt(tx, tz) + 0.4;
      for (let i = 1; i <= 9; i++) {
        const t = i / 9;
        this.fire.add(x + (tx - x) * t, y - 1 + (ground - y + 1) * t, z + (tz - z) * t, 0, 0, 0, 0.13, 0.7 + t * 2.3, 0.7 + t * 2.3, [1, 0.95, 0.78, 0.13]);
      }
      this.fire.add(tx, ground, tz, 0, 0, 0, 0.13, 4.6, 4.6, [1, 0.95, 0.78, 0.34]);
    }
    if (chance(4, dt)) for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU;
      this.fire.add(x + Math.cos(a) * 1.4, y - 2.6, z + Math.sin(a) * 1.4, Math.cos(a) * 15, 0, Math.sin(a) * 15, 0.6, 0.7, 0.3, [1, 0.4, 0.28, 0.42]);
    }
  }

  /** Rotorwind beim Landen: Staub läuft in einem Ring nach außen. */
  downwash(x: number, y: number, z: number, dt: number, strength = 1): void {
    if (!chance(34 * strength, dt)) return;
    const a = rnd() * 7;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    this.smoke.add(x + c * 2.6, y + 0.3, z + s * 2.6, c * 7, 0.4, s * 7, 0.9 + rnd() * 0.5, 0.8, 2.6, DUST);
  }

  /** Blinklicht: kurzer roter Blitz in festem Takt. `clock` verschiebt den Takt je Flugzeug. */
  strobe(x: number, y: number, z: number, clock: number, dt: number): void {
    if (clock % HELI.strobe >= dt) return;
    this.fire.add(x, y, z, 0, 0, 0, 0.14, 0.62, 0.4, [1, 0.24, 0.16, 0.95], { sprite: SPRITE.soft });
  }

  /** Kondensstreifen als stehendes Band. */
  contrail(owner: object, x: number, y: number, z: number, look: { size: number; life: number; tint: readonly [number, number, number, number] }): void {
    this.ribbons.extend(owner, x, y, z, look.size, look.life, look.tint, CONTRAIL.step);
  }

  /** Nachbrenner auf der Flucht: lange helle Flamme. */
  afterburner(x: number, y: number, z: number, dt: number): void {
    if (!chance(60, dt)) return;
    this.fire.add(x, y, z, 0, 0, 0, 0.16, 0.75, 0.15, [1, 0.62, 0.25, 1]);
    this.fire.add(x, y, z, 0, 0, 0, 0.3, 0.42, 0.05, [0.5, 0.65, 1, 0.8]);
  }

  /** Ein Baum schlägt auf: Staub und Blätter. */
  felled(x: number, y: number, z: number): void {
    for (let i = 0; i < 5; i++) this.smoke.add(x + mid() * 2, y + 0.4, z + mid() * 2, mid() * 2, 0.5 + rnd(), mid() * 2, 1 + rnd() * 0.6, 0.6, 1.9, DUST);
    for (let i = 0; i < 6; i++) this.smoke.add(x + mid() * 2.5, y + 1 + rnd() * 1.5, z + mid() * 2.5, mid() * 3, 1 + rnd(), mid() * 3, 1.3, 0.12, 0.16, LEAF);
  }

  /** Hochenergielaser: feiner grüner Strahl, der auf dem Ziel Funken schlägt. Jeder Schuss hält bis zum nächsten. */
  private laserBeam(x: number, y: number, z: number, t: Entity): void {
    const ty = aimHeight(t);
    this.beams.add('laser', x, y, z, t.x, ty, t.z);
    this.fire.add(x, y, z, 0, 0, 0, 0.11, 0.9, 0.7, [0.6, 1, 0.7, 1], { sprite: SPRITE.flash });
    this.fire.add(t.x + mid() * 0.3, ty, t.z + mid() * 0.3, 0, 0, 0, 0.12, 1.3, 0.6, [0.75, 1, 0.8, 1], { sprite: SPRITE.flash });
    if (rnd() < 0.6) this.sparks(t.x, ty, t.z, 2);
    if (rnd() < 0.3) this.smoke.add(t.x, ty, t.z, mid(), 1.2 + rnd(), mid(), 0.8, 0.2, 0.9, [0.4, 0.4, 0.4, 0.4]);
    this.glow(t.x, t.z, 3, 0.1);
  }

  /** Railgun: greller Strahl, Plasma an der Mündung, Ringe entlang der Bahn und ein Funkenschlag im Ziel. */
  private railShot(x: number, y: number, z: number, yaw: number, t: Entity): void {
    const ty = aimHeight(t);
    const way = Math.hypot(t.x - x, t.z - z);
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    this.beams.add('railgun', x, y, z, t.x, ty, t.z);
    for (let i = 0; i < Math.min(26, way * 0.8); i++) {
      const k = i / Math.min(26, way * 0.8);
      const [px, py, pz] = [lerp(x, t.x, k), lerp(y, ty, k), lerp(z, t.z, k)];
      this.smoke.add(px, py, pz, mid() * 0.6, 0.4 + rnd() * 0.4, mid() * 0.6, 0.9 + rnd() * 0.5, 0.2, 0.9, [0.72, 0.84, 0.95, 0.34]);
    }
    for (let i = 0; i < 22; i++) {
      const a = rnd() * TAU;
      const push = 6 + rnd() * 20;
      this.fire.add(x, y, z, sin * push + Math.cos(a) * 2.2, mid() * 3, cos * push + Math.sin(a) * 2.2, 0.14 + rnd() * 0.16, 0.7, 1.9, [1, 0.5 + rnd() * 0.25, 0.16, 0.85], { sprite: SPRITE.soft });
      // Seitlich verdrängte Luft neben den Schienen
      if (i % 2) this.smoke.add(x, y, z, sin * push * 0.4 + Math.cos(a) * 3, 0.6, cos * push * 0.4 + Math.sin(a) * 3, 0.8 + rnd() * 0.5, 0.5, 2.2, [0.8, 0.77, 0.72, 0.4]);
    }
    this.fire.add(x, y, z, 0, 0, 0, 0.07, 1.6, 2.6, [1, 0.92, 0.75, 1], { sprite: SPRITE.soft });
    this.fire.add(t.x, ty, t.z, 0, 0, 0, 0.1, 1.8, 2.4, [1, 0.9, 0.7, 1], { sprite: SPRITE.soft });
    this.sparks(t.x, ty, t.z, 26);
    this.explode(t.x, ty, t.z, 0.8, 'feuerball', true);
    this.glow(x, z, 12, 0.14);
    this.glow(t.x, t.z, 9, 0.16);
  }

  /** Feuerstrahl: aus zwei Düsen, wird nach vorn breiter, senkt sich und endet in Qualm. */
  private flameJet(x: number, y: number, z: number, sin: number, cos: number, distance: number): void {
    // Über den ganzen Weg verteilt, damit ein durchgehender Strahl entsteht: vorn an der Düse schmal und hell, am Ende breit.
    const reach = Math.max(3, distance);
    for (let i = 0; i < 16; i++) {
      const way = (i + rnd()) / 16;
      const side = (i % 2 ? 0.3 : -0.3) * (1 - way * 0.6) + mid() * way * 1.3;
      const [px, pz] = [x + sin * reach * way + cos * side, z + cos * reach * way - sin * side];
      const v = reach * (1.6 - way);
      const size = 0.6 + way * 1.05;
      this.fire.add(px, y - way * way * 0.9 + mid() * way * 0.5, pz, sin * v + mid(), way * 1.2, cos * v + mid(), 0.2 + rnd() * 0.12, size, size * 1.5, [1, 0.62 - way * 0.25 + mid() * 0.1, 0.16, 0.95 - way * 0.45]);
    }
    const [tx, tz] = [x + sin * distance, z + cos * distance];
    for (let i = 0; i < 3; i++) this.fire.add(tx + mid() * 2.2, 0.4 + rnd() * 0.5, tz + mid() * 2.2, mid(), 2 + rnd() * 2, mid(), 0.45 + rnd() * 0.3, 1.5, 0.6, [1, 0.5, 0.15, 0.8]);
    this.smoke.add(tx + mid() * 2, 1.4, tz + mid() * 2, mid(), 2.4, mid(), 1.3, 0.9, 2.8, [0.12, 0.1, 0.09, 0.4]);
    this.glow(tx, tz, 9, 0.2);
    this.glow(x + sin * 2, z + cos * 2, 5, 0.2);
  }

  /** Mündungsfeuer einer Panzerkanone: Stichflamme, zwei Seitenstrahlen der Mündungsbremse, Staubring am Boden. */
  private cannonBlast(x: number, y: number, z: number, sin: number, cos: number): void {
    this.fire.add(x, y, z, 0, 0, 0, 0.09, 5.2, 3.4, [1, 0.82, 0.45, 1], { sprite: SPRITE.flash });
    for (let i = 0; i < 7; i++) {
      const v = 6 + i * 3.4;
      this.fire.add(x, y, z, sin * v + mid() * 2, mid(), cos * v + mid() * 2, 0.1 + rnd() * 0.07, 1.5 - i * 0.1, 0.5, [1, 0.62, 0.2, 0.95]);
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const v = 4 + i * 3;
        const [vx, vz] = [(cos * side - sin * 0.5) * v, (-sin * side - cos * 0.5) * v];
        this.fire.add(x, y, z, vx, 0, vz, 0.1, 1.1, 0.4, [1, 0.6, 0.2, 0.85]);
        this.smoke.add(x, y, z, vx * 0.6, 0.3, vz * 0.6, 0.6 + rnd() * 0.3, 0.6, 1.9, [0.82, 0.78, 0.7, 0.4]);
      }
    }
    for (let i = 0; i < 5; i++) {
      const v = 2 + rnd() * 7;
      this.smoke.add(x, y, z, sin * v + mid(), 0.5 + rnd() * 0.8, cos * v + mid(), 1 + rnd() * 0.8, 0.8, 2.8, [0.78, 0.74, 0.68, 0.38]);
    }
    const ground = heightAt(x, z);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + rnd();
      const v = 3.5 + rnd() * 3;
      this.smoke.add(x, ground + 0.25, z, Math.cos(a) * v, 0.5, Math.sin(a) * v, 0.8 + rnd() * 0.5, 0.7, 2.4, DUST);
    }
    this.glow(x, z, 11, 0.1);
    this.shake += 0.03 * Math.max(0, 1 - Math.hypot(x - this.look.x, z - this.look.z) / 40);
  }

  /** Kurzer Lichtschein auf dem Boden. */
  private glow(x: number, z: number, size: number, life: number): void {
    // Wasser spiegelt, statt hell zu werden: dort nur ein kleiner, kurzer Schein
    const wet = size > 6 && isWaterAt(x, z) ? 0.5 : 1;
    if (this.glows.length < 64) this.glows.push({ x, z, size: size * wet, life: life * wet });
    if (size > 4) this.firelight.add(x, z, size * FIRELIGHT.spread, life * 1.3, Math.min(0.7, 0.2 + size * 0.025));
  }

  /* ---------- Fahrzeuge ---------- */

  /** Staub hinter beiden Seiten, beim Anfahren besonders viel. `gain`: Tempozuwachs in diesem Bild. */
  vehicleDust(p: VehiclePose, dt: number, gain: number): void {
    const speed = Math.abs(p.velocity) + Math.abs(p.turnSpeed) * 1.2;
    if (speed < 0.7 || dt <= 0) return;
    const starting = gain > 2.2 * dt ? 2 : 1;
    const [sin, cos] = [Math.sin(p.heading), Math.cos(p.heading)];
    const back = p.velocity >= 0 ? -2.1 : 2.1;
    for (const s of [-1, 1]) {
      const side = s * p.motion.trackHalfWidth;
      if (rnd() > speed * 1.7 * starting * dt * Math.min(1, this.smoke.room * 2)) continue;
      const [x, z] = [p.x + sin * back + cos * side + mid() * 0.5, p.z + cos * back - sin * side + mid() * 0.5];
      this.smoke.add(x, p.ground + 0.25, z, -sin * p.velocity * 0.25 + mid(), 0.7 + rnd() * 0.7, -cos * p.velocity * 0.25 + mid(), 1 + rnd() * 0.9, 0.8, 3, ROAD_CELLS[cellAt(x, z)] ? ASPHALT_DUST : DUST);
    }
    // Dunkler Dieselqualm beim Anfahren
    if (starting > 1 && chance(9, dt)) {
      const [ex, ey, ez] = p.motion.exhaust;
      const side = rnd() < 0.5 ? -ex : ex;
      this.smoke.add(p.x - sin * ez + cos * side, p.ground + ey, p.z - cos * ez - sin * side, -sin * 1.5, 1.4, -cos * 1.5, 0.8, 0.35, 1.5, [0.2, 0.19, 0.18, 0.45]);
    }
  }

  /** Gischt, die am Bug zu beiden Seiten hochspritzt. Den Schaum auf dem Wasser zeichnet `wakes.ts`. */
  wake(x: number, z: number, heading: number, speed: number, width: number, length: number, dt: number): void {
    if (dt <= 0 || speed < 0.6) return;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const y = SEA_LEVEL + 0.12;
    const strength = Math.min(1, speed / 7) * Math.min(1, this.smoke.room * 2);
    for (const s of [-1, 1]) {
      if (chance(34 * strength, dt)) {
        const [side, front] = [s * width * 0.3, length * 0.4];
        this.smoke.add(x + sin * front + cos * side, y, z + cos * front - sin * side, cos * s * speed * 0.42, 0.7 + rnd() * 0.8, -sin * s * speed * 0.42, 1.1 + rnd() * 0.6, 0.4 + width * 0.06, 1.2 + width * 0.2, FOAM, { gravity: 2.4 });
      }
    }
  }

  /** Der Bug taucht ein: Ein Schwall Wasser schlägt über das Vordeck und läuft nach hinten ab. */
  overBow(x: number, z: number, heading: number, speed: number, width: number, length: number): void {
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const size = Math.min(1.5, 0.5 + width * 0.08);
    for (let i = 0; i < 26 * Math.min(1, this.smoke.room * 2); i++) {
      const side = mid() * width * 0.7;
      const front = length * (0.42 + mid() * 0.08);
      const push = -speed * (0.3 + rnd() * 0.6);
      this.smoke.add(x + sin * front + cos * side, SEA_LEVEL + 0.8 + rnd(), z + cos * front - sin * side, sin * (speed + push) + cos * side * 0.5, 2.2 + rnd() * 3.4 * size, cos * (speed + push) - sin * side * 0.5, 0.9 + rnd() * 0.7, 0.5 * size, 1.9 * size, FOAM, { gravity: 5.5 });
    }
  }

  /** Wasserstrahl aus einem Löschschlauch, am Ende dampft es. */
  hose(x: number, y: number, z: number, tx: number, ty: number, tz: number, dt: number): void {
    if (!chance(46, dt)) return;
    const time = 0.42;
    this.smoke.add(x, y, z, (tx - x) / time + mid(), (ty - y) / time + 2.6 * time * 2, (tz - z) / time + mid(), time, 0.12, 0.5, [0.86, 0.94, 1, 0.75], { gravity: 5.2 });
    if (chance(9, dt * 5)) this.smoke.add(tx + mid(), ty, tz + mid(), mid() * 0.3, 1.1, mid() * 0.3, 1.2, 0.5, 1.8, [0.9, 0.92, 0.94, 0.4]);
  }

  /** Signallampe am Mast. */
  signalLamp(x: number, y: number, z: number): void {
    this.fire.add(x, y, z, 0, 0, 0, 0.07, 1.9, 1.5, [1, 0.96, 0.8, 1], { sprite: SPRITE.soft });
    this.fire.add(x, y, z, 0, 0, 0, 0.07, 0.6, 0.6, [1, 1, 1, 1], { sprite: SPRITE.soft });
  }

  /** Untergang: Feuer, Ölqualm, Blasen und Gischt über dem versinkenden Rumpf. `t`: 0 bis 1. */
  sinking(x: number, z: number, heading: number, length: number, t: number, dt: number): void {
    const along = mid() * length * (1 - t * 0.5);
    const [px, pz] = [x + Math.sin(heading) * along, z + Math.cos(heading) * along];
    if (t < 0.65 && chance(30, dt)) this.fire.add(px, SEA_LEVEL + 1.4, pz, mid(), 2 + rnd() * 2, mid(), 0.5 + rnd() * 0.4, 1.9, 0.5, [1, 0.5, 0.14, 0.85]);
    if (chance(20 * (1.1 - t), dt)) this.smoke.add(px, SEA_LEVEL + 1.8, pz, 0.5, 2.6 + rnd(), mid(), 2.4 + rnd(), 1.4, 4.6, [0.09, 0.08, 0.08, 0.6]);
    if (chance(42, dt)) this.smoke.add(px + mid() * 3, SEA_LEVEL + 0.1, pz + mid() * 3, mid() * 1.5, 0.8 + rnd() * 2.2, mid() * 1.5, 1 + rnd() * 0.7, 0.5, 1.9, FOAM, { gravity: 3 });
    if (t > 0.25 && t < 0.3 && chance(6, dt)) this.explode(px, SEA_LEVEL + 1, pz, 1.4, 'oelbrand');
  }

  /** Der Rumpf reißt: Munition geht hoch, Wasser schießt auf beiden Seiten in die Höhe. */
  hullBreak(x: number, z: number, length: number): void {
    const s = Math.min(3, length / 22);
    this.explode(x, SEA_LEVEL + 1.5, z, 0.75 + s * 0.12, 'feuerball');
    for (let i = 0; i < 4; i++) {
      const a = rnd() * TAU;
      this.blasts.push({ x: x + Math.cos(a) * length * 0.14, y: SEA_LEVEL + 1.2, z: z + Math.sin(a) * length * 0.14, size: 0.6 + rnd() * 0.3, delay: 0.5 + i * 1.1 + rnd() * 0.6, small: true, kind: i % 2 ? 'feuerball' : 'oelbrand' });
    }
    this.splashdown(x, z, 1 + s * 0.5);
    this.waves.push({ x, z, reach: length * 0.9, delay: 0.05 });
    for (let i = 0; i < 14 && this.debris.length < 130; i++) this.debris.push({ x, y: SEA_LEVEL + 2, z, vx: mid() * 16, vy: 6 + rnd() * 9, vz: mid() * 16, angle: rnd() * TAU, size: 0.5 + rnd() * 0.7, life: 2.4 + rnd(), burning: i % 3 === 0 });
    this.shake += 0.5;
  }

  /** Einschlag im Wasser: eine Säule aus Gischt statt Erde. */
  private splashdown(x: number, z: number, s: number): void {
    for (let i = 0; i < 26 * s; i++) {
      const a = rnd() * TAU;
      const v = rnd() * 2.2 * s;
      this.smoke.add(x, SEA_LEVEL + 0.2, z, Math.cos(a) * v, 6 + rnd() * 9 * s, Math.sin(a) * v, 1.1 + rnd() * 0.7, 0.5, 2.2 * s, FOAM, { gravity: 13 });
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      this.smoke.add(x, SEA_LEVEL + 0.1, z, Math.cos(a) * 5 * s, 0, Math.sin(a) * 5 * s, 1.2, 0.7, 2.4 * s, WASH);
    }
  }

  /** Leckgeschlagenes Schiff: Qualm über der tief liegenden Seite, Schaum und Öl am Rumpf. */
  leaking(x: number, z: number, heading: number, width: number, length: number, side: number, dt: number): void {
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const at = (rnd() - 0.5) * length * 0.5;
    const [px, pz] = [x + sin * at + cos * side * width * 0.45, z + cos * at - sin * side * width * 0.45];
    if (chance(14, dt)) this.smoke.add(px, SEA_LEVEL + 1.6, pz, mid() * 0.5, 2 + rnd() * 1.4, mid() * 0.5, 2.4 + rnd() * 1.4, 0.9, 4.2, [0.1, 0.095, 0.09, 0.6]);
    if (chance(12, dt)) this.smoke.add(px, SEA_LEVEL + 0.15, pz, cos * side * (0.6 + rnd()), 0.3, -sin * side * (0.6 + rnd()), 1.2, 0.5, 1.8, FOAM);
    if (chance(7, dt)) this.fire.add(px, SEA_LEVEL + 1.5, pz, mid() * 0.3, 1.4, mid() * 0.3, 0.4, 1.3, 0.4, [1, 0.5, 0.15, 0.9]);
  }

  /** Rauch- und Feuerfahne eines angeschossenen Flugzeugs. */
  burningTrail(x: number, y: number, z: number, dt: number): void {
    if (chance(34, dt)) this.smoke.add(x + mid() * 0.6, y, z + mid() * 0.6, mid() * 0.4, 0.5, mid() * 0.4, 2.2 + rnd(), 0.9, 3.6, [0.12, 0.11, 0.1, 0.6]);
    if (chance(26, dt)) this.fire.add(x + mid() * 0.5, y, z + mid() * 0.5, 0, 0.3, 0, 0.35, 1.3, 0.3, [1, 0.55, 0.16, 0.9]);
  }

  /** Angeschossener Jet: dünne graue Fahne, `burning` mit Feuer und schwarzem Qualm. */
  woundedTrail(x: number, y: number, z: number, burning: boolean, dt: number): void {
    const tone = burning ? 0.09 : 0.34;
    if (chance(burning ? 38 : 24, dt)) this.smoke.add(x + mid() * 0.3, y, z + mid() * 0.3, mid() * 0.3, 0.3, mid() * 0.3, (burning ? 1.9 : 1.2) + rnd() * 0.5, 0.45, burning ? 2.4 : 1.5, [tone, tone, tone * 0.97, burning ? 0.55 : 0.32]);
    if (burning && chance(30, dt)) this.fire.add(x + mid() * 0.25, y, z + mid() * 0.25, 0, 0.2, 0, 0.26, 0.95, 0.2, [1, 0.52, 0.14, 0.9]);
  }

  /** Flammen und Qualm über einem Wrack, `age` in Sekunden seit dem Abschuss. */
  burningWreck(x: number, y: number, z: number, age: number, dt: number): void {
    const heat = Math.max(0, 1 - age / TANK_WRECK.fireFor);
    const seed = (x * 0.31 + z * 0.77) % 1;
    for (const [dx, dz, k] of WRECK_FIRE) this.flames.add(x + dx, y + 0.8, z + dz, 3 * k * (0.5 + heat * 0.5), 3.4 * k * (0.35 + heat * 0.65), seed + k * 3, Math.min(1, heat * 2.2));
    if (chance(9 * heat, dt)) {
      this.fire.add(x + mid() * 1.3, y + 1.3, z + mid() * 1.5, mid() * 0.4, 1.8 + rnd() * 1.6, mid() * 0.4, 0.45 + rnd() * 0.3, 1.5 * heat + 0.5, 0.3, [1, 0.48 + rnd() * 0.2, 0.12, 0.8]);
    }
    if (chance(3 * heat, dt)) this.sparks(x, y + 1.4, z, 2);
    const smoke = Math.max(0, 1 - age / TANK_WRECK.smokeFor);
    if (chance(9 * Math.sqrt(smoke), dt)) {
      this.smoke.add(x + mid(), y + 1.9, z + mid(), 0.5 + mid() * 0.4, 2.3 + rnd(), mid() * 0.4, 2 + rnd(), 0.9, 3.4, [0.1, 0.09, 0.085, 0.62 * smoke + 0.12]);
    }
  }

  /** Schweißen: gleißender Punkt, Funkenregen und ein bläulicher Schein am Boden. */
  weld(x: number, y: number, z: number, dt: number): void {
    if (chance(30, dt)) this.fire.add(x, y, z, 0, 0, 0, 0.09, 1.8 + rnd() * 1.4, 0.7, [0.7, 0.86, 1, 1], { sprite: SPRITE.flash });
    if (chance(22, dt)) this.sparks(x, y, z, 4);
    if (chance(9, dt)) this.glow(x, z, 5, 0.12);
    if (chance(5, dt)) this.smoke.add(x, y + 0.2, z, mid() * 0.2, 0.9, mid() * 0.2, 1.1, 0.2, 0.9, [0.8, 0.82, 0.85, 0.22]);
  }

  /** Munition brennt ab: Eine Stichflamme schießt aus der Luke und wird langsam kleiner. `t` von 0 bis 1. */
  hatchFire(x: number, y: number, z: number, t: number, dt: number): void {
    const power = Math.sin(Math.min(1, t * 6) * Math.PI * 0.5) * (1 - t) ** 0.6 * (0.8 + 0.2 * Math.sin(t * 60));
    for (let i = 0; i < 3; i++) if (chance(60, dt)) this.fire.add(x + mid() * 0.25, y + rnd() * 0.6, z + mid() * 0.25, mid() * 0.9, (8 + rnd() * 6) * power, mid() * 0.9, 0.28 + rnd() * 0.18, 0.7 * power + 0.2, 1.5 * power + 0.3, [1, 0.62 + rnd() * 0.25, 0.2, 0.95]);
    if (chance(26 * power, dt)) this.sparks(x, y + 0.8, z, 3);
    if (chance(12, dt)) this.smoke.add(x, y + 3.4 * power + 0.6, z, mid(), 3 + rnd(), mid(), 1.6 + rnd(), 0.8, 3, [0.08, 0.07, 0.065, 0.55]);
  }

  /** Brennende Trümmer eines Gebäudes. */
  burningRuin(x: number, y: number, z: number, size: number, age: number, dt: number): void {
    const heat = Math.max(0, 1 - age / RUIN.burnFor);
    this.flames.field(x, z, size * 0.6, (x * 0.31 + z * 0.77) % 1, Math.min(1, 0.35 + age), Math.min(1, heat * 1.6), () => y + 0.35, 0.5);
    const [px, pz] = [x + mid() * size * 0.7, z + mid() * size * 0.7];
    if (chance(9 * heat, dt)) this.fire.add(px, y + 0.6, pz, mid() * 0.5, 2 + rnd() * 1.6, mid() * 0.5, 0.5 + rnd() * 0.35, 1.5, 0.4, [1, 0.48 + rnd() * 0.2, 0.12, 0.8]);
    if (chance(2 + 9 * heat, dt)) this.smoke.add(px, y + 1.2, pz, 0.5 + mid() * 0.4, 2.2 + rnd(), mid() * 0.4, 2.4 + rnd(), 1.2, 4.4, [0.12, 0.11, 0.1, 0.5 * Math.sqrt(heat) + 0.12]);
  }

  /** Ein schweres Teil schlägt auf dem Boden auf. */
  thud(x: number, z: number): void {
    const y = heightAt(x, z) + 0.2;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      this.smoke.add(x, y, z, Math.cos(a) * 3, 0.6, Math.sin(a) * 3, 0.9, 0.8, 2.3, DUST);
    }
    this.sparks(x, y, z, 5);
    this.shake += 0.08 * Math.max(0, 1 - Math.hypot(x - this.look.x, z - this.look.z) / 40);
  }

  private sparks(x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.fire.add(x, y, z, mid() * 6, 2 + rnd() * 4, mid() * 6, 0.4 + rnd() * 0.4, 0.22, 0.12, [1, 0.8, 0.4, 1], { sprite: SPRITE.soft, gravity: 12 });
    }
  }

  /** Staub und Hitzeflimmern hinter den Triebwerken beim Start. */
  runwayDust(x: number, y: number, z: number, sin: number, cos: number, power: number): void {
    if (rnd() > 0.5) return;
    const side = mid() * 9;
    this.smoke.add(x + cos * side, y + 0.4, z - sin * side, -sin * (5 + rnd() * 4) + mid() * 2, 0.8 + rnd(), -cos * (5 + rnd() * 4) + mid() * 2, 1.1 + rnd() * 0.8, 0.7, 3.2, [0.72, 0.64, 0.52, 0.22 + 0.18 * power]);
  }

  /** Reifen quietschen beim Aufsetzen. */
  tyreSmoke(x: number, y: number, z: number, sin: number, cos: number): void {
    for (let i = 0; i < 9; i++) this.smoke.add(x + mid() * 0.5, y + 0.2, z + mid() * 0.5, sin * (3 + rnd() * 5) + mid() * 2, 0.8 + rnd() * 1.2, cos * (3 + rnd() * 5) + mid() * 2, 1 + rnd() * 0.8, 0.4, 2.1, [0.86, 0.85, 0.82, 0.5]);
  }

  /** Ein Fahrzeug am Fallschirm setzt hart auf. */
  touchdown(x: number, y: number, z: number): void {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + rnd() * 0.4;
      const v = 3 + rnd() * 3;
      this.smoke.add(x + Math.cos(a) * 1.6, y + 0.3, z + Math.sin(a) * 1.6, Math.cos(a) * v, 0.8 + rnd(), Math.sin(a) * v, 1.3 + rnd() * 0.7, 0.8, 2.8, [0.7, 0.6, 0.46, 0.45]);
    }
  }

  /** Häuserkampf: Die Tür fliegt auf, dann blitzt es hinter den Fenstern. */
  private storming(h: Entity, u: Unit, what: 'tuer' | 'kampf' | 'frei'): void {
    const size = h.kind === 'building' ? (h.def.size * 2) / 2 : h.radius;
    const [dx, dz] = [u.x - h.x, u.z - h.z];
    const far = Math.hypot(dx, dz) || 1;
    if (what === 'tuer') {
      const [x, z] = [h.x + (dx / far) * size, h.z + (dz / far) * size];
      for (let i = 0; i < 10; i++) this.smoke.add(x + mid(), h.y + 0.4 + rnd() * 1.6, z + mid(), (-dx / far) * 2 + mid() * 3, 0.6 + rnd(), (-dz / far) * 2 + mid() * 3, 0.8 + rnd() * 0.5, 0.4, 1.7, [0.6, 0.5, 0.4, 0.5]);
      for (let i = 0; i < 4; i++) this.debris.push({ x, y: h.y + 1, z, vx: mid() * 7, vy: 3 + rnd() * 3, vz: mid() * 7, life: 0.9 + rnd() * 0.5, angle: rnd() * 7, size: 0.3 + rnd() * 0.3, burning: false });
      return;
    }
    const tall = h.kind === 'building' ? h.def.height : 3;
    for (let i = 0; i < STORM_FLASHES; i++) this.windows.push({ x: h.x, y: h.y, z: h.z, size, tall, at: i * 0.07 + rnd() * 0.1 });
    if (what === 'frei') for (let i = 0; i < 9; i++) this.smoke.add(h.x + mid() * size * 2, h.y + tall * (0.3 + rnd() * 0.5), h.z + mid() * size * 2, mid() * 2, 1 + rnd(), mid() * 2, 1.4 + rnd(), 0.6, 2.2, [0.45, 0.43, 0.4, 0.42]);
  }
  /** Mündungsfeuer hinter Fenstern, das gleich aufblitzt. */
  private windows: { x: number; y: number; z: number; size: number; tall: number; at: number }[] = [];

  private drawWindows(dt: number): void {
    for (const f of this.windows) {
      f.at -= dt;
      if (f.at > 0) continue;
      const side = Math.floor(rnd() * 4);
      const [nx, nz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][side]!;
      const [along, y] = [mid() * f.size * 1.3, f.y + f.tall * (0.25 + rnd() * 0.5)];
      const [x, z] = [f.x + nx! * (f.size + 0.15) + nz! * along, f.z + nz! * (f.size + 0.15) + nx! * along];
      this.fire.add(x, y, z, 0, 0, 0, 0.07, 1.5, 0.8, [1, 0.82, 0.45, 1], { sprite: SPRITE.flash });
      if (rnd() < 0.4) this.glass(x, y, z, nx!, nz!, 3);
    }
    this.windows = this.windows.filter((f) => f.at > 0);
  }

  /** Scheiben bersten: glitzernde Splitter regnen vor die Wand. */
  glass(x: number, y: number, z: number, nx: number, nz: number, count: number): void {
    for (let i = 0; i < count; i++) this.fire.add(x + mid() * 0.6, y + mid() * 0.5, z + mid() * 0.6, nx * (2 + rnd() * 3) + mid() * 2, 1 + rnd() * 2, nz * (2 + rnd() * 3) + mid() * 2, 0.7 + rnd() * 0.5, 0.13, 0.05, [0.72, 0.92, 1, 0.95], { sprite: SPRITE.soft, gravity: 11 });
  }

  /** Schweißlicht an einem Fahrzeug in der Werkstatt. */
  weldSparks(x: number, y: number, z: number, dt: number): void {
    if (chance(14, dt)) this.fire.add(x, y, z, 0, 0, 0, 0.06, 1.1, 0.5, [0.72, 0.88, 1, 0.95], { sprite: SPRITE.flash });
    if (chance(26, dt)) this.fire.add(x, y, z, mid() * 4, 1.2 + rnd() * 2.2, mid() * 4, 0.35 + rnd() * 0.3, 0.1, 0.05, [1, 0.85, 0.5, 1], { sprite: SPRITE.soft, gravity: 10 });
  }

  /** Salut nach dem Sieg: Leuchtkugeln steigen auf und zerplatzen. */
  salute(x: number, z: number): void {
    const [px, pz] = [x + mid() * 34, z + mid() * 26 - 6];
    const y = heightAt(px, pz) + 11 + rnd() * 6;
    const tone = ([[1, 0.82, 0.35, 1], [0.55, 1, 0.65, 1], [1, 1, 0.95, 1], [1, 0.45, 0.3, 1]] as const)[Math.floor(rnd() * 4)]!;
    this.fire.add(px, y, pz, 0, 0, 0, 0.12, 5, 2, [1, 0.95, 0.8, 0.9], { sprite: SPRITE.flash });
    for (let i = 0; i < 46; i++) {
      const [a, up] = [rnd() * TAU, mid() * 2];
      const v = 5 + rnd() * 3.5;
      const flat = Math.sqrt(1 - Math.min(1, up * up));
      this.fire.add(px, y, pz, Math.cos(a) * flat * v, up * v, Math.sin(a) * flat * v, 1.1 + rnd() * 0.7, 0.42, 0.08, [...tone], { sprite: SPRITE.soft, gravity: 3.5 });
    }
    this.onExplosion(px, pz, 0.35, true);
  }

  /** Farbiger Rauch hinter den Jets der Siegesparade. */
  paradeSmoke(x: number, y: number, z: number, [r, g, b]: readonly [number, number, number]): void {
    this.smoke.add(x + mid() * 0.4, y + mid() * 0.3, z + mid() * 0.4, mid() * 0.5, mid() * 0.3, mid() * 0.5, 1.2 + rnd() * 0.5, 0.5, 2, [r, g, b, 0.66]);
  }

  /** Letzte Explosionen in der gefallenen Basis. */
  doom(x: number, z: number): void {
    const [px, pz] = [x + mid() * 30, z + mid() * 26];
    this.explode(px, heightAt(px, pz) + 0.6, pz, 1.1 + rnd() * 1.1, rnd() < 0.5 ? 'oelbrand' : 'pilz');
  }

  /** Betonstaub einer getroffenen oder gesprengten Mauer, er rollt vom Einschlag weg. */
  wallDust(x: number, y: number, z: number, dx: number, dz: number, strength: number): void {
    const count = Math.round(13 * strength);
    for (let i = 0; i < count; i++) {
      const v = (1.5 + rnd() * 6) * (0.4 + strength * 0.6);
      this.smoke.add(x + mid() * 1.8, y + 0.4 + rnd() * 2.6, z + mid() * 1.8, dx * v + mid() * 3, 0.7 + rnd() * 1.6, dz * v + mid() * 3, 1.3 + rnd() * 1.5, 0.9, 2.4 + strength * 2.6, [0.74, 0.7, 0.62, 0.5]);
    }
    if (strength >= 1) {
      this.fire.add(x, y + 1.4, z, 0, 0, 0, 0.11, 4.2, 2, [1, 0.85, 0.55, 0.9], { sprite: SPRITE.flash });
      this.scorch(x, z, 2.6);
    }
  }

  /** Staub am Fuß eines Tors, solange es sich bewegt. */
  gateDust(x: number, y: number, z: number, dx: number, dz: number): void {
    if (rnd() < 0.35) this.smoke.add(x + dx * mid() * 2 + dz * mid() * 0.8, y + 0.15, z + dz * mid() * 2 + dx * mid() * 0.8, mid() * 0.8, 0.5, mid() * 0.8, 0.9, 0.35, 1.1, [0.66, 0.58, 0.46, 0.34]);
  }

  private death(e: Entity): void {
    // Mauern zerlegt `wallBlast.ts`
    if (e.type === 'mauer') return;
    if (e.kind === 'building') this.collapse(e);
    else if (e.def.armor === 'infantry') {
      for (let i = 0; i < 4; i++) {
        this.smoke.add(e.x, 0.8, e.z, mid() * 2, 1, mid() * 2, 0.6, 0.6, 1.4, [0.6, 0.45, 0.35, 0.5]);
      }
    } else if (e.flight && e.y > 5) {
      // Der Absturz selbst wird beim Wrack gezeichnet, unter ihm brennt noch nichts
    } else if (e.def.armor === 'ship' && e.def.body.length >= SHIPBREAK.from) {
      // Kleinere Schläge laufen den Rumpf entlang. Ein großer Feuerball würde verdecken, wie er zerbricht
      const { length, width } = e.def.body;
      for (let i = 0; i < 5; i++) {
        const along = (i / 4 - 0.5) * length * 0.75;
        this.blasts.push({ x: e.x + Math.sin(e.heading) * along + mid() * width * 0.5, y: SEA_LEVEL + 1.6, z: e.z + Math.cos(e.heading) * along + mid() * width * 0.5, size: 0.55 + rnd() * 0.35, delay: i * 0.17 + rnd() * 0.1, small: true, kind: i % 2 ? 'oelbrand' : 'feuerball' });
      }
    } else {
      const size = 1 + e.def.body.length * 0.12;
      // Leichte Fahrzeuge zerreißt es, schwere brennen mit dickem Qualm aus.
      const heavy = e.def.hp > 300;
      this.explode(e.x, e.y + 0.6, e.z, size, heavy ? (rnd() < 0.6 ? 'oelbrand' : 'pilz') : 'feuerball');
      this.scorch(e.x, e.z, 5);
      // Munition und Treibstoff gehen nach und nach hoch
      const more = 1 + Math.floor(rnd() * 3);
      for (let i = 0; i < more; i++) {
        this.blasts.push({ x: e.x + mid() * 2, y: e.y + 0.8, z: e.z + mid() * 2, size: 0.45 + rnd() * 0.45, delay: 0.3 + i * 0.35 + rnd() * 0.4, small: true, kind: rnd() < 0.5 ? 'feuerball' : 'granate' });
      }
    }
  }

  /** Ein Gebäude verliert eine Schadensstufe: Treffer im Inneren, Trümmer fliegen heraus. */
  private breach(b: Building, stage: 1 | 2): void {
    if (b.type === 'mauer') return;
    const r = b.radius;
    for (let i = 0; i < 2 + stage * 2; i++) {
      this.blasts.push({ x: b.x + mid() * r * 1.6, y: b.y + 0.8 + rnd() * b.def.height * 0.5, z: b.z + mid() * r * 1.6, size: 0.55 + stage * 0.2 + rnd() * 0.4, delay: i * 0.13, small: i > 0, kind: i % 2 ? 'oelbrand' : 'feuerball' });
    }
    for (let i = 0; i < 6 * stage && this.debris.length < 120; i++) {
      this.debris.push({ x: b.x + mid() * r, y: b.y + b.def.height * 0.5, z: b.z + mid() * r, vx: mid() * 11, vy: 4 + rnd() * 6, vz: mid() * 11, life: 1.5 + rnd(), angle: rnd() * 7, size: 0.5 + rnd(), burning: rnd() < 0.5 });
    }
  }

  /** Täuschkörper: zwei Fächer heller Lichter, die mit Rauchfahnen nach unten sinken. */
  private flares(u: Unit): void {
    const [sin, cos] = [Math.sin(u.heading), Math.cos(u.heading)];
    const y = u.y + 0.3;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const out = side * (3 + i * 1.6);
        const back = -3 - i * 0.6 + u.speed * 0.35;
        const [vx, vz] = [sin * back + cos * out, cos * back - sin * out];
        this.burning.push({ x: u.x - sin * 1.4, y, z: u.z - cos * 1.4, vx, vy: 1.6 - i * 0.35 + rnd() * 0.6, vz, life: 1.5 + rnd() * 0.5 });
      }
    }
    this.fire.add(u.x - sin, y, u.z - cos, 0, 0, 0, 0.16, 5, 3, [1, 0.95, 0.8, 0.9]);
  }

  /** Ausweichrolle: Während sich der Jet dreht, fallen laufend Täuschkörper heraus. */
  flareTrail(x: number, y: number, z: number, dt: number): void {
    if (!chance(15, dt)) return;
    const a = rnd() * TAU;
    this.burning.push({ x, y, z, vx: Math.cos(a) * 4, vy: 0.6 + rnd() * 1.6, vz: Math.sin(a) * 4, life: 1.3 + rnd() * 0.6 });
  }

  private readonly columns: { x: number; y: number; z: number; size: number; left: number }[] = [];

  private drawFlares(dt: number): void {
    this.drawColumns(dt);
    for (let i = this.burning.length; i--; ) {
      const f = this.burning[i]!;
      f.life -= dt;
      if (f.life <= 0) {
        this.burning.splice(i, 1);
        continue;
      }
      f.vy -= 5 * dt;
      const drag = Math.exp(-dt * 1.1);
      f.vx *= drag;
      f.vz *= drag;
      f.x += f.vx * dt;
      f.y = Math.max(heightAt(f.x, f.z) + 0.2, f.y + f.vy * dt);
      f.z += f.vz * dt;
      const glow = Math.min(1, f.life * 2);
      this.fire.add(f.x, f.y, f.z, 0, 0, 0, 0.05, 1.5 * glow, 1.3 * glow, [1, 0.93, 0.72, 1]);
      this.fire.add(f.x, f.y, f.z, 0, 0, 0, 0.09, 0.8, 0.3, [1, 0.6, 0.25, 0.9]);
      if (chance(34, dt)) this.smoke.add(f.x, f.y, f.z, mid() * 0.4, 0.3, mid() * 0.4, 1.3 + rnd() * 0.5, 0.28, 1.1, [0.94, 0.92, 0.88, 0.42]);
    }
  }

  /** Treffer in der Luft: Feuerball, Funken, wegfliegende Fetzen. */
  airHit(x: number, y: number, z: number, size: number): void {
    this.explode(x, y, z, size, 'feuerball', size < 1.3);
    this.blasts.push({ x: x + mid(), y: y + mid(), z: z + mid(), size: size * 0.7, delay: 0.09, small: true, kind: 'oelbrand' });
    this.shedParts(x, y, z, 0, 0, Math.round(5 * size));
    this.sparks(x, y, z, 10);
  }

  /** Brennende Teile lösen sich und ziehen Rauch hinter sich her. */
  shedParts(x: number, y: number, z: number, vx: number, vz: number, count: number): void {
    for (let i = 0; i < count && this.debris.length < 130; i++) this.debris.push({ x, y, z, vx: vx + mid() * 11, vy: 2 + rnd() * 7, vz: vz + mid() * 11, life: 1.8 + rnd() * 1.6, angle: rnd() * 7, size: 0.5 + rnd() * 1.1, burning: i % 3 !== 2 });
  }

  /** Feuerschweif und dicke schwarze Rauchfahne eines abstürzenden Flugzeugs. */
  fallingFire(x: number, y: number, z: number, sin: number, cos: number, size: number, dt: number): void {
    for (let i = 0; i < 2; i++) if (chance(40, dt)) this.fire.add(x + mid() * 0.5 * size, y + mid() * 0.4, z + mid() * 0.5 * size, -sin * (3 + rnd() * 4), 0.6 + rnd(), -cos * (3 + rnd() * 4), 0.35 + rnd() * 0.3, 1.5 * size, 0.35, [1, 0.5 + rnd() * 0.2, 0.15, 0.95]);
    for (let i = 0; i < 2; i++) if (chance(38, dt)) this.smoke.add(x - sin * size * (1 + i) + mid() * 0.6, y, z - cos * size + mid() * 0.6, mid() * 0.6, 0.7 + rnd() * 0.6, mid() * 0.6, 3 + rnd() * 1.6, 0.8 * size, 3.4 * size, [0.055, 0.05, 0.046, 0.72]);
    if (chance(9, dt)) this.sparks(x, y, z, 2);
    this.burnAt(x - sin * 0.6, y - 0.4, z - cos * 0.6, 1.2 * size, 1, x * 0.1 + size);
  }

  /** Rakete unter dem Schleudersitz. */
  seatRocket(x: number, y: number, z: number): void {
    this.fire.add(x, y - 0.6, z, mid(), -7, mid(), 0.22, 0.8, 0.2, [1, 0.8, 0.5, 1]);
    this.smoke.add(x, y - 0.8, z, mid(), -2, mid(), 0.9, 0.35, 1.2, [0.85, 0.85, 0.85, 0.5]);
  }

  /** Aufschlag eines großen Flugzeugs: Kette von Explosionen entlang der Schleifspur, Feuersäule, Dreck und Trümmer. */
  giantCrash(x: number, z: number, sin: number, cos: number, slide: number): void {
    const y = heightAt(x, z) + 0.6;
    this.explode(x, y, z, 2.6, 'oelbrand');
    for (let i = 0; i < 7; i++) {
      const k = i / 6;
      this.blasts.push({ x: x + sin * slide * k * 1.1 + mid() * 6, y: y + rnd() * 1.4, z: z + cos * slide * k * 1.1 + mid() * 6, size: 0.9 + rnd() * 0.9, delay: 0.08 + k * 0.9 + rnd() * 0.12, small: i % 2 === 0, kind: (['feuerball', 'oelbrand', 'pilz'] as const)[i % 3]! });
    }
    this.blasts.push({ x: x + sin * slide, y, z: z + cos * slide, size: 1.9, delay: 1.25, small: false, kind: 'feuerball' });
    this.waves.push({ x, z, reach: 18, delay: 0 }, { x: x + sin * slide, z: z + cos * slide, reach: 13, delay: 1.25 });
    this.dirtFountain(x, z, 2);
    for (let i = 0; i <= 4; i++) this.scorch(x + sin * slide * (i / 4) + mid(), z + cos * slide * (i / 4) + mid(), 6.5);
    this.shedParts(x, y + 1, z, sin * 11, cos * 11, 24);
    this.shake += 0.55 * Math.max(0.1, 1 - Math.hypot(x - this.look.x, z - this.look.z) / 75);
  }

  /** Der Rumpf pflügt durch den Boden. */
  slideDust(x: number, z: number, sin: number, cos: number, power: number): void {
    const y = heightAt(x, z);
    for (const s of [-1, 1]) {
      if (rnd() < 0.7) this.smoke.add(x + cos * s * 1.7 + sin * 3, y + 0.4, z - sin * s * 1.7 + cos * 3, cos * s * (4 + rnd() * 5) + sin * 4, 1.6 + rnd() * 2.6, -sin * s * (4 + rnd() * 5) + cos * 4, 1.3 + rnd(), 0.9, 3.6, [0.6, 0.5, 0.37, 0.55 * power + 0.1]);
    }
    if (rnd() < 0.8) this.sparks(x + mid() * 3, y + 0.4, z + mid() * 3, 3);
  }

  /** Ausbrennender Rumpf: Flammen über die ganze Länge, Rauchsäule, kleine Nachexplosionen. */
  burningHulk(x: number, y: number, z: number, sin: number, cos: number, age: number, dt: number): void {
    const heat = Math.max(0, 1 - age / 10.5);
    for (let i = 0; i < 6; i++) {
      const [ahead, side] = [(i - 2.6) * 1.9, ((i * 7) % 5) * 0.6 - 1.2];
      const k = 0.75 + ((i * 3) % 4) * 0.2;
      this.flames.add(x + sin * ahead + cos * side, y + 1.4 + (i % 2) * 0.7, z + cos * ahead - sin * side, 3.4 * k * (0.5 + heat * 0.5), 4.2 * k * (0.35 + heat * 0.65), i * 0.17 + 0.05, Math.min(1, heat * 2));
    }
    if (chance(20 * Math.sqrt(heat), dt)) this.smoke.add(x + mid() * 5, y + 3.4, z + mid() * 5, 0.7 + mid() * 0.5, 3.2 + rnd() * 1.4, mid() * 0.5, 3 + rnd() * 1.4, 1.6, 6, [0.06, 0.055, 0.05, 0.5]);
    if (chance(0.7 * heat, dt)) this.blasts.push({ x: x + sin * mid() * 9, y: y + 1, z: z + cos * mid() * 9, size: 0.6 + rnd() * 0.6, delay: 0, small: true, kind: rnd() < 0.5 ? 'feuerball' : 'granate' });
  }

  /** Aufschlag eines Flugzeugs. */
  crash(x: number, z: number): void {
    const y = heightAt(x, z) + 0.5;
    this.explode(x, y, z, 1.5, 'oelbrand');
    this.dirtFountain(x, z, 1);
    this.scorch(x, z, 6);
  }

  /** Kondensstreifen an den Flügelspitzen. */
  vapour(x: number, y: number, z: number, dt: number): void {
    if (chance(40, dt)) this.smoke.add(x, y, z, 0, 0, 0, 0.7, 0.18, 0.5, [0.95, 0.96, 1, 0.4]);
  }

  /** Gebäude: Kette kleiner Explosionen, dann die große, die alles einstürzen lässt. */
  private collapse(b: Building): void {
    const r = b.radius;
    const breaks = b.def.size >= RUIN.shards.from;
    // Erst reißen Sprengungen unten die Ecken weg, dann bricht das Haus zusammen. Der Feuerball bleibt klein, damit man den Einsturz sieht
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + rnd() * 0.6;
      const out = breaks ? r * (0.75 + rnd() * 0.35) : mid() * r * 1.7;
      this.blasts.push({ x: b.x + Math.cos(a) * out, y: b.y + 0.5 + rnd() * b.def.height * (breaks ? 0.18 : 0.5), z: b.z + Math.sin(a) * out, size: (breaks ? 0.55 : 0.8) + rnd() * (breaks ? 0.35 : 0.7), delay: i * (breaks ? 0.09 : 0.12), small: breaks || i % 2 === 0, kind: (['feuerball', 'granate', 'oelbrand'] as const)[i % 3]! });
    }
    if (!breaks) this.blasts.push({ x: b.x, y: b.y + 0.5, z: b.z, size: 1.1 + r * 0.38, delay: 0.62, small: false, kind: FUEL.has(b.type) ? 'oelbrand' : 'pilz' });
    else if (FUEL.has(b.type)) this.blasts.push({ x: b.x, y: b.y + 0.5, z: b.z, size: 1 + r * 0.3, delay: 2.1, small: false, kind: 'oelbrand' });
    this.scorch(b.x, b.z, r * 3);
    this.waves.push({ x: b.x, z: b.z, reach: r * 3.6, delay: breaks ? 0.1 : 0.7 });
    // Staubwolke, die über den Platz rollt
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + rnd() * 0.3;
      const v = 4 + rnd() * 5;
      this.smoke.add(b.x + Math.cos(a) * r, b.y + 0.6 + rnd(), b.z + Math.sin(a) * r, Math.cos(a) * v, 0.5 + rnd(), Math.sin(a) * v, 2.6 + rnd() * 1.8, 1.8, 6.5, [0.62, 0.54, 0.44, 0.42]);
    }
  }

  private explode(x: number, y: number, z: number, s: number, kind: BlastKind, small = false): void {
    this.onExplosion(x, z, s, small);
    // Auf dem Wasser gibt es keine Erdfontäne
    if (kind === 'granate' && isWaterAt(x, z)) kind = 'feuerball';
    const life = kind === 'granate' ? 0.75 + 0.35 * s : kind === 'pilz' ? 1.7 + 0.5 * s : 1.3 + 0.4 * s;
    const wide = small ? s : Math.min(s, 1.5 + (s - 1.5) * 0.45);
    this.fireballs.add(kind, x, y - 0.2, z, (small ? 3.6 * EXPLOSION.small : 5.2 * EXPLOSION.large) * wide * (kind === 'granate' ? 1.25 : 1), (small ? 0.65 : EXPLOSION.longer) * life * (0.9 + rnd() * 0.2));
    // Blitz: sehr hell, aber nur für einen Augenblick
    this.fire.add(x, y, z, 0, 0, 0, 0.09, (small ? 3.6 : 7) * wide, (small ? 2 : 4) * wide, [1, 0.88, 0.62, 0.95]);
    this.glow(x, z, (small ? 11 : 19) * wide, small ? 0.14 : 0.4);
    // Solange der Feuerball brennt, liegt sein Schein auf der Umgebung, und um ihn steht ein Lichthof
    this.firelight.add(x, z, (small ? 9 : 17) * wide, life * (small ? 0.4 : 0.62), small ? 0.55 : 1);
    const { halo } = FIRELIGHT;
    this.fire.add(x, y + 1.2 * wide, z + 1, 0, 1.2, 0, halo.seconds * (small ? 0.4 : 1), (small ? 3.6 : 7.5) * wide * halo.size, 4 * wide, [1, 0.5, 0.17, halo.alpha * (small ? 0.7 : 1)], { sprite: SPRITE.soft });
    this.sparks(x, y, z, small ? 7 : Math.round(20 * s));
    // Bei vielen Explosionen gleichzeitig entfällt der zusätzliche Rauch, das spart Rechenzeit.
    const n = Math.round((small ? 2 : 5) * Math.min(1, this.smoke.room * 1.4));
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU;
      const v = rnd() * 2.4 * s;
      this.smoke.add(x, y + s * 0.8, z, Math.cos(a) * v, 1.8 + rnd() * 1.6 * s, Math.sin(a) * v, 1.6 + rnd() * 1.6, 1.1 * s, 3.8 * s, [0.13, 0.115, 0.1, small ? 0.35 : 0.55]);
    }
    if (small) return;
    this.shockwave(x, z, 6 * s);
    if (s > EXPLOSION.columnFrom && this.columns.length < 14) this.columns.push({ x, y, z, size: s, left: EXPLOSION.columnSeconds * (0.7 + rnd() * 0.5) });
    // Zweiter Feuerstoß etwas höher, die Wolke steigt auf
    if (s > 1) this.fireballs.add('oelbrand', x + mid() * s, y + 1.4 * s, z + mid() * s, 4.4 * Math.min(s, 1.7), 1.1 * life);
    // Große Ladungen: viele kleinere Bälle nacheinander statt eines hochgezogenen Bildes
    if (s > CLUSTER.from) {
      const n = Math.min(9, Math.round(s * CLUSTER.balls));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rnd();
        const r = s * CLUSTER.reach * (0.5 + rnd() * 0.9);
        this.blasts.push({ x: x + Math.cos(a) * r, y: y + rnd() * s * 1.5, z: z + Math.sin(a) * r, size: s * CLUSTER.size * (0.7 + rnd() * 0.6), delay: 0.04 + rnd() * CLUSTER.stagger * s, small: true, kind: (['feuerball', 'oelbrand', 'granate'] as const)[i % 3]! });
      }
    }
    for (let i = 0; i < EXPLOSION.debris * s && this.debris.length < 120; i++) {
      this.debris.push({ x, y, z, vx: mid() * 14 * s, vy: 5 + rnd() * 8 * s, vz: mid() * 14 * s, life: 1.4 + rnd() * 0.8, angle: rnd() * 7, size: 0.35 + rnd() * 0.8, burning: rnd() < 0.45 });
    }
    this.shake += 0.18 * s * Math.max(0, 1 - Math.hypot(x - this.look.x, z - this.look.z) / 45);
  }

  /** Rauchsäulen, die nach großen Explosionen noch eine Weile stehen. */
  private drawColumns(dt: number): void {
    for (let i = this.columns.length; i--; ) {
      const c = this.columns[i]!;
      if ((c.left -= dt) <= 0) this.columns.splice(i, 1);
      else if (chance(9 * Math.min(1, this.smoke.room * 1.4), dt)) {
        const k = Math.min(1, c.left / 3);
        this.smoke.add(c.x + mid() * c.size, c.y + 0.5, c.z + mid() * c.size, 0.7 + mid() * 0.5, 3.2 + rnd() * 1.4, mid() * 0.6, 2.4 + rnd(), 0.9 * c.size, 4.4 * c.size, [0.12, 0.11, 0.1, 0.5 * k]);
        if (k > 0.8 && rnd() < 0.5) this.fire.add(c.x + mid() * c.size, c.y + 0.4, c.z + mid() * c.size, 0, 1.6, 0, 0.5, 1.6, 0.4, [1, 0.55, 0.2, 0.8]);
      }
    }
  }

  /** Ring aus Staub, der flach über den Boden läuft. */
  private shockwave(x: number, z: number, reach: number): void {
    const n = Math.round((8 + reach * 1.3) * Math.min(1, this.smoke.room * 1.4));
    const wet = isWaterAt(x, z);
    const y = wet ? SEA_LEVEL + 0.2 : heightAt(x, z) + 0.25;
    const tone: Rgba = wet ? [0.88, 0.94, 0.98, 0.34] : [0.8, 0.66, 0.5, 0.34];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd() * 0.2;
      const v = reach * (1.7 + rnd() * 0.5);
      this.smoke.add(x, y, z, Math.cos(a) * v, 0.25, Math.sin(a) * v, 0.6 + rnd() * 0.5, 0.6, 1 + reach * 0.32, tone);
    }
  }

  /** Einschlag im Boden: Erde und Steine schießen nach oben. */
  private dirtFountain(x: number, z: number, s: number): void {
    if (isWaterAt(x, z)) {
      this.splashdown(x, z, s);
      return;
    }
    const y = heightAt(x, z) + 0.2;
    this.fountains.add(x, y - 0.3, z, FOUNTAINS.base + FOUNTAINS.height * s, this.soil);
    // Ein paar Brocken fliegen weiter als die Fontäne
    for (let i = 0; i < 6 * s; i++) {
      const a = rnd() * TAU;
      const v = 1.5 + rnd() * 4 * s;
      this.smoke.add(x, y, z, Math.cos(a) * v, 6 + rnd() * 7 * s, Math.sin(a) * v, 0.9 + rnd() * 0.7, 0.5, 2.1 * s, [0.42, 0.31, 0.21, 0.75], { gravity: 11 });
    }
  }

  private scorch(x: number, z: number, size: number): void {
    if (isWaterAt(x, z)) return;
    const i = this.scorchIndex++ % MAX_SCORCH;
    this.scorchMarks.setMatrixAt(i, pose(x, heightAt(x, z) + 0.07, z, size, 1, size, 0, rnd() * 7));
    this.scorchMarks.instanceMatrix.needsUpdate = true;
    if (size >= CRATERS.from) this.crater(x, z, Math.min(9, size * CRATERS.scale));
  }

  /* ---------- Dauereffekte, abgeleitet aus dem Spielzustand ---------- */

  /** `alpha`: Anteil zwischen letztem und aktuellem Simulationsschritt. */
  update(w: World, dt: number, alpha: number, pointScale: number): void {
    this.world = w;
    this.drawCraters(dt);
    if (dt > 0) {
      for (const u of w.units) if (isVisibleAt(w, u.x, u.z)) this.unitTrail(w, u, dt);
      for (const b of w.buildings) if (isVisibleAt(w, b.x, b.z)) this.buildingSmoke(b, COUNTRIES[w.countries[b.team]].look, dt);
      this.repairSparks(w, dt);
      this.updateBlasts(dt);
      this.drawFlares(dt);
    }
    this.drawGlows(dt);
    this.drawTracers(w, dt, alpha);
    this.beams.update(dt);
    this.drawProjectiles(w, dt, alpha);
    this.drawDebris(dt);
    this.doomsday.update(w, dt);
    this.time += dt;
    this.drawFields(w, dt);
    this.drawSmokes(w, dt);
    this.drawWindows(dt);
    this.drawAlight(w, dt);
    this.flames.update(this.time);
    this.ribbons.update(dt);
    this.fountains.update(dt);
    this.fireballs.update(dt);
    this.firelight.update(dt, this.look);
    this.smoke.update(dt, pointScale);
    this.fire.update(dt, pointScale);
  }

  setQuality(level: QualityLevel): void {
    this.flames.most = QUALITY[level].flames;
    this.ribbons.share = TRAILS.share[level];
  }

  /** Flamme an einer Stelle, für dieses Bild. */
  burnAt(x: number, y: number, z: number, size: number, strength: number, seed: number): void {
    this.flames.add(x, y - 0.05, z, size * 1.7, size * 2.2, Math.abs(seed) % 1, strength);
  }

  /** Wer im Feuer steht oder vom Flammenwerfer getroffen wurde, brennt noch einen Moment weiter. */
  private drawAlight(w: World, dt: number): void {
    const fires = w.hazards.filter((h) => h.kind === 'feuer');
    for (const u of w.units) {
      if (u.dead || u.y > 3) continue;
      let left = this.alight.get(u) ?? 0;
      if (fires.some((h) => Math.hypot(u.x - h.x, u.z - h.z) < h.radius)) left = ALIGHT;
      if (left <= 0) continue;
      this.alight.set(u, left - dt);
      if (!isVisibleAt(w, u.x, u.z)) continue;
      const strength = Math.min(1, left / 0.8);
      if (u.def.armor === 'infantry') {
        this.burnAt(u.x, u.y + 0.1, u.z, 0.95, strength, u.id * 0.37);
        if (dt > 0 && chance(5, dt)) this.smoke.add(u.x, u.y + 2, u.z, mid() * 0.4, 1.8, mid() * 0.4, 0.9 + rnd() * 0.5, 0.35, 1.3, [0.09, 0.08, 0.075, 0.42]);
      } else {
        const [sin, cos] = [Math.sin(u.heading), Math.cos(u.heading)];
        for (const [side, along, k] of [[-0.75, 0.9, 0.9], [0.8, -0.4, 1.1], [-0.3, -1.4, 0.8]] as const) this.burnAt(u.x + cos * side + sin * along, u.y + 0.9, u.z - sin * side + cos * along, k, strength * 0.9, u.id * 0.37 + along);
        if (dt > 0 && chance(6, dt)) this.smoke.add(u.x, u.y + 2.6, u.z, mid() * 0.5, 2.2, mid() * 0.5, 1.4 + rnd() * 0.6, 0.7, 2.6, [0.08, 0.07, 0.065, 0.45]);
      }
    }
  }

  /** Wurfbecher: kleine Granaten fliegen im Fächer voraus und platzen zu Nebel. */
  private smokeVolley(u: Unit, x: number, z: number): void {
    const y = u.y + 1.9;
    this.fire.add(u.x, y, u.z, 0, 0, 0, 0.08, 1.6, 0.8, [1, 0.86, 0.6, 0.9], { sprite: SPRITE.flash });
    for (let i = 0; i < 8; i++) {
      const a = u.turret + ((i - 3.5) / 3.5) * 1.1;
      const v = 11 + rnd() * 3;
      this.smoke.add(u.x, y, u.z, Math.sin(a) * v, 3.5 + rnd() * 2, Math.cos(a) * v, 0.55, 0.25, 1.1, [0.93, 0.93, 0.92, 0.8], { gravity: 9 });
    }
    for (let i = 0; i < 26; i++) {
      const [a, r] = [rnd() * Math.PI * 2, Math.sqrt(rnd()) * SMOKE.radius * 0.8];
      this.smoke.add(x + Math.cos(a) * r, heightAt(x, z) + 0.6 + rnd() * 1.4, z + Math.sin(a) * r, Math.cos(a) * 1.6, 0.5 + rnd() * 0.5, Math.sin(a) * 1.6, 2.2 + rnd() * 1.6, 0.8, 4.6, [0.9, 0.9, 0.89, 0.85]);
    }
  }

  /** Stehende Nebelwände quellen nach, bis sie sich auflösen. */
  private drawSmokes(w: World, dt: number): void {
    for (const s of w.smokes) {
      if (dt <= 0 || w.time - s.from < 0.4 || s.until - w.time < 1.2 || !isVisibleAt(w, s.x, s.z)) continue;
      for (let i = 0; i < 2; i++) {
        if (!chance(8 * Math.min(1, this.smoke.room * 2), dt)) continue;
        const [a, r] = [rnd() * Math.PI * 2, Math.sqrt(rnd()) * s.radius * 0.82];
        this.smoke.add(s.x + Math.cos(a) * r, heightAt(s.x, s.z) + 0.7 + rnd() * 1.6, s.z + Math.sin(a) * r, 0.5 + mid() * 0.5, 0.25 + rnd() * 0.3, mid() * 0.5, 2.6 + rnd() * 1.2, 2.2, 5.2, [0.9, 0.9, 0.89, 0.72]);
      }
    }
  }

  /** Brennender Boden nach Napalm und Brandbomben. */
  private drawFields(w: World, dt: number): void {
    for (const h of w.hazards) {
      if (h.kind !== 'feuer') continue;
      const since = (this.lit.get(h) ?? 0) + dt;
      this.lit.set(h, since);
      if (!isVisibleAt(w, h.x, h.z)) continue;
      // Viele Flächen übereinander teilen sich die Flammen
      const near = w.hazards.filter((o) => o.kind === 'feuer' && Math.hypot(o.x - h.x, o.z - h.z) < h.radius * 1.2).length;
      this.flames.field(h.x, h.z, h.radius, (h.x * 0.37 + h.z * 0.73) % 1, Math.min(1, since / FLAMES.spread), Math.min(1, h.left / FLAMES.fadeSeconds), heightAt, Math.max(0.32, 1 / Math.sqrt(near)));
      // Ein Brandfeld glüht ständig
      if (dt > 0 && chance(9 / near, dt)) this.firelight.add(h.x, h.z, h.radius * 2.6, 0.35, 0.75);
      if (dt > 0 && chance(1.4, dt)) this.glow(h.x + mid() * h.radius, h.z + mid() * h.radius, h.radius * 2, 0.3);
      // Glutfunken steigen auf
      if (dt > 0 && chance(5, dt)) this.fire.add(h.x + mid() * h.radius * 1.4, heightAt(h.x, h.z) + 1 + rnd() * 1.5, h.z + mid() * h.radius * 1.4, mid() * 1.4, 2.6 + rnd() * 2.6, mid() * 1.4, 1.1 + rnd() * 0.9, 0.16, 0.05, [1, 0.6, 0.2, 1], { sprite: 0 });
    }
  }

  private unitTrail(w: World, u: Unit, dt: number): void {
    const { x, z } = u;
    if (u.stun > 0 && chance(14, dt)) this.electric(x + mid() * u.radius, u.y + 1 + rnd(), z + mid() * u.radius);
    if (u.fall > 0 && !u.onRope) {
      this.fire.add(x, u.y + 3, z, 0, 0, 0, 0.05, 3, 3, [0.9, 0.85, 0.7, 0.35]);
      return;
    }
    if (u.def.armor !== 'infantry' && u.hp < u.maxHp * 0.45 && chance(9, dt)) {
      this.smoke.add(x, u.y + 1.6, z, mid(), 2, mid(), 1.3, 0.6, 2.2, [0.16, 0.14, 0.13, 0.55]);
    }
    // Brennendes Flugdeck: mehrere Brandherde, schwarze Säulen und Glut
    if (u.ablaze) {
      const [sin, cos] = [Math.sin(u.heading), Math.cos(u.heading)];
      const { width, length } = u.def.body;
      for (const [k, side, ahead] of [[0, 0.16, -0.36], [1, -0.2, -0.12], [2, 0.24, 0.14], [3, -0.1, 0.33]] as const) {
        const [dx, dz] = [side * width, ahead * length];
        const [fx, fz] = [x + cos * dx + sin * dz, z - sin * dx + cos * dz];
        const y = u.y + DECK.height - 0.7;
        if (chance(16, dt)) this.fire.add(fx + mid() * 1.6, y, fz + mid() * 1.6, mid() * 0.5, 2.2 + rnd() * 1.6, mid() * 0.5, 0.5 + rnd() * 0.3, 1.5, 0.3, [1, 0.5 + rnd() * 0.15, 0.14, 0.9]);
        if (chance(5, dt)) this.smoke.add(fx + mid(), y + 1.4, fz + mid(), 0.7 + mid() * 0.5, 2.6 + rnd(), mid() * 0.5, 2.6 + rnd(), 1, 4.4, [0.09, 0.08, 0.08, 0.5]);
        if (k === Math.floor(this.time * 3) % 4) this.glow(fx, fz, 7, 0.08);
      }
    }
    // Schweißfunken oder grünes Leuchten, während die Einheit versorgt wird
    if (u.boost && w.time < u.ledUntil && chance(5, dt)) {
      this.fire.add(x + mid() * u.radius * 1.6, u.y + 0.3, z + mid() * u.radius * 1.6, 0, 1.6, 0, 0.7, 0.42, 0.1, u.boost === 'schild' ? [0.35, 0.75, 1, 0.9] : [1, 0.45, 0.2, 0.9]);
    }
    if (w.time - u.healedAt < 0.15 && u.y < 3) {
      if (u.def.armor === 'infantry') {
        if (chance(5, dt)) this.fire.add(x + mid() * 0.7, u.y + 0.6 + rnd(), z + mid() * 0.7, 0, 1.2, 0, 0.9, 0.3, 0.12, [0.4, 1, 0.6, 0.9]);
      } else if (chance(3.5, dt)) this.sparks(x + mid() * u.def.body.width, u.y + 0.8 + rnd() * 0.8, z + mid() * u.def.body.length * 0.7, 5);
    }
    if (u.order === 'harvest' && u.oreIndex >= 0 && !u.unloading && u.speed === 0 && chance(6, dt)) {
      const o = w.ore[u.oreIndex]!;
      if (Math.hypot(o.x - x, o.z - z) < HARVEST.reach + 0.2) {
        this.smoke.add(o.x, 0.8, o.z, mid(), 1.4, mid(), 0.6, 0.4, 1.2, [0.75, 0.66, 0.5, 0.35]);
      }
    }
  }

  private buildingSmoke(b: Building, look: Look, dt: number): void {
    if (b.stun > 0 && chance(24, dt)) this.electric(b.x + mid() * b.radius * 1.6, b.y + 1 + rnd() * b.def.height * 0.6, b.z + mid() * b.radius * 1.6);
    if (!b.done) {
      if (b.type === 'mauer' && !(b.progress > 0 && chance(8, dt))) return;
      if (chance(24, dt)) {
        const a = rnd() * 7;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        this.smoke.add(b.x + c * b.radius, 0.4, b.z + s * b.radius, c, 1, s, 1, 1, 2.6, [0.86, 0.7, 0.5, 0.35]);
      }
      // Schweißfunken am Gerüst
      if (b.progress > 0.12 && b.progress < 0.85 && chance(5, dt)) {
        const list = SITES[b.type].scaffolds;
        const s = list[Math.floor(rnd() * list.length)] ?? { x: rnd() < 0.5 ? -1.35 : 1.35, z: -0.95, width: 2, depth: 2, to: 4.4 };
        const edge = rnd() < 0.5;
        const [sx, sz] = edge ? [mid() * s.width, (rnd() < 0.5 ? -0.5 : 0.5) * s.depth] : [(rnd() < 0.5 ? -0.5 : 0.5) * s.width, mid() * s.depth];
        const [x, z] = onSite(b, s.x + sx, s.z + sz);
        this.sparks(x, b.y + 0.5 + rnd() * b.progress * (s.to - 0.4) * scaleOf(b), z, 4);
      }
      return;
    }
    this.workSmoke(b, dt);
    const plumes = b.type === 'kraftwerk' ? (PLUMES[look] ?? COOLING_TOWERS) : [];
    if (plumes.length && chance(5, dt)) {
      const [side, y, ahead, color] = plumes[Math.floor(rnd() * plumes.length)]!;
      const [x, z] = onSite(b, side, ahead);
      const wide = plumes === COOLING_TOWERS ? 1 : 0.55;
      this.smoke.add(x, b.y + y * scaleOf(b), z, 0.5, 1.7, 0, 2.6, wide * scaleOf(b), 3.4 * wide * scaleOf(b), color);
    }
    if (b.type === 'raffinerie' && look !== 'grf' && chance(4, dt)) {
      const [x, z] = onSite(b, -3, -2.85);
      this.smoke.add(x, b.y + 5.9 * scaleOf(b), z, 0.6, 1.6, 0, 2, 0.5, 2, [0.35, 0.32, 0.3, 0.4]);
    }
    if (b.hp < b.maxHp * 0.55 && chance(12, dt)) {
      const x = b.x + mid() * b.radius;
      const z = b.z + mid() * b.radius;
      this.smoke.add(x, 3, z, 0.3, 2.4, 0, 2, 1, 3.4, [0.15, 0.13, 0.12, 0.6]);
      if (b.hp < b.maxHp * 0.3) this.fire.add(x, 2.8, z, 0, 2, 0, 0.5, 1.6, 0.5, [1, 0.5, 0.12, 0.8]);
    }
  }

  /** Feuerschalen der GRF, glühender Schmelzofen, Funken aus arbeitenden Fabriken. */
  private workSmoke(b: Building, dt: number): void {
    for (const [side, y, ahead, size] of FIRES[b.def.name] ?? []) {
      const [x, z] = onSite(b, side, ahead);
      if (chance(16, dt)) this.fire.add(x + mid() * 0.15, b.y + y * scaleOf(b), z + mid() * 0.15, 0, 1.3 + rnd() * 0.9, 0, 0.35 + rnd() * 0.25, 0.55 * size, 0.16, [1, 0.55 + rnd() * 0.15, 0.16, 0.85]);
      if (chance(1.6, dt)) this.smoke.add(x, b.y + y * scaleOf(b) + 0.7, z, 0.3, 1.5, 0, 1.6, 0.3 * size, 1.5 * size, [0.22, 0.2, 0.18, 0.28]);
    }
    if (!b.queue.length) return;
    if (b.type === 'fabrik') {
      const [x, z] = onSite(b, mid() * 3, 0.6 + mid() * 2);
      if (chance(2.4, dt)) this.sparks(x, b.y + 1 + rnd(), z, 6);
      const [cx, cz] = onSite(b, rnd() < 0.5 ? -2.9 : 2.9, -3.1);
      if (chance(4, dt)) this.smoke.add(cx, b.y + 5.9 * scaleOf(b), cz, 0.6, 1.7, 0, 2.2, 0.5, 2.2, [0.3, 0.28, 0.26, 0.42]);
    } else if (b.type === 'werft' && chance(2.4, dt)) {
      const [x, z] = onSite(b, mid() - 2.3, mid() * 3);
      this.sparks(x, b.y + 1.3, z, 6);
    }
  }

  wreckSmoke(x: number, z: number, dt: number): void {
    if (chance(10, dt)) this.smoke.add(x, 1.6, z, 0.3, 2, 0, 1.6, 0.7, 2.6, [0.13, 0.12, 0.11, 0.6]);
  }

  jetExhaust(x: number, y: number, z: number, dt: number): void {
    if (dt <= 0) return;
    // Glut, die an der Düse sitzt, dahinter ein kurzer flackernder Strahl und ein Hauch Rauch
    this.fire.add(x, y, z, 0, 0, 0, 0.045, 0.85 + rnd() * 0.2, 0.7, [1, 0.72, 0.36, 0.9], { sprite: SPRITE.soft });
    if (chance(45, dt)) this.fire.add(x, y, z, mid() * 0.4, 0, mid() * 0.4, 0.09, 0.55, 0.1, [1, 0.45, 0.14, 0.6], { sprite: SPRITE.soft });
    if (chance(7, dt)) this.smoke.add(x, y, z, mid() * 0.4, 0.2, mid() * 0.4, 0.8, 0.25, 1, [0.55, 0.55, 0.56, 0.16]);
  }

  private repairSparks(w: World, dt: number): void {
    for (const f of w.repairFields) {
      if (!chance(30, dt)) continue;
      const a = rnd() * TAU;
      const r = Math.sqrt(rnd()) * (FIELD_REPAIR.levels[f.level]!.radius - 1);
      this.fire.add(f.x + Math.cos(a) * r, 0.3, f.z + Math.sin(a) * r, 0, 2.5, 0, 1, 0.5, 0.2, [0.4, 1, 0.6, 0.8]);
    }
  }

  private updateBlasts(dt: number): void {
    for (let i = this.blasts.length; i--; ) {
      const b = this.blasts[i]!;
      b.delay -= dt;
      if (b.delay > 0) continue;
      this.blasts.splice(i, 1);
      this.explode(b.x, b.y, b.z, b.size, b.kind, b.small);
    }
    for (let i = this.waves.length; i--; ) {
      const v = this.waves[i]!;
      v.delay -= dt;
      if (v.delay > 0) continue;
      this.waves.splice(i, 1);
      this.shockwave(v.x, v.z, v.reach);
    }
  }

  private drawGlows(dt: number): void {
    this.glowBatch.begin();
    for (const g of this.glows) {
      g.life -= dt;
      if (g.life > 0) this.glowBatch.push(pose(g.x, heightAt(g.x, g.z) + 0.12, g.z, g.size, 1, g.size));
    }
    this.glowBatch.end();
    if (this.glows.some((g) => g.life <= 0)) this.glows.splice(0, this.glows.length, ...this.glows.filter((g) => g.life > 0));
  }

  private drawTracers(w: World, dt: number, alpha: number): void {
    this.tracerBatch.begin();
    // Flakgranaten glühen auf dem Weg nach oben
    for (const p of w.projectiles) {
      if (p.kind !== 'flak' || !isVisibleAt(w, p.x, p.z)) continue;
      this.tracerBatch.push(pose(lerp(p.prevX, p.x, alpha), lerp(p.prevY, p.y, alpha), lerp(p.prevZ, p.z, alpha), 1.7, 1.7, 1.9, p.pitch, p.yaw));
    }
    for (let i = this.tracers.length; i--; ) {
      const t = this.tracers[i]!;
      t.life -= dt;
      if (t.life <= 0) {
        this.tracers.splice(i, 1);
        continue;
      }
      const dx = t.tx - t.x;
      const dy = t.ty - t.y;
      const dz = t.tz - t.z;
      const length = Math.hypot(dx, dy, dz) || 1;
      this.tracerBatch.push(
        pose(t.x + dx / 2, t.y + dy / 2, t.z + dz / 2, 1, 1, length * 0.8, -Math.asin(dy / length), Math.atan2(dx, dz)),
      );
    }
    for (let i = this.streaks.length; i--; ) {
      const s = this.streaks[i]!;
      if ((s.life -= dt) <= 0) {
        this.streaks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      const v = Math.hypot(s.vx, s.vy, s.vz);
      this.tracerBatch.push(pose(s.x, s.y, s.z, 1.15, 1.15, 1.35, -Math.asin(s.vy / v), Math.atan2(s.vx, s.vz)));
    }
    this.tracerBatch.end();
  }

  private drawProjectiles(w: World, dt: number, alpha: number): void {
    this.projectileBatch.begin();
    this.rocketBatch.begin();
    this.shellBatch.begin();
    for (const p of w.projectiles) {
      const x = lerp(p.prevX, p.x, alpha);
      const y = lerp(p.prevY, p.y, alpha);
      const z = lerp(p.prevZ, p.z, alpha);
      if (!isVisibleAt(w, x, z)) {
        this.trails.delete(p);
        continue;
      }
      if (p.kind === 'flak') continue;
      if (p.kind === 'cannon' || p.kind === 'tower') {
        this.projectileBatch.push(pose(x, y, z, 0.8, 0.8, 2.6, p.pitch, p.yaw));
        if (chance(30, dt)) this.smoke.add(x, y, z, 0, 0.2, 0, 0.35, 0.2, 0.7, [0.8, 0.76, 0.7, 0.22]);
      } else if (p.kind === 'artillery' || p.kind === 'mortar') {
        const size = p.kind === 'mortar' ? 0.55 : 1;
        this.shellBatch.push(pose(x, y, z, size, size, size, p.pitch, p.yaw));
        this.trail(p, x, y, z, 1.6, [0.72, 0.69, 0.64, 0.2], 0.25, 1.1, 0.8);
      } else if (p.kind === 'torpedo') {
        if (y > SEA_LEVEL + 0.35) this.shellBatch.push(pose(x, y, z, 1.5, 1.5, 2.6, p.pitch, p.yaw));
        else {
          // Unter Wasser sieht man nur die Blasenspur
          if (!this.trails.has(p)) {
            this.trails.set(p, { x, y, z });
            this.splashdown(x, z, 0.6);
          }
          this.ribbons.extend(p, x, SEA_LEVEL + 0.16, z, 1.15, TRAILS.life.wake * 1.5, [0.93, 0.99, 1, 0.9]);
          // Der Rücken schimmert dicht unter der Oberfläche durch, vorn wirft er eine kleine Welle auf
          this.shellBatch.push(pose(x, SEA_LEVEL + 0.14, z, 1.5, 0.7, 2.8, 0, p.yaw));
          if (chance(34, dt)) this.smoke.add(x + Math.sin(p.yaw) * 1.1 + mid() * 0.5, SEA_LEVEL + 0.18, z + Math.cos(p.yaw) * 1.1 + mid() * 0.5, mid() * 0.8, 0.5, mid() * 0.8, 0.7, 0.4, 0.9, FOAM);
          if (chance(16, dt)) this.smoke.add(x + mid() * 0.4, SEA_LEVEL + 0.12, z + mid() * 0.4, mid() * 0.4, 0.25, mid() * 0.4, 0.8, 0.3, 1.1, FOAM);
        }
      } else {
        const big = p.kind === 'ballistic' ? 3 : p.damage > HEAVY_MISSILE ? 2.2 : p.kind === 'sam' ? 1.35 : p.kind === 'salvo' ? 0.95 : 0.8;
        this.rocketBatch.push(pose(x, y, z, big, big, big, p.pitch, p.yaw));
        this.ribbons.extend(p, x - Math.sin(p.yaw) * 0.6 * big, y, z - Math.cos(p.yaw) * 0.6 * big, 0.62 * big, big > 1.3 ? TRAILS.life.big : TRAILS.life.rocket, p.source.team === HUMAN ? this.ownTrail : TRAIL_WHITE);
        if (dt > 0) {
          const back = 0.75 * big;
          const [bx, bz] = [x - Math.sin(p.yaw) * back, z - Math.cos(p.yaw) * back];
          this.fire.add(bx, y, bz, mid(), 0, mid(), 0.07, 0.95 * big, 0.35, [1, 0.66, 0.28, 1], { sprite: SPRITE.soft });
          if (rnd() < 0.5) this.glow(bx, bz, 3.4 * big, 0.04);
        }
      }
    }
    this.drawFlak(w, dt);
    this.projectileBatch.end();
    this.shellBatch.end();
    this.bombBatch.begin();
    this.gliderWings.begin();
    this.droneBatch.begin();
    this.drawBombs(w, dt, alpha);
    this.drawInterceptors(w, dt, alpha);
    this.rocketBatch.end();
    this.droneBatch.end();
    this.bombBatch.end();
    this.gliderWings.end();
  }

  /** Farbe der eigenen Raketenspuren aus der Ausrüstungskammer. */
  private ownTrail: Rgba = TRAIL_WHITE;
  setOwnTrail(color: string): void {
    const c = new THREE.Color(color).convertLinearToSRGB();
    this.ownTrail = [c.r, c.g, c.b, 0.8];
  }

  /** Durchgehender Rauchschweif: Abstand der Ballen nach Weg, nicht nach Zeit, sonst reißt er bei niedriger Bildrate. */
  private trail(p: object, x: number, y: number, z: number, gap: number, color: Rgba, from: number, to: number, life: number): void {
    const last = this.trails.get(p);
    if (!last) {
      this.trails.set(p, { x, y, z });
      return;
    }
    const way = Math.hypot(x - last.x, y - last.y, z - last.z);
    const n = Math.min(8, Math.floor(way / gap));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      this.smoke.add(lerp(last.x, x, t), lerp(last.y, y, t), lerp(last.z, z, t), mid() * 0.5, 0.35 + rnd() * 0.3, mid() * 0.5, life * (0.75 + rnd() * 0.5), from, to, color);
    }
    if (n) Object.assign(last, { x, y, z });
  }

  /* ---------- Raketen und Abwehr ---------- */

  /** Schon gestartete Raketen, damit der Startrauch nur einmal kommt. */
  private readonly launched = new WeakSet<object>();

  /** Rakete auf ihrer Flugbahn, mit Triebwerk und stehendem Rauchband. */
  private drawMissile(w: World, b: Bomb, t: number, dt: number): void {
    const { seconds } = b.path!;
    if (t > seconds) return;
    const { size } = MISSILES[b.kind as MissileKind];
    const [x, y, z] = missileAt(b, t);
    if (!this.launched.has(b)) {
      this.launched.add(b);
      if (isVisibleAt(w, x, z)) this.launchPuff(x, y, z, b.kind === 'drohne' ? 0.5 : size * 1.3);
    }
    // Hoch am Himmel sieht man sie auch über unerforschtem Gelände
    if (y < heightAt(b.x, b.z) + 7 && !isVisibleAt(w, x, z)) return;
    const [nx, ny, nz] = missileAt(b, Math.max(0, t - 0.06));
    const [dx, dy, dz] = [nx - x, ny - y, nz - z];
    const flat = Math.hypot(dx, dz);
    const way = Math.hypot(flat, dy) || 1;
    const [pitch, yaw] = [-Math.atan2(dy, flat), Math.atan2(dx, dz)];
    if (b.kind === 'drohne') {
      this.droneBatch.push(pose(x, y, z, 1.15, 1.15, 1.15, pitch * 0.8, yaw, Math.sin(this.time * 3 + b.x) * 0.25));
      if (chance(14, dt)) this.smoke.add(x, y, z, 0, 0.2, 0, 0.6, 0.2, 0.7, [0.7, 0.68, 0.64, 0.3]);
      return;
    }
    this.rocketBatch.push(pose(x, y, z, size, size, size * 1.25, pitch, yaw));
    const [ex, ey, ez] = [x - (dx / way) * size, y - (dy / way) * size, z - (dz / way) * size];
    this.ribbons.extend(b, ex, ey, ez, 0.42 * size, SKY_HIT.life, b.team === HUMAN ? this.ownTrail : TRAIL_WHITE, SKY_HIT.step);
    if (dt <= 0) return;
    const boost = t > seconds * 0.8 ? 1.7 : 1;
    this.fire.add(ex, ey, ez, mid(), mid(), mid(), 0.08, 1.15 * size * boost, 0.4 * size, [1, 0.68, 0.3, 1], { sprite: SPRITE.soft });
    this.fire.add(ex - (dx / way) * size * 0.5, ey - (dy / way) * size * 0.5, ez - (dz / way) * size * 0.5, 0, 0, 0, 0.07, 0.7 * size * boost, 0.2, [1, 0.45, 0.12, 0.8], { sprite: SPRITE.soft });
    // Kurz vor dem Einschlag leuchtet der Boden schon
    if (t < 0.7) this.glow(b.x, b.z, 5 * size * (1 - t), 0.05);
  }

  /** Schlanke Abfangraketen: ein heller Strich, der sich zum Ziel hin krümmt. */
  private drawInterceptors(w: World, dt: number, alpha: number): void {
    for (const i of w.interceptors) {
      const t = Math.max(0, i.t + (1 - alpha) * TICK);
      const [x, y, z] = interceptorAt(i, t);
      if (y < 7 && !isVisibleAt(w, x, z)) continue;
      const [nx, ny, nz] = interceptorAt(i, t - 0.05);
      const [dx, dy, dz] = [nx - x, ny - y, nz - z];
      const flat = Math.hypot(dx, dz);
      const s = i.size;
      this.rocketBatch.push(pose(x, y, z, s, s, s * 1.4, -Math.atan2(dy, flat), Math.atan2(dx, dz)));
      this.ribbons.extend(i, x, y, z, 0.34 * s, SKY_HIT.thinLife, i.team === HUMAN ? this.ownTrail : TRAIL_WHITE, SKY_HIT.thin);
      if (dt > 0) this.fire.add(x, y, z, mid(), 0, mid(), 0.06, 1.1 * s, 0.4, [1, 0.82, 0.5, 1], { sprite: SPRITE.soft });
    }
  }

  /** Start: Feuerstoß und Rauch, der seitlich über die Rampe quillt. */
  private launchPuff(x: number, y: number, z: number, s: number): void {
    this.fire.add(x, y, z, 0, 0, 0, 0.14, 3.4 * s, 1.6 * s, [1, 0.82, 0.5, 1], { sprite: SPRITE.flash });
    this.glow(x, z, 9 * s, 0.25);
    const n = Math.round((s > 1.5 ? 26 : 6) * Math.min(1, this.smoke.room * 1.4));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd();
      const v = (1.4 + rnd() * 3.4) * s;
      this.smoke.add(x, y - 0.4, z, Math.cos(a) * v, 0.5 + rnd() * s, Math.sin(a) * v, 1.3 + rnd() * 1.4 * Math.min(2, s), 0.6 * s, 2.4 * s, [0.84, 0.81, 0.76, 0.5]);
    }
    if (s > 1.5) this.shake += 0.12 * Math.max(0, 1 - Math.hypot(x - this.look.x, z - this.look.z) / 45);
  }

  /** Treffer am Himmel: Feuerball, dunkle Wolke, die stehen bleibt, und glühende Trümmer, die im Bogen herunterregnen. */
  private skyHit(x: number, y: number, z: number, size: number): void {
    const s = SKY_HIT.base + SKY_HIT.each * size;
    const room = Math.min(1, this.smoke.room * 1.4);
    this.onExplosion(x, z, Math.min(1.6, s * 0.7), true);
    this.fire.add(x, y, z, 0, 0, 0, 0.12, 8 * s, 4 * s, [1, 0.93, 0.7, 1], { sprite: SPRITE.flash });
    this.fireballs.add('feuerball', x, y - s, z, 4.2 * s, 1.15 + 0.2 * s);
    this.blasts.push({ x: x + mid() * s * 2, y: y + mid() * s, z: z + mid() * s * 2, size: 0.55 * s, delay: 0.09, small: true, kind: 'oelbrand' });
    this.glow(x, z, 12 * s, 0.22);
    this.sparks(x, y, z, Math.round(9 * s));
    for (let i = 0; i < SKY_HIT.puffs * room; i++) {
      const a = rnd() * TAU;
      const r = rnd() * 1.4 * s;
      const tone = 0.1 + rnd() * 0.12;
      this.smoke.add(x + Math.cos(a) * r, y + mid() * s, z + Math.sin(a) * r, Math.cos(a) * 0.9, 0.35 + mid() * 0.4, Math.sin(a) * 0.9, SKY_HIT.cloud * (0.7 + rnd() * 0.6), 1.3 * s, 3.1 * s, [tone * 1.25, tone * 1.05, tone * 0.85, 0.72]);
    }
    for (let i = 0; i < SKY_HIT.debris * Math.min(1.6, 0.6 + size * 0.35) && this.debris.length < 170; i++) {
      const a = rnd() * TAU;
      const v = (3 + rnd() * 9) * Math.sqrt(s);
      this.debris.push({ x, y, z, vx: Math.cos(a) * v, vy: 1 + rnd() * 7, vz: Math.sin(a) * v, life: 1.5 + rnd() * 1.4, angle: rnd() * 7, size: 0.24 + rnd() * 0.42, burning: true, sky: true });
    }
  }

  /** Fallende Geschosse der Superwaffen. */
  private drawBombs(w: World, dt: number, alpha: number): void {
    for (const b of w.bombs) {
      if ((b.kind === 'jet' && !b.from) || b.kind === 'strahl' || b.kind === 'orbital' || (!b.path && !isVisibleAt(w, b.x, b.z))) continue;
      const t = b.t + (1 - alpha) * TICK;
      if (b.path) {
        this.drawMissile(w, b, t, dt);
        continue;
      }
      // Noch nicht unterwegs
      if (!b.from && b.kind !== 'jet' && t > FALL_SECONDS[b.kind]) continue;
      if (b.drop) {
        // Erst waagerecht mit dem Schwung des Flugzeugs, dann kippt die Nase nach unten
        const [x, y, z] = bombAt(b, t);
        const [nx, ny, nz] = bombAt(b, t - 0.03);
        const flat = Math.hypot(nx - x, nz - z);
        const size = b.kind === 'napalm' ? 1.3 : 1.15;
        // Dünner heller Schweif, damit man sie auch von weit oben fallen sieht
        this.ribbons.extend(b, x, y, z, 0.32, 1.1, [0.95, 0.96, 0.98, 0.5]);
        const [tilt, course] = [Math.atan2(y - ny, flat || 1e-3), Math.atan2(b.x - b.drop.x, b.z - b.drop.z)];
        this.bombBatch.push(pose(x, y, z, size, size, size, tilt, course));
        // Gleitbomben der Jets klappen kurz nach dem Ausklinken Flügel aus
        const open = clamp((b.drop.seconds - t - JET.glider.after) / JET.glider.unfold, 0, 1);
        if (b.kind === 'jet' && open > 0) this.gliderWings.push(pose(x, y + 0.12, z, open * 1.35, 1.35, 1.35, tilt, course));
        continue;
      }
      const ground = heightAt(b.x, b.z);
      if (b.kind === 'atom') {
        // Fällt am Bremsschirm, darüber glüht das Zielgebiet schon rot
        const fallen = 1 - t / FALL_SECONDS.atom;
        this.bombBatch.push(pose(b.x, ground + 58 * (1 - fallen ** 1.6), b.z, 2.6, 2.6, 2.9, Math.PI / 2));
        this.glow(b.x, b.z, 12 + 26 * fallen, 0.05);
        continue;
      }
      if (b.kind === 'drohne') {
        // Kreist erst über dem Ziel und stürzt dann mit heulendem Motor hinein
        const k = 1 - t / FALL_SECONDS.drohne;
        const a = (b.x * 7.3 + b.z * 3.1) % TAU;
        const turn = a + (1 - k) * 2.2;
        const r = 20 * (1 - k) ** 1.2;
        const [x, z] = [b.x + Math.cos(turn) * r, b.z + Math.sin(turn) * r];
        const y = ground + 13 * Math.min(1, (1 - k) * 1.7);
        this.droneBatch.push(pose(x, y, z, 1, 1, 1, k > 0.4 ? 0.75 : 0.1, Math.atan2(b.x - x, b.z - z), 0.4 * (1 - k)));
        if (chance(26, dt)) this.smoke.add(x, y, z, 0, 0.2, 0, 0.6, 0.2, 0.7, [0.7, 0.68, 0.64, 0.3]);
        continue;
      }
      if (b.kind === 'jet' || b.kind === 'bombe' || b.kind === 'napalm') {
        const fallen = 1 - t / FALL_SECONDS.bombe;
        const small = b.kind === 'napalm' ? 1 : 0.62;
        this.bombBatch.push(pose(b.x, ground + (b.from ?? SORTIES.bomber.height) * (1 - fallen * fallen), b.z, small, small, small, Math.PI / 2 - 0.5 * (1 - fallen)));
        continue;
      }
      // Kommt schräg aus der Richtung der eigenen Basis
      const side = strikeDirection(w, b.team);
      const rocket = b.kind === 'rakete' || b.kind === 'gift' || b.kind === 'taktik';
      if (b.kind === 'hyper' && dt > 0) {
        // Glühender Strich mit weißem Kondensstreifen
        const [hx, hy, hz] = [b.x + side * 95 * t, ground + 130 * t, b.z - side * 95 * t];
        for (let i = 0; i < 10; i++) {
          const k = i * 0.012;
          this.fire.add(hx + side * 95 * k, hy + 130 * k, hz - side * 95 * k, 0, 0, 0, 0.12, 2.6 - i * 0.2, 0.8, [1, 0.8 - i * 0.03, 0.5, 1]);
          this.smoke.add(hx + side * 95 * k, hy + 130 * k, hz - side * 95 * k, mid(), 0, mid(), 1.3, 0.8, 2.6, [0.9, 0.92, 0.95, 0.4]);
        }
        this.glow(b.x, b.z, 12, 0.05);
        continue;
      }
      const size = b.kind === 'taktik' ? 3.2 : b.kind === 'gift' ? 2 : 1;
      const [slope, speed] = rocket ? [17, 42] : [26, 120];
      const [x, y, z] = [b.x + side * slope * t, ground + speed * t, b.z - side * slope * t];
      if (rocket) {
        this.bombBatch.push(pose(x, y, z, 0.8 * size, 0.8 * size, 1.5 * size, Math.atan2(speed, slope * 1.41), Math.atan2(-side, side)));
        if (chance(50, dt)) this.smoke.add(x, y, z, 0, 0.3, 0, 0.9 * size, 0.5 * size, 1.6 * size, WHITE_SMOKE);
        if (chance(40, dt)) this.fire.add(x, y + 0.6, z, 0, 0, 0, 0.12, 1.4, 0.5, [1, 0.65, 0.25, 0.9]);
      } else if (dt > 0) {
        this.fire.add(x, y, z, 0, 0, 0, 0.1, 12, 9, [1, 0.95, 0.85, 1]);
        for (let i = 0; i < 7; i++) {
          const back = (i / 7) * 0.09;
          this.fire.add(x + side * slope * back, y + speed * back, z - side * slope * back, mid(), 0, mid(), 0.5, 5.5 - i * 0.4, 1.5, [1, 0.72, 0.36, 0.8]);
        }
        this.smoke.add(x, y + 4, z, mid(), 0, mid(), 2.5, 2, 6, [0.5, 0.45, 0.4, 0.4]);
        this.glow(b.x, b.z, 30 * (1 - t / FALL_SECONDS.einschlag) + 6, 0.05);
      }
    }
  }

  private drawDebris(dt: number): void {
    this.debrisBatch.begin();
    for (let i = this.debris.length; i--; ) {
      const d = this.debris[i]!;
      d.life -= dt;
      if (d.life <= 0) {
        this.debris.splice(i, 1);
        continue;
      }
      d.vy -= (d.sky ? 15 : 22) * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      if (d.y < 0.2) {
        d.y = 0.2;
        d.vy *= -0.3;
        d.vx *= 0.6;
        d.vz *= 0.6;
      }
      if (d.sky && d.y > 0.6) {
        const v = Math.hypot(d.vx, d.vy, d.vz) || 1;
        for (let k = 0; k < 3; k++) this.fire.add(d.x - (d.vx / v) * k * 0.55, d.y - (d.vy / v) * k * 0.55, d.z - (d.vz / v) * k * 0.55, 0, 0, 0, 0.09, 0.95 - k * 0.2, 0.15, [1, 0.72 - k * 0.16, 0.3 - k * 0.08, 0.95 - k * 0.2], { sprite: SPRITE.soft });
        if (chance(16, dt)) this.smoke.add(d.x, d.y, d.z, 0, 0.3, 0, 0.9, 0.25, 0.8, [0.2, 0.18, 0.16, 0.4]);
      } else if (d.burning && d.y > 0.4 && chance(38, dt)) {
        this.smoke.add(d.x, d.y, d.z, mid(), 0.4, mid(), 0.7 + rnd() * 0.4, 0.35, 1.2, [0.16, 0.14, 0.12, 0.5]);
        if (d.life > 0.7) this.fire.add(d.x, d.y, d.z, 0, 0, 0, 0.18, 0.7, 0.2, [1, 0.5, 0.15, 0.8]);
      }
      this.debrisBatch.push(pose(d.x, d.y, d.z, d.size, d.size, d.size, d.angle + d.life * 5, d.angle));
    }
    this.debrisBatch.end();
  }
}


/** Unregelmäßiger Splitter für Trümmer. */
function shard(): THREE.BufferGeometry {
  const g = new THREE.TetrahedronGeometry(0.42, 1);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 1.1, p.getY(i) * 0.35 + p.getX(i) * 0.2, p.getZ(i) * 0.8);
  g.computeVertexNormals();
  return g;
}

/** Lenkrakete: schlanker Körper, Spitze, vier Flossen. Zeigt nach +z. */
function rocketShape(): THREE.BufferGeometry {
  const body = new THREE.LatheGeometry([[0, -0.72], [0.085, -0.72], [0.1, -0.6], [0.1, 0.42], [0.06, 0.66], [0, 0.78]].map(([r, y]) => new THREE.Vector2(r, y)), 9).rotateX(Math.PI / 2);
  const parts: THREE.BufferGeometry[] = [body.toNonIndexed()];
  for (let i = 0; i < 4; i++) for (const [z, s] of [[-0.55, 0.34], [0.12, 0.2]] as const) parts.push(new THREE.BoxGeometry(0.025, s, 0.26).translate(0, s / 2 + 0.05, z).rotateZ((i * Math.PI) / 2 + 0.785).toNonIndexed());
  const merged = new THREE.BufferGeometry();
  for (const name of ['position', 'normal'] as const) merged.setAttribute(name, new THREE.BufferAttribute(new Float32Array(parts.flatMap((g) => [...g.getAttribute(name).array])), 3));
  return merged;
}

/** Bombe mit Spitze und Leitwerk, zeigt nach +z. */
function bombShape(): THREE.BufferGeometry {
  const profile = [[0, -0.95], [0.3, -0.95], [0.12, -0.55], [0.27, -0.2], [0.27, 0.45], [0.16, 0.8], [0, 0.95]];
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 10).rotateX(Math.PI / 2);
}

function scorchTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 31);
  g.addColorStop(0, 'rgba(20,12,8,.85)');
  g.addColorStop(0.5, 'rgba(30,18,12,.5)');
  g.addColorStop(1, 'rgba(30,18,12,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function glowTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,.55)');
  g.addColorStop(0.4, 'rgba(255,255,255,.2)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/** Kleine Angriffsdrohne: Deltaflügel, Rumpf, Seitenflossen und Propeller am Heck. Zeigt nach +z. */
function droneShape(): THREE.BufferGeometry {
  const wing = new THREE.BufferGeometry();
  const [n, l, r] = [[0, 0, 1.25], [-1.25, 0, -0.75], [1.25, 0, -0.75]];
  wing.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...n!, ...r!, ...l!].flat()), 3));
  wing.computeVertexNormals();
  const parts = [
    wing,
    new THREE.CylinderGeometry(0.16, 0.2, 1.9, 8).rotateX(Math.PI / 2).toNonIndexed(),
    new THREE.SphereGeometry(0.17, 8, 6).translate(0, 0, 0.98).toNonIndexed(),
    new THREE.BoxGeometry(0.7, 0.03, 0.08).translate(0, 0, -1).toNonIndexed(),
    ...[-1.2, 1.2].map((x) => new THREE.BoxGeometry(0.04, 0.42, 0.42).translate(x, 0.1, -0.72).toNonIndexed()),
  ];
  const merged = new THREE.BufferGeometry();
  for (const name of ['position', 'normal'] as const) merged.setAttribute(name, new THREE.BufferAttribute(new Float32Array(parts.flatMap((g) => [...g.getAttribute(name).array])), 3));
  return merged;
}
