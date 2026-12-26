/** Abwechslung je Runde: Ereignisse, Kisten auf der Karte und umkämpfte Stellungen. Alles würfelt mit dem Zufall der Partie. */
import { MAPS } from '../data/map';
import { EVENT_RULES, EVENTS, type EventType, STORM_NAMES, type VictoryType, ZONES } from '../data/variety';
import { CELL, cellAt, cellX, cellZ, landConnected, WORLD } from '../map/terrain';
import { freeSpot } from './collision';
import { freeCellNear } from './pathing';
import type { Crate, Team, World } from './types';
import { allied, spawnUnit } from './world';

export const isEvent = (w: World, kind: EventType): boolean => w.variety?.now?.kind === kind && w.time < w.variety.now.until;

/** Schaltet Ereignisse und Siegziel ein. */
export function addVariety(w: World, events: boolean, goal: VictoryType): void {
  // Auf Inseln käme zu Fuß niemand zu den Stellungen
  const wanted = landConnected ? goal : 'vernichten';
  w.variety = { goal: wanted, next: events ? EVENT_RULES.first : null, now: null, last: null, crates: [], zones: [], points: w.sides.map(() => 0) };
  if (wanted !== 'vorherrschaft') return;
  // Mitte und zwei gespiegelte Plätze quer zur Linie zwischen den Basen
  const [[ax, az], [bx, bz]] = [w.homes[0], w.homes.find((_, t) => !allied(w, t as Team, 0)) ?? w.homes[1]!];
  const length = Math.hypot(bx - ax, bz - az) || 1;
  const [nx, nz] = [-(bz - az) / length, (bx - ax) / length];
  const reach = WORLD * 0.27;
  const open = (x: number, z: number): [number, number] => {
    const cell = freeCellNear(w, cellAt(x, z));
    return [cellX(cell), cellZ(cell)];
  };
  const [mx, mz] = open(WORLD / 2, WORLD / 2);
  const [px, pz] = open(WORLD / 2 + nx * reach, WORLD / 2 + nz * reach);
  const [qx, qz] = open(WORLD - px, WORLD - pz);
  w.variety.zones = [[mx, mz, 'A'], [px, pz, 'B'], [qx, qz, 'C']].map(([x, z, name]) => ({ x: x as number, z: z as number, name: name as string, side: null, claim: null, progress: 0 }));
}

/** Einmal je Sekunde. */
export function stepVariety(w: World): void {
  const v = w.variety;
  if (!v || w.result) return;
  if (v.now && w.time >= v.now.until) v.now = null;
  if (v.next !== null && w.time >= v.next) {
    const [from, to] = EVENT_RULES.every;
    v.next = w.time + from! + w.rng.next() * (to! - from!);
    startEvent(w, drawEvent(w));
  }
  stepCrates(w);
  stepZones(w);
}

/** Zieht ein Ereignis, nie zweimal dasselbe hintereinander. */
function drawEvent(w: World): EventType {
  const open = (Object.keys(EVENTS) as EventType[]).filter((k) => k !== w.variety!.last && (landConnected || !EVENTS[k].land));
  let r = w.rng.next() * open.reduce((sum, k) => sum + EVENTS[k].weight, 0);
  return open.find((k) => (r -= EVENTS[k].weight) < 0) ?? open[0]!;
}

export function startEvent(w: World, kind: EventType): void {
  const v = w.variety!;
  const def = EVENTS[kind];
  v.last = kind;
  if (def.seconds) v.now = { kind, until: w.time + def.seconds };
  if (kind === 'satellit') w.scans.push({ team: 0, x: WORLD / 2, z: WORLD / 2, t: def.seconds, radius: WORLD });
  if (kind === 'abwurf') {
    addCrate(w, 'vorrat', WORLD / 2, WORLD / 2);
    mirrored(w, 'vorrat');
  }
  if (kind === 'panzer') mirrored(w, 'panzer');
  const crate = kind === 'abwurf' || kind === 'panzer' ? v.crates.at(-1)! : null;
  w.emit({ type: 'event', kind, name: kind === 'sturm' ? STORM_NAMES[MAPS[w.map].climate] : def.name, text: def.text, at: crate && { x: crate.x, z: crate.z } });
}

/** Zwei Kisten auf gespiegelten Plätzen, damit keine Seite im Vorteil ist. */
function mirrored(w: World, content: Crate['content']): void {
  const angle = w.rng.next() * Math.PI * 2;
  const r = WORLD * EVENT_RULES.spread * (0.45 + w.rng.next() * 0.55);
  const [x, z] = [WORLD / 2 + Math.cos(angle) * r, WORLD / 2 + Math.sin(angle) * r];
  addCrate(w, content, x, z);
  addCrate(w, content, WORLD - x, WORLD - z);
}

function addCrate(w: World, content: Crate['content'], x: number, z: number): void {
  const cell = freeCellNear(w, cellAt(x, z));
  w.variety!.crates.push({ id: w.nextId++, content, x: cellX(cell), z: cellZ(cell), lands: w.time + EVENT_RULES.fall, until: w.time + EVENT_RULES.fall + EVENT_RULES.keep });
}

/** Wer am Boden zuerst an der Kiste ist, bekommt den Inhalt. */
function stepCrates(w: World): void {
  const v = w.variety!;
  for (const c of v.crates) {
    if (w.time < c.lands) continue;
    const finder = w.units.find((u) => !u.dead && u.def.armor !== 'air' && u.def.armor !== 'ship' && u.fall <= 0 && Math.hypot(u.x - c.x, u.z - c.z) < EVENT_RULES.reach + u.radius * 0.5);
    if (!finder) continue;
    c.until = 0;
    if (c.content === 'vorrat') w.money[finder.team] += EVENT_RULES.supplies;
    else for (const [i, type] of EVENT_RULES.tanks.entries()) spawnUnit(w, type, finder.team, ...freeSpot(w, type, c.x + i * 3 * CELL - CELL, c.z), { heading: finder.heading });
    w.emit({ type: 'crateTaken', team: finder.team, content: c.content, amount: c.content === 'vorrat' ? EVENT_RULES.supplies : EVENT_RULES.tanks.length, x: c.x, z: c.z });
  }
  if (v.crates.some((c) => c.until <= w.time)) v.crates = v.crates.filter((c) => c.until > w.time);
}

/** Stellungen: Steht nur ein Bündnis darin, nimmt es sie nach ein paar Sekunden ein und behält sie, bis ein anderes das tut. */
function stepZones(w: World): void {
  const v = w.variety!;
  for (const zone of v.zones) {
    const inside = new Set(w.units.filter((u) => !u.dead && u.def.weapon && u.def.armor !== 'air' && u.def.armor !== 'ship' && Math.hypot(u.x - zone.x, u.z - zone.z) < ZONES.radius).map((u) => w.sides[u.team]!));
    const side = inside.size === 1 ? [...inside][0]! : null;
    if (side === null || side === zone.side) zone.progress = Math.max(0, zone.progress - (inside.size > 1 ? 0 : 1));
    else if (zone.claim !== side) [zone.claim, zone.progress] = [side, 1];
    else if (++zone.progress >= ZONES.captureSeconds) {
      [zone.side, zone.progress] = [side, 0];
      w.emit({ type: 'zoneTaken', side, name: zone.name, x: zone.x, z: zone.z });
    }
    if (zone.side === null || w.time < ZONES.opens) continue;
    v.points[zone.side] = (v.points[zone.side] ?? 0) + 1;
    if (v.points[zone.side]! >= ZONES.points) w.result = zone.side === w.sides[0] ? 1 : -1;
  }
}
