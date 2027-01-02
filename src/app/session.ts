/** Zustand der laufenden Sitzung, der nicht zur Simulation gehört: Auswahl, Werkzeug, Markierungen. */
import type { Lockstep } from '../net/lockstep';
import { HUMAN } from '../core/player';
import { loadsOf } from '../data/loadouts';
import { hubOf } from '../sim/airlift';
import type { Facing } from '../core/facing';
import type { BuildingType } from '../data/buildings';
import type { PowerType } from '../data/powers';
import type { SuperweaponType } from '../data/superweapons';
import { isHouse } from '../sim/houses';
import type { WallLine, WallPlan } from '../sim/walls';
import type { UnitType } from '../data/units';
import type { Building, Entity, House, Team, Unit, World } from '../sim/types';

export type Mode = 'menu' | 'play' | 'end';
/** Was der nächste Klick auf die Karte bewirkt. */
export type Tool = 'none' | 'box' | 'attackMove' | 'guard' | 'patrol' | 'sail' | 'super' | 'missile' | 'airborne' | 'conjure' | 'erase' | PowerType;

export interface Ghost {
  type: BuildingType;
  /** Mitte des Gebäudes in Spieleinheiten. */
  x: number;
  z: number;
  /** Wohin das Tor zeigt. */
  facing: Facing;
  /** Bulldozer, die beim Start des Platzierens gewählt waren. */
  builders: number[];
  /** Mauer: gezeichnete Linien, die letzte wird vielleicht noch gezogen. `plan`: was daraus würde. `zoom`: Kameraabstand davor. */
  wall?: { lines: WallLine[]; drawing: boolean; plan: WallPlan | null; zoom: number };
}

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Marker {
  x: number;
  z: number;
  color: string;
  age: number;
}

/** Seite, die der Mensch steuert. */
export { HUMAN } from '../core/player';

export class Session {
  mode: Mode = 'menu';
  paused = false;
  /** Nur im Mehrspieler: hält alle Geräte im Gleichschritt. */
  lock: Lockstep | null = null;
  /** Hinweis während Leistungstest oder Animationsprobe. Dann wird nichts gespeichert. Leer = normale Partie. */
  sandboxHint = '';
  tool: Tool = 'none';
  /** Welche Superwaffe beim Werkzeug „super“ startet. */
  superKind: SuperweaponType | null = null;
  /** Sandbox: was der nächste Tipp hinstellt, und für welche Seite. */
  conjuring: { card: string; put: UnitType[] } | null = null;
  /** Seite, für die in der Sandbox gerade gebaut und befohlen wird. */
  get side(): Team {
    return HUMAN;
  }
  /** Patrouille: Punkte, die seit dem Drücken des Knopfs angetippt wurden. */
  route: [number, number][] = [];
  ghost: Ghost | null = null;
  /** Zuletzt gewählte Ausrichtung, gilt auch für das nächste Gebäude. */
  facing: Facing = 0;
  /** Warum an der Stelle der Vorschau nicht gebaut werden kann, leer = alles gut. */
  ghostProblem = '';
  dragBox: Rect | null = null;
  /** Mausposition in der Ansicht, null bei Touch oder außerhalb. */
  pointer: { x: number; y: number } | null = null;
  readonly selection = new Set<Entity>();
  /** Objekt unter der Maus, wird leicht hervorgehoben. */
  hovered: Entity | null = null;
  /** Objekt, auf das lange gedrückt wird, und wo der Zeiger steht. */
  inspected: { entity: Entity; x: number; y: number } | null = null;
  readonly markers: Marker[] = [];
  /** Kurze Rufe über dem Schlachtfeld, etwa „Kritisch!“. */
  readonly notes: { x: number; y: number; z: number; text: string; color: string; age: number; /** Bleibt ruhig stehen und länger sichtbar. */ calm?: true }[] = [];
  /** Angekündigte Einschläge: Gebiet, Beginn der Warnung und Zeitpunkt des ersten Treffers in Spielzeit. */
  readonly warnings: { x: number; z: number; radius: number; from: number; until: number }[] = [];
  /** Pfeil auf der Karte in der Einführung. */
  beacon: { x: number; z: number } | null = null;
  /** Letzter Alarm, blinkt auf der Minikarte. */
  ping: { x: number; z: number; time: number } | null = null;

  constructor(public world: World) {}

  setWorld(w: World): void {
    this.world = w;
    this.selection.clear();
    this.markers.length = this.warnings.length = this.notes.length = 0;
    this.tool = 'none';
    this.conjuring = null;
    this.ghost = null;
    this.facing = 0;
    this.dragBox = null;
    this.ping = this.beacon = null;
    this.hovered = this.inspected = null;
  }

  get playing(): boolean {
    return this.mode === 'play' && !this.paused;
  }

  selectedUnits(): Unit[] {
    return [...this.selection].filter((e): e is Unit => e.kind === 'unit' && e.team === HUMAN && !e.dead && !e.stray);
  }

  selectedBuildings(): Building[] {
    return [...this.selection].filter((e): e is Building => e.kind === 'building' && !e.civil && e.team === HUMAN && !e.dead);
  }

  /** Gewähltes Zivilgebäude. */
  selectedHouse(): House | null {
    for (const e of this.selection) if (e.kind === 'building' && isHouse(e) && !e.dead) return e;
    return null;
  }

  /** Gewähltes eigenes Haus, Bunker oder Fahrzeug mit Soldaten darin. */
  selectedShelter(): Entity | null {
    return this.selectedShelters()[0] ?? null;
  }

  selectedShelters(): Entity[] {
    return [...this.selection].filter((e) => !e.dead && e.team === HUMAN && e.occupants.length > 0);
  }

  /** Gewählter Transportflugplatz oder gewählte Transportflugzeuge. */
  selectedHub(): { hub: Building; planes: Unit[] } | null {
    const planes = this.selectedUnits().filter((u) => u.def.hauler);
    const hub = this.selectedBuildings().find((b) => b.def.hub && b.done) ?? (planes.length ? hubOf(this.world, HUMAN) : undefined);
    return hub ? { hub, planes } : null;
  }

  /** Gewählte Jets mit wählbarer Bestückung, beim Flughafen alle, die dort stehen. Nur eine Art auf einmal. */
  selectedJets(): Unit[] {
    const chosen = this.selectedUnits().filter((u) => u.flight && loadsOf(u.type).length);
    const fields = chosen.length ? [] : this.selectedBuildings().filter((b) => b.type === 'flugfeld');
    const jets = chosen.length ? chosen : this.world.units.filter((u) => u.team === HUMAN && !u.dead && loadsOf(u.type).length && fields.some((b) => b.id === u.flight?.base));
    return jets.filter((u) => u.type === jets[0]!.type);
  }

  mark(x: number, z: number, color: string): void {
    this.markers.push({ x, z, color, age: 0 });
  }
}
