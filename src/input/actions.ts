/** Was Klicks, Gesten, Tasten und Knöpfe im Spiel auslösen. Übersetzt alles in Befehle. */
import { PATROL } from '../data/patrol';
import { canDig, hasSmoke } from '../sim/fieldcraft';
import type { LoadType } from '../data/loadouts';
import { isWall, planWalls, wholeWall } from '../sim/walls';
import { crewOf } from '../sim/carrier';
import { AIRFIELD } from '../data/airfield';
import { canMarch } from '../sim/march';
import { FORMATIONS, type Shape, SHAPES } from '../data/rules';
import { SQUADS, type SquadType } from '../data/squads';
import { type Kind, KINDS } from './kinds';
import { playAs } from '../core/player';
import { HUMAN, type Session, type Tool } from '../app/session';
import type { GameAudio } from '../audio/audio';
import type { BuildingType } from '../data/buildings';
import { STANCE_TYPES, STANCES } from '../data/rules';
import { POWERS, type PowerType } from '../data/powers';
import { SUPERWEAPON_CHARGE, type SuperweaponType, SUPERWEAPONS } from '../data/superweapons';
import type { UnitType } from '../data/units';
import type { UpgradeType } from '../data/upgrades';
import { cellAt, ROCK_CELLS, SEA_CELLS } from '../map/terrain';
import type { Stage } from '../render/stage';
import type { CursorKind } from '../ui/cursors';
import { builderAt, buildersOf } from '../sim/builders';
import { canPlace } from '../sim/placement';
import { effectWith } from '../sim/combat';
import { type Command, execute, missingForBuilding, PRODUCERS } from '../sim/commands';
import { takesFrom } from '../sim/garrison';
import { loadedRamps } from '../sim/missiles';
import { hubLoad, isHub, missingForAirborne } from '../sim/airlift';
import { atShore, canBoard, capacityOf, freeRoom, isHouse, isInfantry, ownerOf } from '../sim/houses';
import { isLandingCraft } from '../sim/landing';
import { WALLS } from '../data/walls';
import { nextFacing } from '../core/facing';
import { hullEnds, toLine } from '../core/hull';
import { } from '../sim/march';
import { isHurt, mendsAt } from '../sim/mend';
import type { Building, Entity, House, Unit } from '../sim/types';
import { superPrice, weaponCentre } from '../sim/superweapons';
import { allied, isSeen, defOf } from '../sim/world';
import { canEscort } from '../sim/escort';

const MOVE_MARK = '#9ff0b0';
const ATTACK_MARK = '#ff7a5c';
const TARGET_MARK = '#ffe2a6';
const DOUBLE_CLICK_MS = 380;
/** Wie schnell die Kamera zur Auswahl gleitet, höher = schneller. */
const CAMERA_GLIDE = 6;

export interface TapOptions {
  touch?: boolean;
  /** Rechtsklick: nur befehlen, nie auswählen. */
  right?: boolean;
  shift?: boolean;
}

interface Feedback {
  toast(text: string, info?: boolean): void;
  /** Oberfläche sofort an die neue Auswahl anpassen. */
  refresh(): void;
  /** Sandbox: Ab jetzt wird eine andere Seite gesteuert. */
  sideChanged(): void;
}

const ids = (list: { id: number }[]): number[] => list.map((e) => e.id);
export const isPower = (tool: Tool): tool is PowerType => tool in POWERS;

/** Bordjets an Deck gehören zum Träger, in der Luft lassen sie sich einzeln antippen. */
const onDeck = (u: Unit): boolean => u.sortie !== null || u.stray !== undefined || u.def.crew === true && u.flight !== null && u.flight.phase !== 'fly' && u.flight.phase !== 'home';

export class Actions {
  /** Gespeicherte Gruppen, Nummer 1 bis 9. */
  readonly groups = new Map<number, Unit[]>();
  /** Sandbox: Gruppen der Seite, die gerade nicht gesteuert wird. */
  private otherGroups = new Map<number, Unit[]>();
  private lastRecall = { n: 0, time: 0 };
  private lastKind = { kind: '', time: 0 };
  /** Ziel einer Kamerafahrt und wo sie zuletzt stand. */
  private glide: { x: number; z: number; atX: number; atZ: number } | null = null;
  private lastTap = { type: '', time: 0 };

  constructor(
    private readonly session: Session,
    private readonly stage: Stage,
    private readonly audio: GameAudio,
    private readonly ui: Feedback,
  ) {}

  reset(): void {
    this.glide = null;
    this.groups.clear();
    this.otherGroups.clear();
  }

  /** Gegner sind alle außerhalb des eigenen Bündnisses. */
  private isFoe(e: Entity): boolean {
    return !allied(this.session.world, e.team, HUMAN);
  }

  /** Befehl des Menschen. Meldet Fehler und gibt zurück, ob es geklappt hat. */
  command(c: Command): boolean {
    // Im Mehrspieler läuft der Befehl erst ein paar Schritte später, dann bei allen gleichzeitig
    if (this.session.lock) {
      this.session.lock.order(c);
      return true;
    }
    const problem = execute(this.session.world, HUMAN, c);
    if (problem) {
      this.ui.toast(problem);
      this.audio.play('error');
      if (problem === 'Nicht genug Vorräte') this.audio.announce('geld');
    }
    this.ui.refresh();
    return !problem;
  }

  /* ---------- Auswahl ---------- */

  select(list: Entity[], add = false): void {
    // Ein angefangener Patrouillenweg gehört zur bisherigen Auswahl
    if (this.session.tool === 'patrol') this.session.tool = 'none';
    this.audio.answer(list.filter((e) => e.kind === 'unit' && e.team === HUMAN), 'da');
    if (!add) this.session.selection.clear();
    for (const e of list) this.session.selection.add(e);
    this.audio.play('click');
    this.ui.refresh();
  }

  clearSelection(): void {
    this.session.selection.clear();
    this.session.tool = 'none';
    this.ui.refresh();
  }

  /** Schnellwahl nach Art: alle auf der Karte, gleich noch einmal nur die im Bild. Die Kamera bleibt stehen. */
  selectKind(kind: Kind): void {
    this.cancelPlacing();
    const all = this.session.world.units.filter((u) => u.team === HUMAN && !u.dead && KINDS[kind].has(u));
    if (!all.length) {
      this.ui.toast(`Keine Truppen dieser Art: ${KINDS[kind].label}`);
      return;
    }
    const near = all.filter((u) => this.onScreen(u));
    this.select(this.pressedAgain(kind) && near.length ? near : all);
  }

  /** Alle von der Art der Auswahl: zuerst im Bild, gleich noch einmal auf der ganzen Karte. */
  selectSame(): void {
    const types = new Set(this.session.selectedUnits().map((u) => u.type));
    if (!types.size) {
      this.ui.toast('Wähle zuerst eine Einheit');
      return;
    }
    const all = this.session.world.units.filter((u) => u.team === HUMAN && !u.dead && types.has(u.type));
    const near = all.filter((u) => this.onScreen(u));
    this.select(this.pressedAgain('gleiche') || !near.length ? all : near);
  }

  /** Dieselbe Schnellwahl kurz hintereinander? Danach zählt der nächste Druck wieder als erster. */
  private pressedAgain(kind: string): boolean {
    const now = performance.now();
    const again = this.lastKind.kind === kind && now - this.lastKind.time < DOUBLE_CLICK_MS * 2;
    this.lastKind = { kind: again ? '' : kind, time: now };
    return again;
  }

  /** Kamera zur Auswahl gleiten lassen, nur auf ausdrücklichen Wunsch. */
  showSelection(): void {
    const list = [...this.session.selection];
    if (list.length) this.lookAt(list);
  }

  private onScreen(u: Unit): boolean {
    const [x, y] = this.stage.toScreen(u.x, u.y, u.z);
    return x > 0 && x < this.stage.width && y > 0 && y < this.stage.height;
  }

  /** Kamera weich zu dieser Stelle. */
  visit(x: number, z: number): void {
    this.lookAt([{ x, z }]);
  }

  private lookAt(list: { x: number; z: number }[]): void {
    const { look } = this.stage;
    const x = list.reduce((sum, u) => sum + u.x, 0) / list.length;
    const z = list.reduce((sum, u) => sum + u.z, 0) / list.length;
    this.glide = { x, z, atX: look.x, atZ: look.z };
  }

  /** Weiche Kamerafahrt. Wer die Karte selbst bewegt, beendet sie. */
  stepCamera(dt: number): void {
    const { glide: g } = this;
    if (!g) return;
    const { look } = this.stage;
    if (look.x !== g.atX || look.z !== g.atZ || Math.hypot(g.x - look.x, g.z - look.z) < 0.2) {
      this.glide = null;
      return;
    }
    const k = 1 - Math.exp(-dt * CAMERA_GLIDE);
    g.atX = look.x += (g.x - look.x) * k;
    g.atZ = look.z += (g.z - look.z) * k;
  }

  /** Fertiger Trupp bekommt von selbst einen Gruppenknopf, solange einer frei ist. */
  groupSquad(squad: number): void {
    const units = this.squadOf(squad);
    const free = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((k) => !this.groupOf(k).length);
    if (free && units.length > 1) this.groups.set(free, units);
    this.ui.toast(free ? `Trupp bereit, Gruppe ${free}` : 'Trupp bereit', true);
  }

  /** Rotte eines Jets: Jäger zu zweit, Bomber zu dritt, von benachbarten Stellplätzen. */
  private wingOf(jet: Unit): Unit[] {
    const same = this.session.world.units.filter((u) => u.team === HUMAN && !u.dead && u.type === jet.type && u.flight?.base === jet.flight!.base).sort((a, b) => a.flight!.slot - b.flight!.slot);
    const size = jet.def.weapon?.kind === 'bomb' ? AIRFIELD.bombers : AIRFIELD.pair;
    const from = Math.floor(same.indexOf(jet) / size) * size;
    return same.slice(from, from + size);
  }

  private squadOf(squad: number): Unit[] {
    return this.session.world.units.filter((u) => u.team === HUMAN && !u.dead && u.squad === squad);
  }

  /** Auswahl als Gruppe merken, ohne Nummer in der nächsten freien. Eine Einheit gehört immer nur zu einer Gruppe. */
  saveGroup(n?: number): void {
    const units = this.session.selectedUnits();
    if (!units.length) return;
    for (const [k, list] of this.groups) {
      const rest = list.filter((u) => !u.dead && !units.includes(u));
      if (rest.length) this.groups.set(k, rest);
      else this.groups.delete(k);
    }
    const free = n ?? [1, 2, 3, 4, 5, 6, 7, 8, 9].find((k) => !this.groups.has(k)) ?? 9;
    this.groups.set(free, units);
    this.audio.play('click');
    this.ui.toast(`Gruppe ${free} gespeichert`, true);
    this.ui.refresh();
  }

  /** Gruppe wählen, beim zweiten Mal kurz danach auch hinspringen. */
  recallGroup(n: number): void {
    const group = this.groupOf(n);
    if (!group.length) return;
    this.cancelPlacing();
    this.select(group);
    const now = performance.now();
    if (this.lastRecall.n === n && now - this.lastRecall.time < DOUBLE_CLICK_MS * 2) {
      this.lookAt(group);
    }
    this.lastRecall = { n, time: now };
  }

  groupOf(n: number): Unit[] {
    return (this.groups.get(n) ?? []).filter((u) => !u.dead);
  }

  /** Nächste Haltung für die ganze Auswahl. */
  cycleStance(): void {
    const units = this.session.selectedUnits().filter((u) => u.def.weapon);
    if (!units.length) return;
    const stance = STANCE_TYPES[(STANCE_TYPES.indexOf(units[0]!.stance) + 1) % STANCE_TYPES.length]!;
    if (!this.command({ type: 'stance', units: ids(units), stance })) return;
    this.ui.toast(`${STANCES[stance].name}: Die Truppen ${STANCES[stance].text}`, true);
    this.audio.play('click');
  }

  /** Aufstellung der gewählten Truppen, leer = keine. */
  setFormation(shape: Shape | ''): void {
    const units = this.session.selectedUnits().filter(canMarch);
    if (!this.command({ type: 'formation', units: ids(units), on: shape !== '', ...(shape && { shape }) })) return;
    this.ui.toast(shape ? `${FORMATIONS[shape].name}: ${units.every((u) => u.def.armor === 'ship') ? FORMATIONS[shape].sea : FORMATIONS[shape].text}` : 'Formation aufgelöst', true);
    this.audio.play('order');
    this.ui.refresh();
  }

  /** Aufstellung, in der die Auswahl gemeinsam steht. */
  shapeOfSelection(): Shape | '' {
    const units = this.session.selectedUnits().filter(canMarch);
    const shape = units[0]?.formation ?? '';
    return units.length > 1 && units.every((u) => u.formation === shape) ? shape : '';
  }

  /** Taste: der Reihe nach Linie, Kolonne, Karree, aus. */
  cycleFormation(): void {
    this.setFormation(SHAPES[SHAPES.indexOf(this.shapeOfSelection() as Shape) + 1] ?? '');
  }

  finishDragBox(): void {
    const box = this.session.dragBox;
    this.session.dragBox = null;
    if (this.session.tool === 'box') this.session.tool = 'none';
    if (!box) return;
    const [x0, x1] = [Math.min(box.x0, box.x1), Math.max(box.x0, box.x1)];
    const [y0, y1] = [Math.min(box.y0, box.y1), Math.max(box.y0, box.y1)];
    const inside = this.session.world.units.filter((u) => {
      if (u.team !== HUMAN || onDeck(u) || u.def.hauler) return false;
      // Bei Schiffen genügt es, Bug, Mitte oder Heck einzufangen
      const spots = u.def.armor === 'ship' ? [[u.x, u.z] as const, ...hullEnds(u)] : [[u.x, u.z] as const];
      return spots.some(([sx, sz]) => {
        const [x, y] = this.stage.toScreen(sx, u.y + 0.8, sz);
        return x >= x0 && x <= x1 && y >= y0 && y <= y1;
      });
    });
    // Sammler nur, wenn keine Kampfeinheit im Rahmen ist.
    const fighters = inside.filter((u) => u.def.weapon);
    this.select(fighters.length ? fighters : inside);
  }

  /**
   * Objekt unter dem Zeiger. Soldaten sind klein, deshalb zählt ihr ganzer Umriss vom Fuß bis zum Kopf und ein Rand darum.
   * Sind eigene Truppen gewählt, gewinnt bei Gedränge der Gegner, sonst die eigene Einheit.
   */
  private entityAt(px: number, py: number, touch: boolean): Entity | null {
    const { world } = this.session;
    const commanding = this.session.selectedUnits().length > 0;
    const margin = touch ? 24 : 13;
    let nearest: Unit | null = null;
    let nearestScore = Infinity;
    for (const u of world.units) {
      if (!isSeen(world, u) || (u.team === HUMAN && onDeck(u))) continue;
      const tall = u.def.armor === 'infantry' ? 2.1 : 1.5;
      const [x0, y0] = this.stage.toScreen(u.x, u.y, u.z);
      const [x1, y1] = this.stage.toScreen(u.x, u.y + tall, u.z);
      const d = u.def.armor === 'ship' ? this.toHull(u, px, py) : toLine(px, py, x0, y0, x1, y1) - u.radius * this.stage.pixelsPerUnit * 0.75;
      if (d > margin) continue;
      const wanted = commanding === this.isFoe(u);
      const score = Math.max(0, d) + (wanted ? 0 : 7);
      if (score < nearestScore) [nearestScore, nearest] = [score, u];
    }
    if (nearest && nearestScore < margin * 0.6) return nearest;
    const g = this.stage.groundAt(px, py);
    for (const b of [...world.buildings, ...world.houses]) {
      const r = b.radius;
      if (isSeen(world, b) && Math.abs(g.x - b.x) < r + 0.6 && g.z > b.z - r - 2.5 && g.z < b.z + r + 0.6) return b;
    }
    return nearest;
  }

  /** Bildpunkte bis zur Bordwand, 0 und weniger = auf dem Schiff. Gemessen an der Mittellinie vom Heck bis zum Bug. */
  private toHull(u: Unit, px: number, py: number): number {
    const [bow, stern] = hullEnds(u);
    const [x0, y0] = this.stage.toScreen(stern[0], u.y + 1, stern[1]);
    const [x1, y1] = this.stage.toScreen(bow[0], u.y + 1, bow[1]);
    return toLine(px, py, x0, y0, x1, y1) - (u.def.body.width / 2) * this.stage.pixelsPerUnit;
  }

  /** Langes Drücken: Steckbrief der Einheit oder des Gebäudes unter dem Zeiger. false = dort ist nichts. */
  inspect(px: number, py: number, touch: boolean): boolean {
    if (this.session.ghost || this.session.tool !== 'none') return false;
    const entity = this.entityAt(px, py, touch);
    if (!entity) return false;
    this.session.inspected = { entity, x: px, y: py };
    this.ui.refresh();
    return true;
  }

  endInspect(): void {
    this.session.inspected = null;
    this.ui.refresh();
  }

  /* ---------- Tippen und Klicken ---------- */

  tap(px: number, py: number, o: TapOptions = {}): void {
    const s = this.session;
    const ground = this.stage.groundAt(px, py);
    if (s.ghost) {
      if (o.touch) this.moveGhost(ground.x, ground.z);
      else this.confirmPlacing();
      return;
    }
    if (s.tool === 'super') {
      s.tool = 'none';
      if (this.command({ type: 'superweapon', x: ground.x, z: ground.z, ...(s.superKind && { kind: s.superKind }) })) s.mark(ground.x, ground.z, ATTACK_MARK);
      return;
    }
    if (s.tool === 'missile') {
      if (this.command({ type: 'missile', x: ground.x, z: ground.z })) s.mark(ground.x, ground.z, ATTACK_MARK);
      // Solange noch Raketen bereitstehen, geht es gleich mit dem nächsten Ziel weiter
      if (!loadedRamps(s.world, HUMAN).length) s.tool = 'none';
      this.ui.refresh();
      return;
    }
    if (s.tool === 'airborne') {
      s.tool = 'none';
      this.startDrop(ground);
      return;
    }
    if (isPower(s.tool)) {
      this.usePower(s.tool, ground.x, ground.z);
      return;
    }
    if (s.tool === 'patrol') {
      // Bleibt an: Jeder weitere Tipp verlängert den Weg
      const route: [number, number][] = [...s.route, [ground.x, ground.z]];
      if (!this.command({ type: 'patrol', units: ids(s.selectedUnits()), points: route })) return;
      s.route = route;
      s.mark(ground.x, ground.z, MOVE_MARK);
      this.audio.play('order');
      if (route.length >= PATROL.most) s.tool = 'none';
      return;
    }
    if (s.tool === 'guard') {
      s.tool = 'none';
      this.guard(ground);
      return;
    }
    if (s.tool === 'conjure' && s.conjuring) {
      // Bleibt an: Jeder Tipp stellt noch eine hin
      if (this.command({ type: 'conjure', team: s.side, put: s.conjuring.put, x: ground.x, z: ground.z })) {
        s.mark(ground.x, ground.z, HUMAN === 0 ? MOVE_MARK : ATTACK_MARK);
        this.audio.play('place');
      }
      return;
    }
    const target = this.entityAt(px, py, o.touch ?? false);
    if (s.tool === 'erase') {
      if (target) this.command({ type: 'erase', target: target.id });
      return;
    }
    const units = s.selectedUnits();
    if (s.tool === 'sail') {
      s.tool = 'none';
      this.command({ type: 'move', units: ids(units.filter((u) => u.def.squadron)), x: ground.x, z: ground.z });
      s.mark(ground.x, ground.z, MOVE_MARK);
      this.audio.play('order');
      return;
    }
    if (s.tool === 'attackMove') {
      s.tool = 'none';
      this.sendAttack(units, target, ground);
      return;
    }
    // Kaserne oder Fabrik gewählt und ein Gebäude mit Plätzen angetippt: Neue Truppen gehen dort hinein
    if (target && !units.length && (o.touch || o.right) && this.rallyInto(target)) return;
    if (target?.kind === 'building' && isHouse(target)) {
      this.tapHouse(target, units, o);
      return;
    }
    // Bulldozer gewählt und eine Baustelle angetippt: dort weiterbauen
    if (target && this.continueSite(units, target, o)) return;
    // Eigene Mauer: Soldaten steigen hinauf, alle anderen fahren einfach dorthin
    if (target?.kind === 'building' && target.team === HUMAN && isWall(target) && units.length && (o.touch || o.right)) {
      const soldiers = units.filter(isInfantry);
      if (soldiers.length && target.done) {
        if (!this.command({ type: 'man', units: ids(soldiers), wall: target.id })) return;
        s.mark(target.x, target.z, MOVE_MARK);
        this.audio.play('order');
        this.audio.answer(soldiers, 'fahren');
        this.ui.toast('Besetzen die Mauer', true);
      } else this.giveOrder(units, null, ground);
      return;
    }
    // Soldaten steigen ein, Pioniere übernehmen feindliche Gebäude.
    if (target && (o.touch || o.right) && (this.board(units, target) || this.capture(units, target) || this.mend(units, target))) return;
    if (target?.team === HUMAN && !o.right) {
      this.tapOwn(target, o.shift ?? false);
      return;
    }
    if (o.touch || o.right) {
      if (units.length) {
        this.giveOrder(units, target, ground);
        return;
      }
      if (this.setRally(ground)) return;
    }
    if (!o.shift && !o.right) {
      s.selection.clear();
      this.ui.refresh();
    }
  }

  /** Zivilgebäude: Soldaten hineinschicken, sonst auswählen. Vom Gegner besetzte Häuser werden beschossen oder gestürmt. */
  private tapHouse(h: House, units: Unit[], o: TapOptions): void {
    const soldiers = units.filter(isInfantry);
    const foe = ownerOf(h) !== null && this.isFoe(h);
    if (!(o.touch || o.right) || !units.length) {
      if (!foe) this.select([h]);
      return;
    }
    if (foe && soldiers.length < units.length) {
      this.giveOrder(units, h, h);
      return;
    }
    if (!soldiers.length) {
      this.ui.toast('Nur Soldaten können Häuser besetzen', true);
      return;
    }
    if (!this.command({ type: 'garrison', units: ids(soldiers), house: h.id })) return;
    this.session.mark(h.x, h.z, foe ? ATTACK_MARK : MOVE_MARK);
    this.audio.play(foe ? 'attack' : 'order');
  }

  /** Alle verlassen das gewählte Haus oder Fahrzeug. Ist ein gewählter Transporter leer, ruft derselbe Knopf Truppen herbei. */
  evacuate(): void {
    // Mehrere Fahrzeuge oder Boote gewählt: Bei allen steigen sie aus
    const full = this.session.selectedShelters();
    if (full.length) {
      const far = full.some((h) => h.kind === 'unit' && isLandingCraft(h) && !atShore(this.session.world, h));
      const done = full.filter((h) => this.command({ type: 'evacuate', house: h.id }));
      if (done.length && far) this.ui.toast(done.length > 1 ? 'Fahren an den nächsten Strand und setzen sie dort ab' : 'Fährt an den nächsten Strand und setzt sie dort ab', true);
      return;
    }
    const carrier = this.session.selectedUnits().find((u) => u.def.carries);
    if (!carrier || !this.command({ type: 'load', carrier: carrier.id })) return;
    this.ui.toast(isLandingCraft(carrier) ? 'Truppen kommen, das Boot holt sie am Strand ab' : 'Truppen steigen ein', true);
    this.audio.play('order');
  }

  research(upgrade: UpgradeType): void {
    if (this.command({ type: 'research', upgrade })) this.audio.play('click');
  }

  /** Eigener Bunker, Transporter oder Transporthubschrauber: gewählte Soldaten steigen ein. */
  private board(units: Unit[], target: Entity): boolean {
    const soldiers = units.filter((u) => canBoard(u, target));
    if (!soldiers.length || target.team !== HUMAN || (isHub(target) && !(target as Building).done) || !capacityOf(target) || (target.kind === 'building' && isHouse(target))) return false;
    if (!this.command({ type: 'garrison', units: ids(soldiers), house: target.id })) return true;
    this.session.mark(target.x, target.z, MOVE_MARK);
    this.audio.play('order');
    return true;
  }

  /** Beschädigte Einheiten auf die passende eigene Werkstatt geschickt. */
  private mend(units: Unit[], target: Entity): boolean {
    if (target.kind !== 'building' || target.team !== HUMAN || !target.done) return false;
    const hurt = units.filter((u) => isHurt(u) && mendsAt(u) === target.type);
    if (!hurt.length || !this.command({ type: 'mend', units: ids(hurt), target: target.id })) return false;
    this.session.mark(target.x, target.z, MOVE_MARK);
    this.audio.play('order');
    return true;
  }

  /** Pioniere nehmen feindliche Gebäude ein. true = Für die übrigen Einheiten bleibt nichts zu tun. */
  private capture(units: Unit[], target: Entity): boolean {
    const engineers = units.filter((u) => u.def.captures);
    if (!engineers.length || target.kind !== 'building' || !this.isFoe(target) || target.civil) return false;
    if (!this.command({ type: 'capture', units: ids(engineers), target: target.id })) return true;
    this.session.mark(target.x, target.z, ATTACK_MARK);
    this.audio.play('attack');
    return units.length === engineers.length;
  }

  private continueSite(units: Unit[], target: Entity, o: TapOptions): boolean {
    const builders = units.filter((u) => u.type === 'bulldozer');
    if (!builders.length || target.kind !== 'building' || target.team !== HUMAN || target.done || !(o.touch || o.right)) return false;
    if (!this.command({ type: 'construct', units: ids(builders), target: target.id })) return false;
    this.session.mark(target.x, target.z, MOVE_MARK);
    this.audio.play('order');
    return true;
  }

  /** Auswählen, bei Doppeltipp alle gleichen Einheiten im Bild. */
  private tapOwn(target: Entity, add: boolean): void {
    if (target.kind === 'building' && isWall(target)) {
      this.select(wholeWall(this.session.world, target), add);
      return;
    }
    const now = performance.now();
    const double = target.kind === 'unit' && this.lastTap.type === target.type && now - this.lastTap.time < DOUBLE_CLICK_MS;
    if (!double) {
      // Ein Tipp wählt den ganzen Trupp, ein zweiter danach nur noch diesen einen Soldaten
      const squad = target.kind === 'unit' ? (target.def.hauler ? [] : target.flight ? this.wingOf(target) : target.squad ? this.squadOf(target.squad) : []) : [];
      this.select(squad.length > 1 && !squad.every((u) => this.session.selection.has(u)) ? squad : [target], add);
      this.lastTap = { type: target.type, time: now };
      return;
    }
    this.lastTap.type = '';
    this.select(
      this.session.world.units.filter((u) => u.team === HUMAN && u.type === target.type && !u.dead && this.onScreen(u)),
    );
  }

  private sendAttack(units: Unit[], target: Entity | null, ground: { x: number; z: number }): void {
    if (target && this.isFoe(target)) this.command({ type: 'attack', units: ids(units), target: target.id });
    else this.command({ type: 'attackMove', units: ids(units), x: ground.x, z: ground.z });
    this.session.mark(ground.x, ground.z, ATTACK_MARK);
    this.audio.play('attack');
    this.audio.answer(units, 'angriff');
  }

  private giveOrder(units: Unit[], target: Entity | null, ground: { x: number; z: number }): void {
    if (target && this.isFoe(target) && units.some((u) => u.def.weapon)) {
      const able = units.filter((u) => u.def.weapon && effectWith(u, u.def.weapon, target));
      this.command({ type: 'attack', units: ids(able), target: target.id });
      this.session.mark(target.x, target.z, ATTACK_MARK);
      this.audio.play('attack');
      this.audio.answer(able, 'angriff');
      return;
    }
    // Nur der Träger gewählt: Gemeint sind seine Jets, das Schiff fährt mit einem eigenen Knopf
    if (units.length && units.every((u) => u.def.squadron)) {
      this.strike(units, target, ground);
      return;
    }
    const harvesters = units.filter((u) => u.type === 'sammler');
    const ore = this.session.world.ore.findIndex((o) => o.amount > 0 && Math.hypot(o.x - ground.x, o.z - ground.z) < 2.6);
    const refinery = target?.type === 'raffinerie' && target.team === HUMAN;
    let movers = units;
    if (harvesters.length && (ore >= 0 || refinery)) {
      this.command({ type: 'harvest', units: ids(harvesters), ...(ore >= 0 && { ore }) });
      movers = units.filter((u) => u.type !== 'sammler');
    }
    // Transportflugzeuge fliegen zum Absprung, alle anderen fahren hin
    if (movers.length && movers.every((u) => u.def.hauler)) {
      this.startDrop(ground);
      return;
    }
    movers = movers.filter((u) => !u.def.hauler);
    if (movers.length) this.command({ type: 'move', units: ids(movers), x: ground.x, z: ground.z });
    this.session.mark(ground.x, ground.z, MOVE_MARK);
    this.audio.play('order');
    this.audio.answer(units, 'fahren');
  }

  /** Klick auf der Minikarte. */
  moveSelectionTo(x: number, z: number): void {
    const units = this.session.selectedUnits();
    if (units.length) this.command({ type: 'move', units: ids(units), x, z });
  }

  /** Sammelpunkt in einem Bunker, Haus, Transporter oder am Transportflugplatz. Beim zweiten Tippen wird es ganz normal ausgewählt. */
  private rallyInto(target: Entity): boolean {
    const makers = this.session.selectedBuildings().filter((b) => PRODUCERS.has(b.type) && takesFrom(b, target));
    if (!makers.length || makers.every((b) => b.rallyInto === target.id)) return false;
    this.command({ type: 'rally', buildings: ids(makers), x: target.x, z: target.z, into: target.id });
    this.session.mark(target.x, target.z, TARGET_MARK);
    this.audio.play('order');
    this.ui.toast(`Neue Truppen gehen hinein: ${target.def.name}`, true);
    return true;
  }

  private setRally(ground: { x: number; z: number }): boolean {
    const producers = this.session.selectedBuildings().filter((b) => PRODUCERS.has(b.type));
    if (!producers.length) return false;
    this.command({ type: 'rally', buildings: ids(producers), x: ground.x, z: ground.z });
    this.session.mark(ground.x, ground.z, TARGET_MARK);
    this.ui.toast('Sammelpunkt gesetzt', true);
    return true;
  }

  /* ---------- Knöpfe ---------- */

  stop(): void {
    this.command({ type: 'stop', units: ids(this.session.selectedUnits()) });
  }

  /** Soldaten graben sich ein. Sind schon alle unten, klettern sie wieder heraus. */
  toggleDig(): void {
    const men = this.session.selectedUnits().filter(canDig);
    const on = men.some((u) => !u.dug);
    if (!this.command({ type: 'dig', units: ids(men), on })) return;
    this.ui.toast(on ? 'Soldaten graben sich ein' : 'Raus aus dem Graben', true);
    this.audio.play('order');
  }

  smokeScreen(): void {
    if (this.command({ type: 'smoke', units: ids(this.session.selectedUnits().filter(hasSmoke)) })) this.audio.play('pop');
  }

  /** Eine Taste für beides: Panzer nebeln, sind nur Soldaten gewählt, graben sie. */
  special(): void {
    const units = this.session.selectedUnits();
    if (units.some(hasSmoke)) this.smokeScreen();
    else if (units.some(canDig)) this.toggleDig();
  }

  /** Doppelter Rechtsklick auf freies Feld: dorthin fahren und den Bereich sichern. `false`, wenn hier etwas anderes gemeint ist. */
  guardAt(px: number, py: number): boolean {
    const target = this.entityAt(px, py, false);
    const units = this.session.selectedUnits();
    if (target || !units.some((u) => u.def.weapon)) return false;
    this.guard(this.stage.groundAt(px, py));
    return true;
  }

  /** Die Auswahl sichert ab jetzt diesen Bereich. */
  private guard(ground: { x: number; z: number }): void {
    const units = this.session.selectedUnits().filter((u) => u.def.weapon);
    if (!this.command({ type: 'guard', units: ids(units), x: ground.x, z: ground.z })) return;
    this.session.mark(ground.x, ground.z, MOVE_MARK);
    this.audio.play('order');
  }

  /** Bordjets losschicken, der Träger bleibt liegen. */
  private strike(units: Unit[], target: Entity | null, ground: { x: number; z: number }): void {
    const foe = target && this.isFoe(target) ? target : null;
    const spot = foe ?? ground;
    if (!this.command({ type: 'strike', units: ids(units), x: spot.x, z: spot.z, ...(foe && { target: foe.id }) })) return;
    this.session.mark(spot.x, spot.z, ATTACK_MARK);
    this.ui.toast(foe ? 'Jets greifen an' : 'Jets sichern den Bereich', true);
    this.audio.play('attack');
  }

  /** Wechselt zwischen dem Träger und seinen Jets. Gewählte Jets hören auf alle Befehle wie andere Flugzeuge. */
  toggleDeck(): void {
    const units = this.session.selectedUnits();
    const { world } = this.session;
    const ships = units.filter((u) => u.def.squadron);
    if (ships.length) {
      const jets = ships.flatMap((ship) => crewOf(world, ship));
      if (!jets.length) return this.ui.toast('Die Jets werden noch fertig gemacht');
      this.select(jets);
      this.ui.toast(`${jets.length} Jets gewählt. Jetzt Ziel antippen oder „Bereich sichern“ drücken.`, true);
      return;
    }
    const homes = new Set(units.filter((u) => u.def.crew).map((u) => u.flight?.base));
    const carriers = world.units.filter((u) => homes.has(u.id) && !u.dead);
    if (carriers.length) this.select(carriers);
  }

  /** Knopf am Träger: Das Schiff selbst soll fahren. */
  toggleSail(): void {
    if (this.session.selectedUnits().some((u) => u.def.squadron)) this.toggleTool('sail');
  }

  toggleTool(tool: 'box' | 'attackMove' | 'guard' | 'sail' | 'patrol'): void {
    if (tool !== 'box' && !this.session.selectedUnits().length) return;
    this.cancelPlacing();
    this.session.tool = this.session.tool === tool ? 'none' : tool;
    if (this.session.tool === 'box') this.ui.toast('Über die Einheiten ziehen', true);
    if (this.session.tool === 'guard') this.ui.toast(this.session.selectedUnits().every((u) => u.def.squadron) ? 'Bereich antippen, den die Jets sichern sollen' : 'Bereich antippen, den die Truppen sichern sollen', true);
    if (this.session.tool === 'patrol') {
      this.session.route = [];
      this.ui.toast('Einmal tippen: Rundgang um die Stelle. Weitere Punkte antippen: Die Truppe läuft sie der Reihe nach ab', true);
    }
    if (this.session.tool === 'sail') this.ui.toast('Wasser antippen, dorthin fährt der Träger', true);
    if (this.session.tool === 'attackMove') this.ui.toast('Ziel antippen: kämpft sich dorthin durch', true);
    this.ui.refresh();
  }

  /** Nächste Stufe einer Fähigkeit freischalten. */
  learn(power: PowerType): void {
    if (!this.command({ type: 'learn', power })) return;
    const level = this.session.world.careers[HUMAN].levels[power];
    this.ui.toast(`${POWERS[power].name} Stufe ${level}: ${POWERS[power].levels[level - 1]}`, true);
    this.audio.play('rank');
  }

  /** `kind`: Die Waffenzentrale kann außer der eigenen Superwaffe auch eine Atombombe starten. */
  toggleSuperweapon(kind: SuperweaponType): void {
    const w = this.session.world;
    const centre = weaponCentre(w, HUMAN);
    if (!centre || centre.charge < SUPERWEAPON_CHARGE) {
      this.ui.toast(centre ? 'Der Countdown läuft noch' : 'Dafür brauchst du eine Waffenzentrale');
      this.audio.play('error');
      return;
    }
    const price = superPrice(w, HUMAN, kind);
    if (w.money[HUMAN] < price) {
      this.ui.toast(`${SUPERWEAPONS[kind].name} kostet ${price} Vorräte`);
      this.audio.play('error');
      return;
    }
    this.cancelPlacing();
    this.session.tool = this.session.tool === 'super' && this.session.superKind === kind ? 'none' : 'super';
    this.session.superKind = kind;
    if (this.session.tool === 'super') this.ui.toast(`${SUPERWEAPONS[kind].name}: Ziel antippen`, true);
    this.ui.refresh();
  }

  /** Rakete von der Startrampe: Ziel wählen. */
  toggleMissile(): void {
    if (!loadedRamps(this.session.world, HUMAN).length) {
      this.ui.toast('Die nächste Rakete ist noch nicht fertig');
      this.audio.play('error');
      return;
    }
    this.cancelPlacing();
    this.session.tool = this.session.tool === 'missile' ? 'none' : 'missile';
    if (this.session.tool === 'missile') this.ui.toast('Ziel für die Rakete antippen', true);
    this.ui.refresh();
  }

  /** Absprungort steht fest: Gewählte Flugzeuge starten, ohne Auswahl alle beladenen. */
  private startDrop(ground: { x: number; z: number }): void {
    const s = this.session;
    const planes = s.selectedUnits().filter((u) => u.def.hauler);
    if (!this.command({ type: 'airborne', x: ground.x, z: ground.z, ...(planes.length && { units: ids(planes) }) })) return;
    s.mark(ground.x, ground.z, TARGET_MARK);
    this.audio.play('order');
    this.ui.toast('Klappen zu, die Staffel startet', true);
  }

  /** Gewählte Jets umrüsten. */
  arm(load: LoadType): void {
    const jets = this.session.selectedJets();
    if (!jets.length || !this.command({ type: 'arm', units: ids(jets), load })) return;
    this.audio.play('order');
    this.ui.refresh();
  }

  /** Freie Truppen rund um den Platz steigen ein, bis alles voll ist. */
  fillPlanes(): void {
    const found = this.session.selectedHub();
    if (!found || !this.command({ type: 'load', carrier: found.planes[0]?.id ?? found.hub.id })) return;
    const { coming } = hubLoad(this.session.world, found.hub);
    this.ui.toast(`${coming} ${coming === 1 ? 'Einheit steigt' : 'Einheiten steigen'} ein`, true);
    this.audio.play('order');
  }

  /** Ein Flugzeug aus der Leiste des Platzes wählen. */
  pickPlane(id: number): void {
    const plane = this.session.world.units.find((u) => u.id === id && !u.dead);
    if (!plane) return;
    this.select([plane]);
  }

  /** Luftlandung: erst prüfen, dann den Absprungort antippen lassen. */
  toggleAirborne(): void {
    const s = this.session;
    const problem = s.tool === 'airborne' ? '' : missingForAirborne(s.world, HUMAN);
    if (problem) {
      this.ui.toast(problem);
      this.audio.play('error');
      return;
    }
    this.cancelPlacing();
    s.tool = s.tool === 'airborne' ? 'none' : 'airborne';
    if (s.tool === 'airborne') this.ui.toast('Absprungort antippen', true);
    this.ui.refresh();
  }

  /** Einer dieser Art verlässt das gewählte Fahrzeug oder Gebäude. */
  letOut(who: UnitType): void {
    const h = this.session.selectedShelter();
    if (h && this.command({ type: 'evacuate', house: h.id, who })) this.audio.play('order');
  }

  togglePower(power: PowerType): void {
    if (!this.session.world.careers[HUMAN].levels[power]) {
      this.learn(power);
      return;
    }
    if (this.session.world.cooldowns[HUMAN][power] > 0) {
      this.ui.toast('Noch nicht bereit');
      this.audio.play('error');
      return;
    }
    if (power === 'nachschub') {
      this.usePower(power, 0, 0);
      return;
    }
    this.cancelPlacing();
    this.session.tool = this.session.tool === power ? 'none' : power;
    if (this.session.tool === power) this.ui.toast('Ziel auf der Karte antippen', true);
    this.ui.refresh();
  }

  private usePower(power: PowerType, x: number, z: number): void {
    this.session.tool = 'none';
    if (this.command({ type: 'power', power, x, z }) && power !== 'nachschub') this.session.mark(x, z, TARGET_MARK);
  }

  trainSquad(squad: SquadType, at?: number): void {
    if (this.session.world.creative) this.conjure(squad, [...SQUADS[squad].units]);
    else if (this.command({ type: 'trainSquad', squad, at })) this.audio.play('click');
  }

  /** `at`: in genau diesem Gebäude. */
  train(unit: UnitType, at?: number): void {
    if (this.session.world.creative) this.conjure(unit, [unit]);
    else if (this.command({ type: 'train', unit, at })) this.audio.play('click');
  }

  /** Umschalt + Klick: Diese Truppe kommt immer wieder aus dem Gebäude, bis man sie abbricht. */
  toggleRepeat(what: UnitType | SquadType, name: string, at?: number): void {
    const w = this.session.world;
    if (w.creative) return;
    const on = !w.buildings.some((b) => b.team === HUMAN && b.repeat?.includes(what));
    if (!this.command({ type: 'repeat', what, on, at })) return;
    this.audio.play('click');
    this.ui.toast(on ? `Dauerproduktion: ${name}. Läuft, bis du sie abbrichst` : `Dauerproduktion beendet: ${name}`, true);
    this.ui.refresh();
  }

  /** Sandbox: Diese Karte ist jetzt der Stempel. Noch einmal gedrückt legt ihn weg. */
  private conjure(card: string, put: UnitType[]): void {
    const s = this.session;
    this.cancelPlacing();
    const same = s.tool === 'conjure' && s.conjuring?.card === card;
    s.tool = same ? 'none' : 'conjure';
    s.conjuring = same ? null : { card, put };
    s.selection.clear();
    this.audio.play('click');
    if (!same) this.ui.toast(defOf(s.world, s.side, put[0]!).jet ? 'Auf die Karte tippen: Der Jet steht dann am Flughafen' : 'Auf die Karte tippen, sooft du willst. Karte noch einmal drücken beendet es', true);
    this.ui.refresh();
  }

  /** Sandbox: für mich oder für den Gegner hinstellen. */
  switchSide(): void {
    const s = this.session;
    const foe = s.world.teams.find((t) => !allied(s.world, t, 0));
    if (!s.world.creative || foe === undefined) return;
    const next = HUMAN === 0 ? foe : 0;
    playAs(next);
    s.world.viewer = next;
    s.world.vision = s.world.visions[s.world.humans.indexOf(next)] ?? s.world.vision;
    s.selection.clear();
    this.cancelPlacing();
    s.tool = 'none';
    s.conjuring = null;
    // Jede Seite behält ihre eigenen Gruppen
    const groups = new Map(this.groups);
    this.groups.clear();
    for (const [k, list] of this.otherGroups) this.groups.set(k, list);
    this.otherGroups = groups;
    this.ui.sideChanged();
    this.ui.toast(next === 0 ? 'Du steuerst wieder deine Seite' : 'Du steuerst jetzt den Gegner: auswählen, befehlen, bauen, alles geht', true);
    this.ui.refresh();
  }

  /** Sandbox: Der Computergegner spielt mit oder schläft. */
  toggleFoes(): void {
    const { world } = this.session;
    const on = !world.teams.some((t) => world.ai[t]);
    if (!this.command({ type: 'wake', on })) return;
    this.ui.toast(on ? 'Der Computer spielt jetzt mit' : 'Der Computer schläft. Seine Truppen wehren sich trotzdem', true);
    this.ui.refresh();
  }

  toggleErase(): void {
    if (!this.session.world.creative) return;
    this.cancelPlacing();
    this.session.tool = this.session.tool === 'erase' ? 'none' : 'erase';
    if (this.session.tool === 'erase') this.ui.toast('Antippen, was zerstört werden soll', true);
    this.ui.refresh();
  }

  /** Alle Kampfschiffe stellen sich um die gewählten Träger auf. */
  callEscort(): void {
    const { world } = this.session;
    const ships = this.session.selectedUnits().filter((u) => u.def.squadron);
    if (!this.command({ type: 'escort', units: ids(ships) })) return;
    const coming = world.units.filter((u) => !u.dead && u.escort && canEscort(u) && ships.some((s) => s.id === u.escort!.ship)).length;
    this.ui.toast(this.session.lock ? 'Das Geleit ist unterwegs' : `Geleit gerufen: ${coming} ${coming === 1 ? 'Schiff kommt' : 'Schiffe kommen'}`, true);
    this.audio.play('order');
    this.ui.refresh();
  }

  cancelTraining(unit: UnitType, name: string): void {
    if (this.session.lock) {
      this.session.lock.order({ type: 'cancelTraining', unit });
      return;
    }
    const problem = execute(this.session.world, HUMAN, { type: 'cancelTraining', unit });
    if (!problem) this.ui.toast(`${name} abgebrochen`, true);
    this.ui.refresh();
  }

  /** Bild in der Warteschlange angetippt: diesen Auftrag abbrechen, auch wenn er nur auf Geld wartet. */
  cancelQueued(unit: UnitType, name: string, at: number, squad: number | undefined, what: UnitType | SquadType): void {
    const loops = what in SQUADS && !squad;
    if (!this.command(loops ? { type: 'repeat', what, on: false } : { type: 'cancelTraining', unit, at, squad })) return;
    this.audio.play('click');
    this.ui.toast(`${name} abgebrochen`, true);
    this.ui.refresh();
  }

  toggleRepair(): void {
    const units = this.session.selectedUnits();
    if (units.length) {
      if (!this.command({ type: 'mend', units: ids(units) })) return;
      this.ui.toast('Zur Reparatur in die Basis', true);
      this.audio.play('order');
      return;
    }
    for (const b of this.session.selectedBuildings()) {
      this.command({ type: 'repair', buildings: [b.id], on: !b.repairing });
    }
  }

  /** Tor an der Stelle, an der die Mauer angetippt wurde, oder dort wieder zumauern. */
  toggleGate(): void {
    const piece = this.session.selectedBuildings()[0];
    if (!piece || !this.command({ type: 'gate', wall: piece.id })) return;
    this.audio.play('click');
    this.ui.refresh();
  }

  sell(): void {
    this.command({ type: 'sell', buildings: ids(this.session.selectedBuildings()) });
  }

  showBase(): void {
    const own = this.session.world.buildings.filter((b) => b.team === HUMAN);
    const base: Building | undefined = own.find((b) => b.type === 'hq') ?? own[0];
    if (!base) return;
    this.stage.look.x = base.x;
    this.stage.look.z = base.z + 2;
  }

  /** Zum Ort des letzten Alarms springen. */
  showAlarm(): void {
    const { ping } = this.session;
    if (!ping) return;
    this.stage.look.x = ping.x;
    this.stage.look.z = ping.z;
  }

  /** Reihum durch die Bulldozer schalten, freie zuerst. Gibt es nur einen, fährt die Kamera beim zweiten Mal hin. */
  nextBuilder(): void {
    const all = buildersOf(this.session.world, HUMAN).sort((a, b) => Number(a.order === 'build') - Number(b.order === 'build') || a.id - b.id);
    if (!all.length) {
      this.ui.toast('Kein Bulldozer vorhanden');
      return;
    }
    const now = all.findIndex((u) => this.session.selection.has(u));
    const next = all[(now + 1) % all.length]!;
    const again = now >= 0 && next === all[now];
    this.select([next]);
    if (again) this.lookAt([next]);
  }

  /** Was ein Klick hier bewirken würde, für den Mauszeiger. */
  hover(px: number, py: number): CursorKind {
    const s = this.session;
    s.hovered = null;
    if (s.ghost) return s.ghostProblem ? 'no' : 'build';
    if (isPower(s.tool) || s.tool === 'super' || s.tool === 'missile' || s.tool === 'airborne') return 'power';
    if (s.tool === 'box') return 'box';
    if (s.tool === 'conjure') return 'build';
    if (s.tool === 'erase') return 'attack';
    if (s.tool === 'attackMove') return 'attackMove';
    if (s.tool === 'guard' || s.tool === 'patrol') return 'guard';
    if (s.tool === 'sail') return 'move';
    const target = this.entityAt(px, py, false);
    s.hovered = target;
    const units = s.selectedUnits();
    if (!units.length) {
      if (target?.team === HUMAN) return 'select';
      const producer = s.selectedBuildings().some((b) => b.done && PRODUCERS.has(b.type));
      return producer && (!target || s.selectedBuildings().some((b) => takesFrom(b, target))) ? 'rally' : 'normal';
    }
    if (target?.kind === 'building' && isHouse(target)) {
      const foe = ownerOf(target) !== null && this.isFoe(target);
      if (units.every(isInfantry)) return 'enter';
      return foe ? 'attack' : units.some(isInfantry) ? 'enter' : 'move';
    }
    if (target?.kind === 'building' && isWall(target) && target.team === HUMAN) return units.some(isInfantry) && target.done ? 'enter' : 'move';
    if (target && units.some((u) => canBoard(u, target)) && target.team === HUMAN && (isHub(target) || freeRoom(target) > 0) && !s.selection.has(target)) return 'enter';
    if (target?.kind === 'building' && this.isFoe(target) && units.some((u) => u.def.captures)) return 'enter';
    if (target?.kind === 'building' && target.team === HUMAN && target.done && units.some((u) => isHurt(u) && mendsAt(u) === target.type)) return 'build';
    if (target && this.isFoe(target)) {
      const armed = units.filter((u) => u.def.weapon);
      if (!armed.length) return 'move';
      return armed.some((u) => effectWith(u, u.def.weapon!, target)) ? 'attack' : 'no';
    }
    if (target) {
      if (target.kind === 'building' && !target.done && units.some((u) => u.type === 'bulldozer')) return 'build';
      if (target.type === 'raffinerie' && units.some((u) => u.type === 'sammler')) return 'harvest';
      return 'select';
    }
    const g = this.stage.groundAt(px, py);
    if (units.some((u) => u.type === 'sammler') && s.world.ore.some((o) => o.amount > 0 && Math.hypot(o.x - g.x, o.z - g.z) < 2.6)) return 'harvest';
    const cell = cellAt(g.x, g.z);
    const possible = units.some((u) => u.def.armor === 'air' || (u.def.armor === 'ship' ? SEA_CELLS[cell] : !ROCK_CELLS[cell]));
    return s.world.vision[cell] && !possible ? 'no' : 'move';
  }

  /** Escape: Schritt für Schritt abbrechen. false = es gab nichts abzubrechen. */
  cancel(): boolean {
    const s = this.session;
    if (s.ghost) this.cancelPlacing();
    else if (s.tool !== 'none') s.tool = 'none';
    else if (s.selection.size) s.selection.clear();
    else return false;
    this.ui.refresh();
    return true;
  }

  /* ---------- Bauen ---------- */

  toggleBuilding(type: BuildingType): void {
    if (this.session.ghost?.type === type) {
      this.cancelPlacing();
      return;
    }
    const problem = missingForBuilding(this.session.world, HUMAN, type);
    if (problem) {
      this.ui.toast(problem);
      this.audio.play('error');
      return;
    }
    this.audio.play('click');
    this.startPlacing(type);
  }

  /** Finger oder Maus gesetzt: Hier beginnt eine neue Mauer. */
  beginWall(x: number, z: number): void {
    const wall = this.session.ghost?.wall;
    if (!wall) return;
    wall.lines.push([x, z, x, z]);
    wall.drawing = true;
    this.replanWall(false);
  }

  drawWall(x: number, z: number): void {
    const wall = this.session.ghost?.wall;
    const line = wall?.drawing && wall.lines.at(-1);
    if (!line || cellAt(line[2], line[3]) === cellAt(x, z)) return;
    [line[2], line[3]] = [x, z];
    this.replanWall(false);
  }

  /** Linie losgelassen: Sie bleibt als Entwurf stehen, gebaut wird erst mit dem Knopf. `keep` = false verwirft sie. */
  endWall(keep = true): void {
    const wall = this.session.ghost?.wall;
    if (!wall?.drawing) return;
    wall.drawing = false;
    if (!keep) wall.lines.pop();
    this.replanWall(true);
  }

  /** Letzte Linie zurücknehmen. */
  undoWall(): void {
    const wall = this.session.ghost?.wall;
    if (!wall?.lines.length) return;
    wall.lines.pop();
    wall.drawing = false;
    this.audio.play('click');
    this.replanWall(true);
  }

  private replanWall(thorough: boolean): void {
    const wall = this.session.ghost!.wall!;
    wall.plan = wall.lines.length ? planWalls(this.session.world, HUMAN, wall.lines, thorough) : null;
    this.ui.refresh();
  }

  /** Die Vorschau beginnt an der nächsten gültigen Stelle zur Bildmitte. */
  private startPlacing(type: BuildingType): void {
    const s = this.session;
    const { look } = this.stage;
    if (type === 'mauer') {
      s.ghost = {
        type, x: look.x, z: look.z, facing: 0, builders: ids(s.selectedUnits().filter((u) => u.type === 'bulldozer')),
        wall: { lines: [], drawing: false, plan: null, zoom: this.stage.distance },
      };
      // Weiter weg, damit die ganze Basis ins Bild passt
      this.stage.zoomTo(Math.max(this.stage.distance, WALLS.view));
      s.tool = 'none';
      s.selection.clear();
      this.ui.toast('Zeichne so viele Mauern, wie du willst, und tippe dann auf „Bauen“. Zwei Finger verschieben die Karte.', true);
      this.ui.refresh();
      return;
    }
    // Vom Bildmittelpunkt in Kreisen nach außen, bis eine Stelle passt
    let [x, z] = [look.x, look.z];
    search: for (let ring = 0; ring < 40; ring++) {
      const count = Math.max(1, ring * 6);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const [px, pz] = [look.x + Math.cos(a) * ring * 1.5, look.z + Math.sin(a) * ring * 1.5];
        if (!canPlace(s.world, type, px, pz, undefined, s.facing)) continue;
        [x, z] = [px, pz];
        break search;
      }
    }
    if (Math.hypot(x - look.x, z - look.z) > 18) [look.x, look.z] = [x, z];
    const builders = ids(s.selectedUnits().filter((u) => u.type === 'bulldozer'));
    s.ghost = { type, x, z, facing: s.facing, builders };
    s.tool = 'none';
    s.selection.clear();
    this.ui.refresh();
  }

  moveGhost(x: number, z: number): void {
    const { ghost } = this.session;
    if (!ghost) return;
    ghost.x = x;
    ghost.z = z;
  }

  /** Gebäude beim Platzieren um eine Vierteldrehung weiterdrehen. */
  turnGhost(): void {
    const { ghost } = this.session;
    if (!ghost) return;
    ghost.facing = this.session.facing = nextFacing(ghost.facing);
    this.audio.play('click');
    this.ui.refresh();
  }

  confirmPlacing(): void {
    const { ghost } = this.session;
    if (!ghost) return;
    const { type, x, z, facing, builders } = ghost;
    if (type === 'mauer') {
      if (!ghost.wall?.lines.length || !this.command({ type: 'wall', lines: ghost.wall.lines, units: builders })) return;
      if (!this.session.world.creative) this.ui.toast('Der Bulldozer baut die Mauer Stück für Stück', true);
      this.cancelPlacing();
      return;
    }
    if (this.session.world.creative) {
      if (this.command({ type: 'conjure', team: this.session.side, building: type, x, z, facing })) this.cancelPlacing();
      return;
    }
    if (!this.command({ type: 'build', building: type, x, z, facing, units: builders })) return;
    this.cancelPlacing();
    const { world } = this.session;
    if (!builderAt(world, world.buildings.at(-1)!)) this.ui.toast('Der Bulldozer baut das danach', true);
  }

  cancelPlacing(): void {
    const wall = this.session.ghost?.wall;
    if (wall && this.stage.distance > wall.zoom) this.stage.zoomTo(wall.zoom);
    this.session.ghost = null;
    this.ui.refresh();
  }
}
