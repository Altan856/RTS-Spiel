/**
 * Seeschlacht in Linie: Treffen zwei Verbände aufeinander, reiht sich jeder zu einer Kolonne quer zum Gegner auf und zieht feuernd daran vorbei.
 * Hier werden nur die Plätze vergeben, gefahren und geschossen wird in `units.ts`.
 */
import { clamp, turnTowards, wrapAngle } from '../core/math';
import { BATTLE_LINE } from '../data/rules';
import { cellAt, SEA_ROOM } from '../map/terrain';
import type { Unit, World } from './types';
import { shift } from './units';
import { allied } from './world';

/** Platz in der Schlachtlinie: Ort und gemeinsamer Kurs. */
export interface LineSlot { x: number; z: number; heading: number }

const L = BATTLE_LINE;
const isWarship = (u: Unit): boolean => u.def.broadside !== undefined && !u.dead;
/** Wer einem ausdrücklichen Fahrbefehl folgt, die Stellung hält oder nicht kämpfen soll, bleibt für sich. */
const joins = (u: Unit): boolean => isWarship(u) && u.stance === 'frei' && (u.order === 'attackMove' || u.order === 'attack' || (u.order === 'idle' && u.target !== null));

const middle = (list: readonly Unit[]): [number, number] => [list.reduce((s, u) => s + u.x, 0) / list.length, list.reduce((s, u) => s + u.z, 0) / list.length];

/** Einmal je Sekunde. */
export function stepFleets(w: World): void {
  const ships = w.units.filter(isWarship);
  for (const u of ships) if (u.line && !joins(u)) u.line = null;
  if (ships.length < 3) {
    for (const u of ships) u.line = null;
    return;
  }
  const open = new Set(ships.filter(joins));
  while (open.size) {
    // Zusammen gehört, wer nah beieinander fährt
    const first = open.values().next().value!;
    const squadron = [first];
    open.delete(first);
    for (let i = 0; i < squadron.length; i++) for (const o of open) {
      if (o.team !== first.team || Math.hypot(o.x - squadron[i]!.x, o.z - squadron[i]!.z) > L.together) continue;
      squadron.push(o);
      open.delete(o);
    }
    formLine(w, squadron, ships);
  }
}

function formLine(w: World, own: Unit[], ships: readonly Unit[]): void {
  const none = (): void => own.forEach((u) => (u.line = null));
  if (own.length < 2) return none();
  const [ox, oz] = middle(own);
  const near = ships.filter((s) => !allied(w, s.team, own[0]!.team) && Math.hypot(s.x - ox, s.z - oz) < L.sight).sort((a, b) => Math.hypot(a.x - ox, a.z - oz) - Math.hypot(b.x - ox, b.z - oz));
  if (!near.length) return none();
  // Nur der nächste Verband zählt, nicht jedes Schiff am Horizont
  const foes = near.filter((s) => Math.hypot(s.x - near[0]!.x, s.z - near[0]!.z) < L.together);
  const [ex, ez] = middle(foes);
  const away = Math.hypot(ex - ox, ez - oz) || 1;
  const [nx, nz] = [(ex - ox) / away, (ez - oz) / away];
  // Kurs quer zum Gegner, in die Richtung, in die die meisten schon fahren
  let [tx, tz] = [-nz, nx];
  const drift = own.reduce((s, u) => s + (Math.sin(u.line?.heading ?? u.heading) * tx + Math.cos(u.line?.heading ?? u.heading) * tz), 0);
  if (drift < 0) [tx, tz] = [-tx, -tz];
  let heading = Math.atan2(tx, tz);
  // Eine Linie, die steht, schwenkt nur langsam, sonst käme nie jemand an seinem Platz an
  const standing = own.filter((u) => u.line);
  if (standing.length * 2 >= own.length) {
    const before = Math.atan2(standing.reduce((s, u) => s + Math.sin(u.line!.heading), 0), standing.reduce((s, u) => s + Math.cos(u.line!.heading), 0));
    heading = before + clamp(wrapAngle(heading - before), -L.swing, L.swing);
    [tx, tz] = [Math.sin(heading), Math.cos(heading)];
  }
  // Senkrecht zum Kurs, zum Gegner hin
  const side = tz * (ex - ox) - tx * (ez - oz) >= 0 ? 1 : -1;
  const [px, pz] = [tz * side, -tx * side];
  // Die Linie gleitet mit ihren Schiffen, aber nie weit am Gegner vorbei
  const along = clamp((ox - ex) * tx + (oz - ez) * tz, -L.slide, L.slide);
  // Beide Verbände reihen sich um dieselbe Mitte auf, jeder auf seiner Seite
  const across = (ex - ox) * px + (ez - oz) * pz;
  const back = across / 2 + L.distance / 2;
  const [cx, cz] = [ex + tx * along - px * back, ez + tz * along - pz * back];
  const row = [...own].sort((a, b) => a.x * tx + a.z * tz - (b.x * tx + b.z * tz) || a.id - b.id);
  const spots: number[] = [];
  row.forEach((u, i) => spots.push(i ? spots[i - 1]! + (row[i - 1]!.def.body.length + u.def.body.length) / 2 + L.gap : 0));
  const half = spots.at(-1)! / 2;
  row.forEach((u, i) => {
    const s = spots[i]! - half;
    const [x, z] = [cx + tx * s, cz + tz * s];
    // Zu nah am Ufer: Dann kämpft dieses Schiff wie bisher allein
    u.line = SEA_ROOM[cellAt(x, z)]! >= L.room ? { x, z, heading } : null;
  });
}

/** Ein Schiff auf seinem Platz in der Linie halten. false = es hat keinen und kämpft für sich. */
export function keepLine(w: World, u: Unit, dt: number): boolean {
  const { line } = u;
  if (!line) return false;
  const [sin, cos] = [Math.sin(line.heading), Math.cos(line.heading)];
  const [dx, dz] = [line.x - u.x, line.z - u.z];
  const ahead = dx * sin + dz * cos;
  const aside = dx * cos - dz * sin;
  const far = Math.hypot(dx, dz) > L.join;
  // Weit weg: geradewegs hin. Sonst auf Kurs bleiben und sanft auf die Linie einschwenken
  const wanted = far ? Math.atan2(dx, dz) : line.heading + clamp(aside * 0.05, -0.8, 0.8);
  u.heading = turnTowards(u.heading, wanted, u.def.turnRate! * dt);
  const aligned = Math.max(0.15, Math.cos(wrapAngle(wanted - u.heading)));
  // Wer seitlich noch weit weg ist, holt mit mehr Fahrt auf und steht dann schnell in der Linie
  const pace = far ? 1 : clamp(L.pace + ahead * 0.045 + Math.abs(aside) * 0.035, 0.06, 1);
  u.speed += (u.def.speed * pace * aligned - u.speed) * Math.min(1, dt * 0.9);
  const [x, z] = [u.x + Math.sin(u.heading) * u.speed * dt, u.z + Math.cos(u.heading) * u.speed * dt];
  // Vor dem Bug muss Wasser bleiben
  const bow = u.def.body.length / 2 + 3;
  if (SEA_ROOM[cellAt(x + Math.sin(u.heading) * bow, z + Math.cos(u.heading) * bow)]! < 2) {
    u.speed = 0;
    return true;
  }
  shift(w, u, x - u.x, z - u.z);
  return true;
}
