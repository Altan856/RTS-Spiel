/** Festnehmen, abführen, einsperren, retten und ausbrechen. Gefangene sind keine Einheiten: Niemand zielt auf sie, und sie nehmen keine Befehle an. */
import { CAPTIVES as C, type CaptiveKind, MEDIC } from '../data/captives';
import { SEA_LEVEL } from '../data/map';
import { cellAt, heightAt, SEA_CELLS, WORLD } from '../map/terrain';
import { distAt, fieldToCell, freeCellNear, inFront, isBlocked, nextWaypoint } from './pathing';
import { execute } from './commands';
import { earn } from './income';
import type { Building, Captive, Team, Unit, World } from './types';
import { helpNear } from './medics';
import { canRescue, stepRescue, toJet } from './rescue';
import { allied, spawnUnit } from './world';

const UNREACHED = 65535;
const manned = (u: Unit): boolean => u.def.armor === 'infantry' && !u.dead && u.fall <= 0 && !u.houseId && u.def.weapon !== undefined;

/** Freie Plätze: Wer schon unterwegs ist, zählt mit. */
export const roomIn = (w: World, b: Building): number => (b.def.cells ?? 0) - (b.inmates?.length ?? 0) - w.captives.filter((c) => c.jail === b.id).length;
export const jailFor = (w: World, team: Team, x: number, z: number): Building | null =>
  w.buildings.filter((b) => b.team === team && b.def.cells && b.done && !b.dead && roomIn(w, b) > 0).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] ?? null;

export function addCaptive(w: World, kind: CaptiveKind, team: Team, x: number, z: number, heading: number, wait = 0): void {
  if (w.captives.filter((c) => c.jail === null).length >= C.most) return;
  if (x < 4 || z < 4 || x > WORLD - 4 || z > WORLD - 4) return;
  // Im Wasser überlebt nur ein Pilot, er hat eine Rettungsinsel dabei
  const sea = SEA_CELLS[cellAt(x, z)] === 1;
  if (sea && kind !== 'pilot') return;
  w.captives.push({ ...(sea && { sea }), id: w.nextId++, kind, team, x, z, prevX: x, prevZ: z, heading, lands: w.time + wait, until: w.time + wait + (kind === 'pilot' ? C.pilotFor : C.lieFor), jail: null, by: null, grip: 0, waypoint: null, repathIn: 0 });
}

/** Schleudersitz: Hier und dann kommt der Pilot am Fallschirm herunter. Dieselbe Bahn zeichnet die Darstellung. */
export function seatPath(from: { x: number; y: number; z: number }, heading: number, t: number): { x: number; y: number; z: number } {
  const S = C.seat;
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const up = t < S.riseFor ? 11 * t - 6 * t * t : S.rise - (t - S.riseFor) * S.fall;
  const drift = Math.min(t, S.boost) * S.boostSpeed + t * S.drift;
  return { x: from.x + sin * drift + cos * t * S.aside, y: from.y + 1 + up, z: from.z + cos * drift - sin * t * S.aside };
}

/** Nach einem Abschuss: Hat der Pilot überlebt? */
export function ejectPilot(w: World, u: Unit, wreckId: number, crash: { x: number; z: number }): void {
  if (C.ejects.includes(u.type)) {
    if (wreckId % 4 === 0) return;
    const S = C.seat;
    const floor = (x: number, z: number): number => Math.max(SEA_LEVEL, heightAt(x, z));
    let t = S.riseFor + (u.y + 1 + S.rise - floor(u.x, u.z) - 0.2) / S.fall;
    const spot = seatPath(u, u.heading, t);
    t += (floor(u.x, u.z) - floor(spot.x, spot.z)) / S.fall;
    const { x, z } = seatPath(u, u.heading, t);
    addCaptive(w, 'pilot', u.team, x, z, u.heading, t + S.delay);
  } else if (C.helicopters.includes(u.type) && w.rng.next() < C.helicopterLuck) addCaptive(w, 'pilot', u.team, crash.x + w.rng.centered() * 5, crash.z + w.rng.centered() * 5, u.heading, 2.6);
}

/** Wird ein Soldat erschossen, bleibt er manchmal schwer verletzt liegen. */
export function isWounded(w: World, u: Unit): boolean {
  if (u.def.armor !== 'infantry' || u.fall > 0 || SEA_CELLS[cellAt(u.x, u.z)] || w.rng.next() >= C.woundedShare || w.captives.length >= C.most) return false;
  const before = w.captives.length;
  addCaptive(w, 'verwundet', u.team, u.x, u.z, u.heading);
  if (w.captives[before]) w.captives[before].soldier = u.type;
  return true;
}

/** Der Panzer brennt, aber der Turm ist noch drauf: Einer aus der Besatzung kommt vielleicht heraus und rennt weg. */
export function bailCrew(w: World, u: Unit): void {
  const { share, run, delay } = C.crew;
  if (w.rng.next() >= share) return;
  const before = w.captives.length;
  addCaptive(w, 'besatzung', u.team, u.x, u.z, u.heading, delay);
  if (w.captives.length === before) return;
  const c = w.captives[before]!;
  const turn = u.heading + Math.PI + w.rng.centered() * 2.4;
  const far = run[0] + w.rng.next() * (run[1] - run[0]);
  c.flee = [u.x + Math.sin(turn) * far, u.z + Math.cos(turn) * far];
}

/** Rennt weg, bis er weit genug ist oder etwas im Weg steht. */
function flee(w: World, c: Captive, dt: number): void {
  const [dx, dz] = [c.flee![0] - c.x, c.flee![1] - c.z];
  const far = Math.hypot(dx, dz);
  const way = C.crew.pace * dt;
  c.heading = Math.atan2(dx, dz);
  const [x, z] = [c.x + (dx / far) * way, c.z + (dz / far) * way];
  if (far <= way || isBlocked(w, cellAt(x, z)) || SEA_CELLS[cellAt(x, z)]) c.flee = undefined;
  else [c.x, c.z] = [x, z];
}

/** Hat diese Seite einen Transporthubschrauber, der kommen könnte? */
const flyers = (w: World, team: Team): boolean => w.units.some((u) => canRescue(u) && u.team === team);

export function stepCaptives(w: World, dt: number): void {
  stepRescue(w, dt);
  if (!w.captives.length) return;
  for (const c of w.captives) {
    [c.prevX, c.prevZ] = [c.x, c.z];
    if (w.time < c.lands) continue;
    if (c.to !== undefined) {
      toJet(w, c, dt);
      continue;
    }
    // Der Hubschrauber, der ihn hochzog, ist weg: Er fällt zurück
    if (c.hoist && !w.units.some((u) => u.id === c.hoist!.by && !u.dead && u.rescue === c.id)) c.hoist = undefined;
    if (c.hoist) continue;
    if (c.load) {
      if (w.units.some((u) => u.id === c.load!.by && !u.dead && u.rescue === c.id)) continue;
      c.load = undefined;
    }
    // Verbunden, aber kein Hubschrauber ist gekommen: Er steht vor Ort wieder auf
    if (c.stable !== undefined && c.jail === null && (w.time - c.stable > MEDIC.wait || !flyers(w, c.team))) {
      rescue(w, c);
      continue;
    }
    if (c.kind === 'pilot' && !c.waits) {
      c.waits = true;
      w.emit({ type: 'captive', what: 'wartet', kind: c.kind, team: c.team, x: c.x, z: c.z, amount: 0 });
    }
    if (c.flee) {
      flee(w, c, dt);
      continue;
    }
    if (c.pull) {
      drag(w, c, dt);
      continue;
    }
    if (c.jail !== null) walk(w, c, dt);
    if (!c.gone && !c.sea) meet(w, c, dt);
    if (!c.gone && c.jail === null && w.time > c.until) c.gone = true;
  }
  if (w.captives.some((c) => c.gone)) w.captives = w.captives.filter((c) => !c.gone);
}

/** Wer steht daneben: jemand, der ihn festnimmt, oder ein Kamerad? */
function meet(w: World, c: Captive, dt: number): void {
  c.checkIn = (c.checkIn ?? 0) - dt;
  if (c.checkIn > 0) return;
  c.checkIn = 0.2;
  let near: Unit | null = null;
  let best: number = C.reach;
  for (const u of w.units) {
    if (Math.abs(u.x - c.x) > best || Math.abs(u.z - c.z) > best || !manned(u)) continue;
    const friend = allied(w, u.team, c.team);
    // Schon abgeführt: Dann zählt nur noch, ob ihn jemand befreit
    if (!friend && c.jail !== null) continue;
    const d = Math.hypot(u.x - c.x, u.z - c.z);
    if (d < best) [best, near] = [d, u];
  }
  if (!near) {
    c.grip = 0;
    c.by = null;
    if (c.jail === null) fetch(w, c);
    return;
  }
  if (c.by !== near.team) [c.by, c.grip] = [near.team, 0];
  c.grip += 0.2;
  if (c.grip < C.seconds) return;
  if (allied(w, near.team, c.team)) {
    if (c.kind !== 'verwundet') return rescue(w, c);
    // Schon in Deckung oder verbunden: Jetzt warten alle auf den Sanitäter oder den Hubschrauber
    if (c.stable !== undefined || (c.safe && helpNear(w, c))) return;
    return near.order === 'idle' && !near.target ? startDrag(w, c, near) : rescue(w, c);
  }
  const jail = jailFor(w, near.team, c.x, c.z);
  if (!jail) {
    // Ohne Gefängnis wird er bewacht, solange jemand danebensteht
    c.until = Math.max(c.until, w.time + 8);
    if (!c.told) w.emit({ type: 'captive', what: 'keinPlatz', kind: c.kind, team: near.team, x: c.x, z: c.z, amount: 0 });
    c.told = true;
    return;
  }
  const cell = gateOf(w, jail);
  if (distAt(w, fieldToCell(w, cell), freeCellNear(w, cellAt(c.x, c.z))) >= UNREACHED) {
    // Kein Landweg: Austausch gegen einen Teil des Geldes
    const amount = Math.round(C.reward[c.kind] * C.exchange);
    earn(w, near.team, amount);
    w.emit({ type: 'captive', what: 'ausgetauscht', kind: c.kind, team: near.team, x: c.x, z: c.z, amount });
    c.gone = true;
    return;
  }
  [c.jail, c.grip, c.waypoint, c.repathIn] = [jail.id, 0, null, 0];
  w.emit({ type: 'captive', what: 'verhaftet', kind: c.kind, team: near.team, x: c.x, z: c.z, amount: 0 });
}

/** Ein freier Soldat in der Nähe geht von selbst hin, mit demselben Befehl, den auch der Spieler gibt. Wer Stellung halten soll, bleibt. */
function fetch(w: World, c: Captive): void {
  if (w.units.some((u) => u.id === c.sent && !u.dead && u.order === 'move')) return;
  let best: number = C.fetch;
  let who: Unit | null = null;
  // Um verbundene oder in Deckung gezogene Verletzte kümmert sich der Sanitäter
  if (c.stable !== undefined || w.units.some((u) => u.aid === c.id && !u.dead)) return;
  for (const u of w.units) {
    if ((c.safe && allied(w, u.team, c.team)) || u.patrol !== undefined || u.order !== 'idle' || u.target || u.stance === 'halten' || Math.abs(u.x - c.x) > best || Math.abs(u.z - c.z) > best || !manned(u)) continue;
    const d = Math.hypot(u.x - c.x, u.z - c.z);
    if (d < best && (allied(w, u.team, c.team) || jailFor(w, u.team, c.x, c.z))) [best, who] = [d, u];
  }
  if (!who) return;
  c.sent = who.id;
  execute(w, who.team, { type: 'move', units: [who.id], x: c.x, z: c.z });
}

const gateOf = (w: World, b: Building): number => freeCellNear(w, cellAt(...inFront(b, 1.2)));

/** Weg vom nächsten Gegner, ohne Gegner in der Nähe dorthin, wo der Helfer herkam. */
function startDrag(w: World, c: Captive, u: Unit): void {
  let best: number = C.drag.from;
  let heading = Math.atan2(u.x - c.x, u.z - c.z);
  for (const o of w.units) {
    if (o.dead || !o.def.weapon || allied(w, o.team, c.team)) continue;
    const d = Math.hypot(o.x - c.x, o.z - c.z);
    if (d < best) [best, heading] = [d, Math.atan2(c.x - o.x, c.z - o.z)];
  }
  c.puller = u.id;
  c.pull = { heading, left: C.drag.seconds };
  c.grip = 0;
}

/** Der Helfer geht gebückt voraus, der Verletzte schleift hinterher. Bekommt der Helfer etwas anderes zu tun, lässt er los. */
function drag(w: World, c: Captive, dt: number): void {
  const u = w.units.find((o) => o.id === c.puller);
  const pull = c.pull!;
  const loose = !u || u.dead || u.order !== 'idle' || u.target !== null || Math.hypot(u.x - c.x, u.z - c.z) > C.reach * 1.5;
  if (!loose) {
    pull.left -= dt;
    const [sin, cos] = [Math.sin(pull.heading), Math.cos(pull.heading)];
    const [x, z] = [u.x + sin * C.drag.pace * dt, u.z + cos * C.drag.pace * dt];
    if (!isBlocked(w, cellAt(x, z))) {
      [u.x, u.z, u.homeX, u.homeZ] = [x, z, x, z];
      const [bx, bz] = [x - sin * C.drag.behind, z - cos * C.drag.behind];
      const share = Math.min(1, dt * 4);
      [c.x, c.z] = [c.x + (bx - c.x) * share, c.z + (bz - c.z) * share];
    }
    u.heading = c.heading = pull.heading;
    if (pull.left > 0) return;
  }
  c.pull = c.puller = undefined;
  if (loose) return;
  c.safe = true;
  // Ist ein Sanitäter in der Nähe, übernimmt der. Sonst hilft ihm der Kamerad selbst auf
  if (!helpNear(w, c)) rescue(w, c);
}

function rescue(w: World, c: Captive): void {
  c.gone = true;
  let amount = 0;
  if (c.kind !== 'verwundet') {
    amount = C.rescued[c.kind];
    earn(w, c.team, amount);
  } else {
    const u = spawnUnit(w, c.soldier ?? 'schuetze', c.team, c.x, c.z, { heading: c.heading });
    u.hp = u.maxHp * (c.stable !== undefined ? MEDIC.revived : C.revived);
  }
  w.emit({ type: 'captive', what: 'gerettet', kind: c.kind, team: c.team, x: c.x, z: c.z, amount });
}

/** Zu Fuß ins Gefängnis. Fällt es unterwegs, bleibt er stehen und ist wieder frei. */
function walk(w: World, c: Captive, dt: number): void {
  const jail = w.buildings.find((b) => b.id === c.jail);
  if (!jail || jail.dead) {
    [c.jail, c.until] = [null, w.time + C.lieFor];
    return;
  }
  const [gx, gz] = inFront(jail, 0.4);
  if (Math.hypot(gx - c.x, gz - c.z) < 1.7) {
    c.gone = true;
    (jail.inmates ??= []).push({ kind: c.kind, team: c.team });
    earn(w, jail.team, C.reward[c.kind], jail);
    w.emit({ type: 'captive', what: 'eingeliefert', kind: c.kind, team: jail.team, x: jail.x, z: jail.z, amount: C.reward[c.kind] });
    return;
  }
  c.repathIn -= dt;
  if (c.repathIn <= 0 || !c.waypoint) {
    c.repathIn = 0.4;
    const close = Math.hypot(gx - c.x, gz - c.z) < 5;
    c.waypoint = close ? [gx, gz] : nextWaypoint(w, c.x, c.z, fieldToCell(w, gateOf(w, jail)), 0.5) ?? [gx, gz];
  }
  const [dx, dz] = [c.waypoint[0] - c.x, c.waypoint[1] - c.z];
  const far = Math.hypot(dx, dz);
  if (far < 0.4) {
    c.repathIn = 0;
    return;
  }
  // Verletzte humpeln
  const way = Math.min(far, C.pace * (c.kind === 'verwundet' ? 0.75 : 1) * dt);
  c.heading = Math.atan2(dx, dz);
  const [x, z] = [c.x + (dx / far) * way, c.z + (dz / far) * way];
  if (isBlocked(w, cellAt(x, z)) && !isBlocked(w, cellAt(c.x, c.z)) && Math.hypot(gx - c.x, gz - c.z) > 3) c.repathIn = 0;
  else [c.x, c.z] = [x, z];
}

/** Das Gefängnis ist zerstört: Häftlinge brechen aus, die ersten greifen wieder zur Waffe. */
export function breakOut(w: World, b: Building): void {
  const inmates = b.inmates ?? [];
  if (!inmates.length) return;
  inmates.slice(0, C.breakout).forEach((p, i) => {
    const a = (i / Math.min(C.breakout, inmates.length)) * Math.PI * 2;
    const cell = freeCellNear(w, cellAt(b.x + Math.sin(a) * (b.radius + 2), b.z + Math.cos(a) * (b.radius + 2)));
    if (cell < 0) return;
    const r = b.radius + 2;
    const u = spawnUnit(w, 'schuetze', p.team, b.x + Math.sin(a) * r, b.z + Math.cos(a) * r, { heading: a });
    u.hp = u.maxHp * C.revived;
  });
  w.emit({ type: 'captive', what: 'ausbruch', kind: 'pilot', team: b.team, x: b.x, z: b.z, amount: inmates.length });
  b.inmates = [];
}

/** Laufende Einnahmen eines Gefängnisses je Sekunde. */
export const jailRate = (b: Building): number => (b.inmates?.length ?? 0) * C.perSecond;
