/** Die 3D-Ansicht: hält alle Teile der Darstellung zusammen und zeichnet ein Bild. */
import { Trenches } from './trenches';
import { HUMAN } from '../core/player';
import { Crowd } from './crowd';
import { FLAK } from '../data/flak';
import { BUILDINGS } from '../data/buildings';
import { type Daytime, DAYTIMES } from '../data/light';
import { Birds } from './birds';
import { Lamps } from './lamps';
import { gustAt } from './animated/flags';
import { RunwayLights } from './runwayLights';
import { Forklifts } from './forklifts';
import { Searchlights } from './searchlights';
import { facingAngle } from '../core/facing';
import { hullOutline } from '../core/hull';
import { lerpAngle, wrapAngle } from '../core/math';
import { SEA_LEVEL } from '../data/map';
import type { UnitType } from '../data/units';
import * as THREE from 'three';
import type { Session } from '../app/session';
import type { Look } from '../data/construction';
import type { Route } from '../app/paradeRoute';
import { COUNTRIES, type CountryType } from '../data/countries';
import type { Parade } from './parade';
import { CLIMATES } from '../data/climate';
import { heightAt, MAP, mapType } from '../map/terrain';
import { whyNotHere } from '../sim/placement';
import type { GameEvent, Unit, World } from '../sim/types';
import { Effects, type ExplosionListener } from './effects';
import { EntityRenderer } from './entities';
import { ContactShadows } from './contact';
import { Yards } from './yards';
import { Foundations } from './foundations';
import { resetFog, driftClouds, setHaze, setHazeDistance, updateFog } from './fog';
import { InstanceBatch, pose } from './instances';
import type { Model, ModelAssets, ModelName } from './models/assets';
import { setViewDistance } from './models/detail';
import { drawOverlay, Overlay } from './overlay';
import { Grass } from './grass';
import { Scenery } from './scenery';
import { createEnvironment } from './environment';
import { Stage } from './stage';
import { setEnvironment, setFinish } from './surface';
import { Streets } from './streets';
import { TerrainMesh } from './terrainMesh';
import { WarmUp } from './warmUp';

const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Im Spiel wird nur in jedem so vielten Bild etwas Neues vorbereitet. */
const WARM_EVERY = 3;
/** So oft wird nachgesehen, welche Modelle dazugekommen sind, in Bildern. */
const WANTED_EVERY = 30;
/** Kommt in jeder Partie vor. */
const ALWAYS = ['leben', 'vorrat', 'arbeiter', 'mauer', 'baustelle'];
const skyTone = new THREE.Color();
const GHOST_OK = '#7fd694';
const GHOST_BLOCKED = '#ff5a45';

export class GameView {
  readonly stage: Stage;
  private readonly overlay: Overlay;
  private shownMap = mapType;
  private terrain: TerrainMesh;
  private scenery: Scenery;
  private streets: Streets;
  private grass: Grass;
  private readonly effects: Effects;
  private readonly entities: EntityRenderer;
  private readonly rings: InstanceBatch;
  private readonly ringPaint = new THREE.MeshBasicMaterial({ color: '#9ff0b0', transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  private readonly contacts: ContactShadows;
  private readonly yards: Yards;
  private readonly foundations: Foundations;
  private readonly ghostMaterial = new THREE.MeshStandardMaterial({
    color: GHOST_OK, transparent: true, opacity: 0.6, depthWrite: false,
  });
  private ghostModel: THREE.Group | null = null;
  private ghostType = '';
  private propsDirty = true;
  private shownDaytime: Daytime | null = null;
  private crowd: Crowd | null = null;
  private readonly warmUp: WarmUp;
  private frames = 0;
  private readonly lamps: Lamps;
  private readonly trenches: Trenches;
  private readonly runways: RunwayLights;
  private readonly searchlights: Searchlights;
  private readonly forklifts: Forklifts;
  private readonly birds: Birds;

  private readonly onFell = (x: number, y: number, z: number): void => this.effects.felled(x, y, z);

  constructor(
    canvas: HTMLCanvasElement,
    overlayCanvas: HTMLCanvasElement,
    private readonly models: ModelAssets,
    onExplosion: ExplosionListener,
  ) {
    this.stage = new Stage(canvas);
    this.warmUp = new WarmUp(this.stage.scene);
    this.overlay = new Overlay(overlayCanvas);
    const scene = this.stage.scene;
    setEnvironment(createEnvironment(this.stage.renderer));
    this.terrain = new TerrainMesh(scene, models.arena);
    this.scenery = new Scenery(scene, models.arena, models.models.vorrat, this.onFell);
    this.effects = new Effects(scene, models.arena.blast, models.arena.groundColor, this.stage.look, (x, z, size, small) => {
      if (!small) gustAt(x, z, size);
      onExplosion(x, z, size, small);
      if (!small) this.entities?.shock(x, z, size);
    });
    this.streets = this.createStreets();
    this.grass = new Grass(scene);
    this.entities = new EntityRenderer(scene, this.effects, models, this.stage.inView);
    this.contacts = new ContactShadows(scene);
    this.yards = new Yards(scene);
    this.foundations = new Foundations(scene);
    this.lamps = new Lamps(scene);
    this.trenches = new Trenches(scene);
    this.runways = new RunwayLights(scene);
    this.searchlights = new Searchlights(scene);
    this.forklifts = new Forklifts(scene);
    this.birds = new Birds(scene);
    this.rings = new InstanceBatch(
      scene,
      new THREE.RingGeometry(0.86, 1, 36).rotateX(-Math.PI / 2),
      this.ringPaint,
      { renderOrder: 2 },
    );
  }

  /** Modelle eines nachgeladenen Landes übernehmen. */
  /** Das eigene Land. Seine Modelle springen ein, solange die der anderen noch laden. */
  setStock(look: Look): void {
    this.entities.setStock(look);
  }

  addLook(look: Look): void {
    this.entities.addLook(look);
    this.warmUp.collect();
  }

  addFleet(look: Look, models: Map<string, Model>): void {
    this.entities.addFleet(look, models);
    this.warmUp.collect();
  }

  /** Baut Gelände, Bewuchs und Licht für die geladene Karte neu auf. false = sie steht schon. */
  setMap(): boolean {
    if (this.shownMap === mapType) return false;
    this.shownMap = mapType;
    this.terrain.dispose();
    this.scenery.dispose();
    this.terrain = new TerrainMesh(this.stage.scene, this.models.arena);
    this.scenery = new Scenery(this.stage.scene, this.models.arena, this.models.models.vorrat, this.onFell);
    this.streets.dispose();
    this.streets = this.createStreets();
    this.grass.dispose();
    this.grass = new Grass(this.stage.scene);
    this.grass.setQuality(this.stage.quality);
    this.effects.setQuality(this.stage.quality);
    this.shownDaytime = null;
    this.propsDirty = true;
    return true;
  }

  setDaytime(t: Daytime): void {
    if (this.shownDaytime === t) return;
    this.shownDaytime = t;
    this.stage.setClimate(CLIMATES[MAP.climate], DAYTIMES[t]);
    this.scenery.setTint(DAYTIMES[t].plants);
    setHaze(DAYTIMES[t].haze, DAYTIMES[t].hazeAmount);
    this.entities.setDaylight(skyTone.set(DAYTIMES[t].plants));
    this.terrain.setSky(skyTone.set(DAYTIMES[t].sea));
    this.lamps.setDaytime(t);
    this.runways.setDaytime(t);
    this.effects.setDaylight(DAYTIMES[t].plants);
  }

  private createStreets(): Streets {
    return new Streets(this.stage.scene, (x, y, z, car) => this.effects.crushed(x, y, z, car));
  }

  /** Schlussszene: Leuchtkugeln für den Sieger, letzte Explosionen beim Verlierer. */
  salute(x: number, z: number): void {
    this.effects.salute(x, z);
  }
  doom(x: number, z: number): void {
    this.effects.doom(x, z);
  }

  /** Siegesparade: Die Straße wird geräumt, Balken und Zeichen über den Einheiten verschwinden. */
  startParade(w: World, route: Route, country: CountryType): Parade {
    const { x, z, dx, dz, half } = route;
    this.streets.closed = (px, pz) => Math.abs((px - x) * dx + (pz - z) * dz) < 60 && Math.abs((pz - z) * dx - (px - x) * dz) < half + 2.6;
    this.plain = true;
    // Auf offenem Land sind Gras und Bäume für den Umzug plattgefahren
    if (!route.street) for (let s = -40; s <= 32; s += 4) {
      this.grass.press(x + dx * s, z + dz * s, half + 2, 1);
      this.scenery.blast(x + dx * s, z + dz * s, half + 1.5);
    }
    return this.entities.startParade(this.stage.scene, w, route, country);
  }
  endParade(): void {
    this.entities.endParade();
    this.streets.closed = null;
    this.plain = false;
  }
  private plain = false;

  /** Nach dem Wechsel zu einer anderen Welt aufrufen. */
  reset(): void {
    this.endParade();
    this.effects.clear();
    this.streets.reset();
    this.scenery.reset();
    this.grass.reset();
    // Die Passanten sind erst da, seit eine Karte mit Stadt geladen wurde
    if (!this.crowd && this.models.townsfolk) this.crowd = new Crowd(this.stage.scene, this.models.townsfolk);
    this.crowd?.reset();
    this.trenches.reset();
    this.entities.clear();
    resetFog();
    this.stage.shake = 0;
    this.propsDirty = true;
  }

  /** Aussehen der eigenen Seite aus der Ausrüstungskammer: Lack, Raketenspur, Fallschirm (null = Teamfarbe). */
  setStyle(finish: number, trail: string, canopy: string | null): void {
    setFinish(HUMAN, finish);
    this.effects.setOwnTrail(trail);
    this.entities.setOwnCanopy(canopy);
  }

  resize(width: number, height: number): void {
    this.stage.resize(width, height);
    this.overlay.resize(width, height);
  }

  handle(s: Session, e: GameEvent): void {
    this.entities.handle(e);
    if (e.type === 'gridChanged') this.propsDirty = true;
    this.effects.handle(s.world, e);
    if (e.type === 'shot') this.streets.scare(e.x, e.z);
    if (e.type === 'shot' || e.type === 'impact' || e.type === 'bombHit') this.crowd?.scare(e.x, e.z);
    const radius = e.type === 'bombHit' ? (e.kind === 'jet' ? 5 : 9) : e.type === 'impact' && (e.weapon === 'artillery' || e.weapon === 'salvo' || e.damage > 150) ? 2.6 : 0;
    if ((e.type === 'bombHit' || e.type === 'impact') && radius) {
      this.streets.blast(e.x, e.z, radius);
      this.scenery.blast(e.x, e.z, radius);
      this.grass.press(e.x, e.z, radius * 0.8, 1);
    }
  }

  private warmAll = false;
  /** Hinter dem Ladebild: alles einmal zeichnen, damit im Gefecht kein Bild auf Shader, Modelle oder Texturen warten muss. */
  prepare(s: Session): void {
    this.warmUp.collect();
    this.stage.compile();
    this.warmAll = true;
    this.draw(s, 0, 1);
    this.warmAll = false;
  }

  private wanted: ReadonlySet<string> = new Set();
  /** Modelle von allem, was es gerade gibt, auch wenn man es noch nicht sieht. */
  private modelsIn(w: World): Set<string> {
    const names = new Set<string>(ALWAYS);
    for (const e of [...w.units, ...w.buildings]) {
      const { look } = COUNTRIES[w.countries[e.team]];
      names.add(e.type);
      if (look) names.add(`${look}-${e.type}`);
      // Abwehranlagen bestehen aus mehreren Modellen
      for (const { as } of e.kind === 'building' ? (e.def.guns ?? []) : []) names.add(as).add(`${look}-${as}`);
    }
    for (const h of w.houses) names.add(h.type);
    return names;
  }

  /** `alpha`: Anteil zwischen letztem und aktuellem Simulationsschritt (0 bis 1). */
  draw(s: Session, dt: number, alpha: number): void {
    const w = s.world;
    if (this.propsDirty) this.scenery.updateProps(w);
    this.propsDirty = false;
    this.scenery.draw(w, dt, this.stage.inView);
    this.streets.draw(w, dt, this.stage.inView);
    this.grass.setQuality(this.stage.quality);
    this.effects.setQuality(this.stage.quality);
    this.effects.flak.share = FLAK.share[this.stage.quality];
    this.grass.draw(w, dt, this.stage.distance, this.stage.inView);

    this.terrain.update(dt);
    this.terrain.follow(this.stage.look, this.stage.distance, this.stage.quality !== 'niedrig');
    setHazeDistance(this.stage.distance);
    this.entities.distance = this.stage.distance;
    this.entities.update(w, dt, alpha);
    this.effects.update(w, dt, alpha, this.stage.pointScale);
    if (!REDUCED_MOTION) this.stage.shake = Math.min(1, this.stage.shake + this.effects.shake);
    this.effects.shake = 0;
    this.stage.shake = Math.max(0, this.stage.shake - dt * 1.6);

    this.drawRings(s, alpha);
    this.drawGhost(s);
    updateFog(w, dt);
    driftClouds(dt);
    this.contacts.draw(w, alpha, this.stage.inView, this.entities.stillLeaving);
    const looks = w.teams.map((t) => COUNTRIES[w.countries[t]].look);
    this.yards.draw(w, looks, this.stage.inView);
    this.foundations.draw(w, looks, this.stage.inView);
    this.birds.draw(dt, this.stage.inView);
    this.crowd?.setQuality(this.stage.quality);
    if (!this.plain) this.crowd?.draw(w, dt, this.stage.inView, this.stage.look, this.stage.distance);
    this.lamps.draw(w, alpha, this.stage.inView, this.streets.lanterns(), this.streets.headlights());
    this.runways.draw(w, dt, alpha, this.stage.inView);
    this.trenches.draw(w, this.stage.inView);
    this.searchlights.draw(w, dt);
    this.forklifts.draw(w, this.stage.inView, this.stage.distance, dt);
    this.stage.updateCamera();
    setViewDistance(this.stage.distance, this.stage.pixelsPerUnit);
    // Nachgeladene Länder kommen nach und nach auf die Grafikkarte, nie alles in einem Bild
    const turn = this.frames++ % WARM_EVERY === 0;
    if (this.warmAll || this.frames % WANTED_EVERY === 1) this.wanted = this.modelsIn(w);
    this.warmUp.render(this.warmAll ? Infinity : turn ? 1 : 0, this.wanted, () => this.stage.render(), this.warmAll);
    if (this.plain) this.overlay.clear();
    else drawOverlay(this.overlay, this.stage, s, dt, alpha);
  }

  private drawRings(s: Session, alpha: number): void {
    this.rings.begin();
    const marked = s.hovered && !s.hovered.dead && !s.selection.has(s.hovered) ? [...s.selection, s.hovered] : s.selection;
    for (const b of this.hullRings.values()) b.begin();
    for (const e of marked) {
      // Um ein Schiff läuft die Markierung an der ganzen Bordwand entlang
      if (e.kind === 'unit' && e.def.armor === 'ship') {
        this.hullRing(e).push(pose(e.prevX + (e.x - e.prevX) * alpha, SEA_LEVEL + 0.3, e.prevZ + (e.z - e.prevZ) * alpha, 1, 1, 1, 0, lerpAngle(e.prevHeading, e.heading, alpha)));
        continue;
      }
      const building = e.kind === 'building';
      // Der Transportflugplatz ist so groß, dass ein Ring alles verdecken würde
      if (building && e.def.hub) continue;
      const x = building ? e.x : e.prevX + (e.x - e.prevX) * alpha;
      const z = building ? e.z : e.prevZ + (e.z - e.prevZ) * alpha;
      const r = building ? e.radius * 1.35 : e.radius * 1.15 + 0.3;
      // Bei Flugzeugen schwebt der Ring mit, sonst sähe man nicht, zu wem er gehört.
      const y = building ? e.y : e.def.armor === 'air' && e.y > 2 ? e.y - 0.5 : heightAt(x, z);
      this.rings.push(pose(x, y + 0.2, z, r, 1, r));
    }
    this.rings.end();
    for (const b of this.hullRings.values()) b.end();
  }

  private readonly hullRings = new Map<UnitType, InstanceBatch>();
  private hullRing(u: Unit): InstanceBatch {
    let b = this.hullRings.get(u.type);
    if (!b) {
      const { width, length } = u.def.body;
      const band = Math.max(0.3, width * 0.07);
      const [inner, outer] = [hullOutline(width, length, 0.5), hullOutline(width, length, 0.5 + band)];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([...inner, ...outer].flatMap(([x, z]) => [x, 0, z]), 3));
      const n = inner.length;
      g.setIndex(inner.flatMap((_, i) => [i, n + i, (i + 1) % n, (i + 1) % n, n + i, n + ((i + 1) % n)]));
      this.hullRings.set(u.type, (b = new InstanceBatch(this.stage.scene, g, this.ringPaint, { renderOrder: 2 })));
    }
    return b;
  }

  /** Durchsichtige Vorschau beim Platzieren eines Gebäudes. */
  private drawGhost(s: Session): void {
    if (s.ghost?.type === 'mauer') s.ghostProblem = s.ghost.wall?.plan ? s.ghost.wall.plan.problem : 'Zieh eine Linie';
    const type = s.ghost && s.ghost.type !== 'mauer' ? s.ghost.type : '';
    if (type !== this.ghostType) {
      if (this.ghostModel) this.stage.scene.remove(this.ghostModel);
      this.ghostModel = null;
      this.ghostType = type;
    }
    if (!s.ghost || s.ghost.type === 'mauer') return;
    if (!this.ghostModel) {
      const { look } = COUNTRIES[s.world.countries[HUMAN]];
      const { parts } = this.models.looks.get(look)?.models.get(s.ghost.type) ?? this.models.models[s.ghost.type as ModelName];
      const body = parts.body ?? parts.building!;
      this.ghostModel = new THREE.Group().add(new THREE.Mesh(body.geometry, this.ghostMaterial));
      if (parts.top) {
        const top = new THREE.Mesh(parts.top.geometry, this.ghostMaterial);
        top.position.copy(parts.top.at);
        this.ghostModel.add(top);
      }
      const { scale = 1, guns } = BUILDINGS[s.ghost.type];
      for (const g of guns ?? []) {
        const own = (this.models.looks.get(look)?.models.get(g.as) ?? (this.models.models as Partial<ModelAssets['models']>)[g.as as ModelName])?.parts;
        if (!own) continue;
        const small = new THREE.Group().add(new THREE.Mesh((own.body ?? own.building!).geometry, this.ghostMaterial));
        if (own.top) small.add(new THREE.Mesh(own.top.geometry, this.ghostMaterial)).children.at(-1)!.position.copy(own.top.at);
        small.scale.setScalar(g.scale / scale);
        small.position.set(g.at[0] / scale, 0.05, g.at[1] / scale);
        this.ghostModel.add(small);
      }
      this.ghostModel.scale.setScalar(scale);
      this.ghostModel.rotation.y = facingAngle(s.ghost.facing);
      this.stage.scene.add(this.ghostModel);
    }
    const { x, z } = s.ghost;
    this.ghostModel.position.set(x, heightAt(x, z) + 0.15, z);
    // Weich nachdrehen, damit man sieht, wohin sich das Gebäude dreht
    const { rotation } = this.ghostModel;
    rotation.y += wrapAngle(facingAngle(s.ghost.facing) - rotation.y) * 0.35;
    s.ghostProblem = whyNotHere(s.world, s.ghost.type, x, z, undefined, s.ghost.facing);
    this.ghostMaterial.color.set(s.ghostProblem ? GHOST_BLOCKED : GHOST_OK);
  }
}
