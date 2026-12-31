/**
 * Vorausschauendes Fahren: Jede Einheit prüft einige Richtungen vor sich und nimmt die beste freie.
 * Ist alles zu, wartet sie, bittet parkende Kameraden um Platz oder setzt ein Stück zurück.
 */
import { SAILING, STEERING } from '../data/rules';
import { WORLD } from '../map/terrain';
import { type Capsule, capsuleOf, freeSpot, gapBetween, wreckCapsules } from './collision';
import { setGoal } from './orders';
import { lineIsFree } from './pathing';
import type { Unit, World } from './types';
import { flies, layerOf, squeezes, swims } from './units';

interface Neighbour {
  c: Capsule;
  /** null bei Wracks. */
  u: Unit | null;
}

/** Nachbarschaft in einem groben Raster, einmal je Schritt aufgebaut. */
const CELL = 8;
let columns = 0;
let grid: Neighbour[][] = [];

export function buildNeighbourhood(w: World): void {
  columns = Math.ceil(WORLD / CELL);
  grid = Array.from({ length: columns * columns }, () => []);
  const add = (n: Neighbour): void => {
    const x = Math.min(columns - 1, Math.max(0, Math.floor(n.c.x / CELL)));
    const z = Math.min(columns - 1, Math.max(0, Math.floor(n.c.z / CELL)));
    grid[z * columns + x]!.push(n);
  };
  for (const u of w.units) if (!u.dead && !u.flight) add({ c: capsuleOf(u), u });
  for (const c of wreckCapsules(w)) add({ c, u: null });
}

function around(u: Unit, reach: number): Neighbour[] {
  const list: Neighbour[] = [];
  const at = (v: number): number => Math.min(columns - 1, Math.max(0, Math.floor(v / CELL)));
  const layer = layerOf(u);
  for (let z = at(u.z - reach); z <= at(u.z + reach); z++) {
    for (let x = at(u.x - reach); x <= at(u.x + reach); x++) {
      for (const n of grid[z * columns + x] ?? []) {
        if (n.u === u || (n.u ? layerOf(n.u) !== layer : layer !== 'land')) continue;
        // Soldaten machen Fahrzeugen selbst Platz.
        if (n.u && u.def.turnRate && !n.u.def.turnRate) continue;
        if (Math.abs(n.c.x - u.x) < reach && Math.abs(n.c.z - u.z) < reach) list.push(n);
      }
    }
  }
  return list;
}

/** Steht die Einheit absichtlich, sodass andere um sie herum müssen? */
export const holdsPosition = (u: Unit): boolean => u.speed < 0.4;

export interface Steering {
  /** Fahrtrichtung als Winkel. */
  angle: number;
  /** Anteil der Höchstgeschwindigkeit, 0 = warten. */
  pace: number;
}

/** Seitliche Richtungen in Bogenmaß, von geradeaus nach außen. */
const OFFSETS = [0, 0.3, 0.6, 0.95, 1.35, 1.8];
const path: Capsule = { x: 0, z: 0, hx: 0, hz: 0, r: 0 };
const gap = { distance: 0, nx: 0, nz: 0 };
const result: Steering = { angle: 0, pace: 1 };

/** Beste Richtung zum Wegpunkt. `room`: Entfernung bis zum Ziel, dahinter ist egal, was steht. */
export function steer(w: World, u: Unit, angle: number, room: number, dt: number): Steering {
  if (swims(u)) return sail(w, u, angle, room, dt);
  u.steerIn -= dt;
  if (u.steerIn <= 0) {
    u.steerIn = STEERING.every * (0.8 + w.rng.next() * 0.4);
    decide(w, u, angle, room);
  }
  // Fortschritt messen. Springt die Entfernung nach oben, hat sich das Ziel geändert.
  if (room < u.closest - 0.8 || room > u.closest + 12) {
    u.closest = room;
    u.noProgressFor = 0;
  } else u.noProgressFor += dt;
  if (u.noProgressFor > STEERING.patience && u.def.turnRate && !u.target && u.steerIn <= dt) {
    const other = faceToFace(u, angle);
    if (other) {
      // Beide machen sich schmal, sonst schiebt einer allein.
      u.squeezeFor = other.squeezeFor = STEERING.squeezeSeconds;
      u.reverseFor = other.reverseFor = 0;
      u.noProgressFor = other.noProgressFor = 0;
    }
  }
  // Soldaten Nase an Nase in einer schmalen Gasse schieben sich aneinander vorbei
  if (!u.def.turnRate && !flies(u) && u.noProgressFor > STEERING.patienceInfantry && u.squeezeFor <= 0 && u.steerPace < 0.1 && !u.target) {
    const other = faceToFace(u, angle);
    if (other && !other.def.turnRate) {
      u.squeezeFor = other.squeezeFor = STEERING.squeezeInfantry;
      u.noProgressFor = other.noProgressFor = 0;
      u.steerIn = other.steerIn = 0;
    }
  }
  if (u.steerPace > 0.08) u.blockedFor = Math.max(0, u.blockedFor - dt * 2);
  else {
    u.blockedFor += dt;
    if (u.blockedFor > STEERING.askAfter && u.blockedFor - dt <= STEERING.askAfter) askForRoom(w, u, angle);
    if (u.blockedFor > STEERING.reverseAfter && u.def.turnRate && u.squeezeFor <= 0) {
      u.blockedFor = 0;
      u.reverseFor = STEERING.reverseSeconds * (0.6 + w.rng.next() * 0.8);
      // Beim nächsten Versuch andersherum probieren
      u.steerSide = u.steerSide === 1 ? -1 : 1;
    }
  }
  result.angle = angle + u.steerOffset;
  result.pace = u.steerPace;
  return result;
}

/** Höchstfahrt, im Verband auch weniger. */
const topOf = (u: Unit): number => Math.min(u.def.speed, u.pace ?? Infinity);

/** Wohin fährt der andere? Wer einen Auftrag hat, ist gleich auf seinem Kurs, auch wenn er gerade erst wendet oder Fahrt aufnimmt. */
function courseOf(n: Unit, c: Capsule): [vx: number, vz: number, hx: number, hz: number] {
  const under = (n.order === 'move' || n.order === 'attackMove') && n.waypoint;
  if (!under) return [Math.sin(n.heading) * n.speed, Math.cos(n.heading) * n.speed, c.hx, c.hz];
  const [dx, dz] = [under[0] - n.x, under[1] - n.z];
  const far = Math.hypot(dx, dz);
  if (far < 2) return [0, 0, c.hx, c.hz];
  const pace = Math.max(n.speed, topOf(n) * 0.7);
  const half = Math.hypot(c.hx, c.hz);
  return [(dx / far) * pace, (dz / far) * pace, (dx / far) * half, (dz / far) * half];
}

/** Eigene Schiffe in Fahrt weichen einander nicht in Schlangenlinien aus. Sie regeln nur das Tempo und schieben sich zur Not aneinander vorbei. */
const inConvoy = (u: Unit, n: Unit): boolean => n.team === u.team && (n.order !== 'idle' || n.speed > 0.4);

/** Liegt einer aus dem Verband dicht vor dem Bug, wird sein Tempo gehalten. */
function convoyPace(u: Unit, angle: number): number {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  let pace = 1;
  for (const { u: n } of around(u, u.def.body.length + 20)) {
    // Der Träger bremst nicht hinter seinen Begleitern, sonst warten beide aufeinander
    if (!n || !inConvoy(u, n) || n.escort?.ship === u.id) continue;
    const [dx, dz] = [n.x - u.x, n.z - u.z];
    const along = dx * sin + dz * cos;
    const room = along - (n.def.body.length + u.def.body.length) / 2;
    if (along <= 0 || room > 6 || Math.abs(dx * cos - dz * sin) > (n.def.body.width + u.def.body.width) / 2 + 1) continue;
    pace = Math.min(pace, Math.max(0.12, ((n.speed / u.def.speed) * Math.max(0, room + 2)) / 6));
  }
  return pace;
}

/** Kurse, die ein Schiff abwägt, als Abweichung vom geraden Weg. */
const COURSES = Array.from({ length: 11 }, (_, i) => (i - 5) * 0.18);
const ahead: Capsule = { x: 0, z: 0, hx: 0, hz: 0, r: 0 };
const other: Capsule = { x: 0, z: 0, hx: 0, hz: 0, r: 0 };

/**
 * Schiffe wenden langsam und sind lang, deshalb schauen sie einige Sekunden voraus: Sie rechnen für mehrere Kurse durch,
 * wo sie und die anderen dann sind, und nehmen den, der niemandem zu nahe kommt und am wenigsten vom Weg und vom bisherigen Kurs abweicht.
 */
function sail(w: World, u: Unit, angle: number, room: number, dt: number): Steering {
  const { every, seconds, margin, patience, ghost } = SAILING;
  if (room < u.closest - 0.8 || room > u.closest + 12) {
    u.closest = room;
    u.noProgressFor = 0;
  } else u.noProgressFor += dt;
  u.blockedFor = u.reverseFor = 0;
  u.steerIn -= dt;
  if (u.steerIn <= 0) {
    u.steerIn = every * (0.8 + w.rng.next() * 0.4);
    const { width, length } = u.def.body;
    // Mit dem Tempo rechnen, das es wirklich fährt. Sonst weicht ein gebremstes Schiff Zusammenstößen aus, die nie kommen
    const pace = Math.max(u.speed, topOf(u) * 0.7, 0.8);
    const horizon = Math.min(seconds, room / pace);
    // Steckt es zwischen anderen fest, schieben sie sich langsam aneinander vorbei
    if (u.noProgressFor > patience && u.squeezeFor <= 0 && room > length) [u.squeezeFor, u.noProgressFor] = [ghost, 0];
    const near = u.squeezeFor > 0 ? [] : around(u, pace * seconds + length + 30).filter((n) => n.u && n.u.escort?.ship !== u.id && !inConvoy(u, n.u)); // Dem Träger machen seine Begleiter Platz
    const follow = u.squeezeFor > 0 ? 1 : convoyPace(u, angle);
    let least = Infinity;
    // Der bisherige Kurs, bevor die Schleife ihn überschreibt
    const before = u.steerOffset;
    for (const offset of COURSES) {
      const [sin, cos] = [Math.sin(angle + offset), Math.cos(angle + offset)];
      let cost = Math.abs(offset) * SAILING.detour + Math.abs(offset - before) * SAILING.steady;
      let slow = follow;
      const half = (length - width) / 2;
      [ahead.hx, ahead.hz, ahead.r] = [sin * half, cos * half, width / 2];
      for (const { c, u: n } of near) {
        const [vx, vz, hx, hz] = courseOf(n!, c);
        [other.hx, other.hz, other.r] = [hx, hz, c.r];
        // Je Nachbar zählt nur der schlimmste Moment, sonst wiegt langes Nebeneinanderfahren schwerer als ein Zusammenstoß
        let worst = 0;
        for (let t = 0.8; t <= horizon; t += 0.8) {
          [ahead.x, ahead.z] = [u.x + sin * pace * t, u.z + cos * pace * t];
          [other.x, other.z] = [c.x + vx * t, c.z + vz * t];
          const { distance } = gapBetween(ahead, other, gap);
          if (distance >= margin) continue;
          worst = Math.max(worst, ((margin - distance) / margin) * (SAILING.fear / (1 + t * 0.25)));
          // Dicht vor dem Bug wird Fahrt weggenommen, statt aufzulaufen
          const inFront = (c.x - u.x) * sin + (c.z - u.z) * cos;
          if (distance < 1 && t < 3.3 && inFront > 0) slow = Math.min(slow, Math.max(0.15, (n!.speed / u.def.speed) * 0.8));
        }
        cost += worst;
      }
      const probe = Math.min(room, length * 0.5 + pace * 2.5);
      if (offset && !lineIsFree(w, u.x, u.z, u.x + sin * probe, u.z + cos * probe, Math.min(width / 2, 4))) cost += SAILING.shore;
      if (cost >= least) continue;
      [least, u.steerOffset, u.steerPace] = [cost, offset, slow];
    }
  }
  result.angle = angle + u.steerOffset;
  result.pace = u.steerPace;
  return result;
}

function decide(w: World, u: Unit, angle: number, room: number): void {
  const vehicle = Boolean(u.def.turnRate);
  const { width, length } = u.def.body;
  const front = length / 2;
  const look = Math.min(vehicle ? STEERING.look + u.speed * 0.7 : STEERING.lookInfantry, room + 0.4);
  const all = around(u, Math.max(look + front + 4, vehicle && u.speed > 1.5 ? STEERING.oncomingLook : 0));
  // Wer im selben Trupp in dieselbe Richtung fährt, ist kein Hindernis: Dicht hinter ihm wird nur sein Tempo gehalten
  const follow = vehicle && u.squeezeFor <= 0 ? columnPace(u, all, angle, room) : 1;
  const neighbours = vehicle ? all.filter((n) => !n.u || !inColumn(u, n.u, angle)) : all;
  if (!neighbours.length) {
    u.steerOffset = 0;
    u.steerPace = follow;
    return;
  }
  const r = width / 2 + (vehicle ? STEERING.clearance : 0.12);
  // Rechtsverkehr: Beide weichen zur selben Seite aus, schon bevor es eng wird.
  const traffic = vehicle && meetsTraffic(u, neighbours, angle);
  if (traffic) u.steerSide = KEEP_RIGHT;
  let best = -Infinity;
  for (const amount of OFFSETS) {
    for (const side of amount ? [u.steerSide, -u.steerSide] : [1]) {
      const offset = amount * side;
      const a = angle + offset;
      const free = freeWay(w, u, neighbours, a, offset, look, front, r);
      // Lieber geradeaus und lieber auf der bisherigen Seite bleiben
      const score = Math.min(1, free / look) - amount * 0.3 + (Math.abs(offset - u.steerOffset) < 0.16 ? 0.1 : 0) - (side !== u.steerSide && amount ? 0.06 : 0) + (traffic && offset === 0.3 * KEEP_RIGHT ? 0.2 : 0);
      if (score <= best) continue;
      best = score;
      u.steerOffset = offset;
      u.steerPace = Math.min(1, Math.max(0, free - 0.15) / (0.6 + u.def.speed * 0.35));
    }
    // Schon geradeaus frei: mehr muss nicht geprüft werden.
    if (best > 0.98 && !(traffic && !amount)) break;
  }
  u.steerPace = Math.min(u.steerPace, follow);
  if (u.steerOffset) u.steerSide = u.steerOffset > 0 ? 1 : -1;
}

/** Fährt der andere mit demselben Auftrag ungefähr in meine Richtung? */
const inColumn = (u: Unit, n: Unit, angle: number): boolean =>
  n.team === u.team && n.goalCell === u.goalCell && n.order === u.order && n.def.turnRate !== undefined && n.order !== 'idle' && !n.target && n.reverseFor <= 0 &&
  n.def.speed > u.def.speed * STEERING.overtake && (n.speed > 0.8 || u.speed < 1.5 || n.steerPace > 0.3) && Math.cos(Math.atan2(n.goalX - n.x, n.goalZ - n.z) - angle) > 0.3;

/** Abstand zum Vordermann in derselben Spur. */
function columnPace(u: Unit, list: Neighbour[], angle: number, room: number): number {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  let pace = 1;
  // Fast am Platz: hineinfahren, sonst steht die ganze Reihe hinter ihm
  if (room < STEERING.parkFrom) return 1;
  for (const { u: n } of list) {
    if (!n || !inColumn(u, n, angle)) continue;
    const [dx, dz] = [n.x - u.x, n.z - u.z];
    const along = dx * sin + dz * cos;
    if (along <= 0.5 || Math.abs(dx * cos - dz * sin) > (n.def.body.width + u.def.body.width) / 2 + 0.25) continue;
    // Sehen sich beide als Vordermann, etwa weil sich ihre Wege kreuzen, fährt der mit der kleineren Nummer
    const back = Math.atan2(n.goalX - n.x, n.goalZ - n.z);
    if (u.id < n.id && -dx * Math.sin(back) - dz * Math.cos(back) > 0) continue;
    const gapTo = along - (n.def.body.length + u.def.body.length) / 2;
    if (gapTo > 4) continue;
    pace = Math.min(pace, Math.max(0.1, (n.speed / u.def.speed) * 0.92 + (gapTo - 1.2) * 0.22));
  }
  return pace;
}

/** Vorzeichen der Abweichung nach rechts, aus Sicht des Fahrers. */
const KEEP_RIGHT = -1;

/** Kommt auf dem geplanten Weg jemand entgegen? */
function meetsTraffic(u: Unit, neighbours: Neighbour[], angle: number): boolean {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  return neighbours.some(({ c, u: n }) => {
    if (!n || n.speed < 0.6 || Math.sin(n.heading) * sin + Math.cos(n.heading) * cos > -0.4) return false;
    const [dx, dz] = [c.x - u.x, c.z - u.z];
    const along = dx * sin + dz * cos;
    return along > 0 && along < STEERING.oncomingLook && Math.abs(dx * cos - dz * sin) < (u.def.body.width + n.def.body.width) / 2 + 0.8;
  });
}

/** Steht direkt voraus ein Kamerad, der in die Gegenrichtung will? */
function faceToFace(u: Unit, angle: number): Unit | null {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const found = around(u, u.def.body.length + 5).find(({ c, u: n }) => {
    if (!n || n.team !== u.team || n.order === 'idle' || n.target) return false;
    if ((c.x - u.x) * sin + (c.z - u.z) * cos <= 0) return false;
    // Wohin er will, zählt mehr als wohin er beim Rangieren gerade zeigt.
    const [gx, gz] = n.order === 'move' || n.order === 'attackMove' ? [n.goalX - n.x, n.goalZ - n.z] : [Math.sin(n.heading), Math.cos(n.heading)];
    return gx * sin + gz * cos < 0;
  });
  return found?.u ?? null;
}

/** Freie Strecke in Richtung `a`, höchstens `look`. */
function freeWay(w: World, u: Unit, neighbours: Neighbour[], a: number, offset: number, look: number, front: number, r: number): number {
  const [sin, cos] = [Math.sin(a), Math.cos(a)];
  let free = look;
  const reach = look + front;
  path.x = u.x + sin * reach * 0.5;
  path.z = u.z + cos * reach * 0.5;
  path.hx = sin * reach * 0.5;
  path.hz = cos * reach * 0.5;
  path.r = r;
  for (const n of neighbours) {
    if (n.u && n.u === u.target && n.u.team !== u.team) continue;
    if (u.squeezeFor > 0 && (n.u ? n.u.team === u.team : squeezes(u))) continue;
    const dx = n.c.x - u.x;
    const dz = n.c.z - u.z;
    const along = dx * sin + dz * cos;
    // Was neben oder hinter uns ist, stört nicht beim Wegfahren.
    if (along <= 0.2) continue;
    if (gapBetween(path, n.c, gap).distance >= 0) continue;
    let distance = along - front - Math.abs(n.c.hx * sin + n.c.hz * cos) - n.c.r;
    if (n.u && n.u.speed > 0.5) {
      // Fährt der andere in dieselbe Richtung, bleibt der Abstand; kommt er entgegen, schrumpft er doppelt.
      const same = (Math.sin(n.u.heading) * sin + Math.cos(n.u.heading) * cos) * n.u.speed;
      distance += same > 0 ? same * 0.8 : same * 0.35;
    }
    if (distance < free) free = distance;
  }
  // Geradeaus ist der Weg schon geprüft, nur beim Ausweichen kann Fels oder ein Gebäude im Weg sein.
  if (offset && free > 0.4 && !flies(u)) {
    const probe = Math.min(free, 2.5) + front;
    if (!lineIsFree(w, u.x, u.z, u.x + sin * probe, u.z + cos * probe, u.def.body.width * 0.42)) free = Math.min(free, 0.3);
  }
  return Math.max(0, free);
}

/** Parkende Kameraden im Weg fahren selbst zur Seite. */
function askForRoom(w: World, u: Unit, angle: number): void {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  for (const n of around(u, u.def.body.length + 4)) {
    const other = n.u;
    if (!other || other.team !== u.team || other.order !== 'idle' || other.target || other.exit) continue;
    const dx = other.x - u.x;
    const dz = other.z - u.z;
    if (dx * sin + dz * cos < 0) continue;
    const side = dx * cos - dz * sin >= 0 ? 1 : -1;
    const away = u.def.body.width / 2 + other.def.body.length / 2 + 1.2;
    const [x, z] = freeSpot(w, other.type, u.x + sin * 2 + cos * side * (away + 1), u.z + cos * 2 - sin * side * (away + 1), other.heading);
    if (Math.hypot(x - other.x, z - other.z) > 14) continue;
    setGoal(w, other, x, z, 'move');
  }
}
