/** Warntürme: machen feindliche Flugzeuge früh sichtbar und heulen, solange die Gefahr anhält. */
import { ALERT, MARKING } from '../data/rules';
import { BOMBING } from '../data/bombing';
import { carriesBombs } from './missiles';
import type { Building, Team, World } from './types';
import { allied, lowPower } from './world';

const ANTI_AIR = new Set<Building['type']>(['luftabwehr', 'flak', 'abfang']);
const works = (w: World, b: Building): boolean => b.def.warns !== undefined && b.done && !b.dead && b.stun <= 0 && !lowPower(w, b.team);

/** Einmal je Sekunde. */
export function stepWarnings(w: World): void {
  // Aufklärer markieren, was sie sehen
  for (const r of w.units) {
    if (!r.def.marks || r.dead || r.stun > 0) continue;
    for (const u of w.units) if (!u.dead && !allied(w, u.team, r.team) && Math.hypot(u.x - r.x, u.z - r.z) < r.def.marks) u.marked = { side: w.sides[r.team], until: w.time + MARKING.seconds };
  }
  // Fahrbare Fernabwehr sieht mit eigenem Radar, heult aber nicht
  for (const r of w.units) {
    if (!r.def.radar || r.dead || r.stun > 0 || !allied(w, r.team, 0)) continue;
    for (const u of w.units) {
      if (u.dead || u.def.armor !== 'air' || allied(w, u.team, r.team) || !(u.flight ? u.flight.alt > 3 : u.hover > 0.4)) continue;
      if (Math.hypot(u.x - r.x, u.z - r.z) < r.def.radar) u.spotted = Math.max(u.spotted, w.time + 1.5);
    }
  }
  // Das Radar der Flugabwehr sieht hoch fliegende Bomber von weitem
  const radar = w.buildings.filter((b) => ANTI_AIR.has(b.type) && b.done && !b.dead && b.stun <= 0 && allied(w, b.team, 0) && !lowPower(w, b.team));
  if (radar.length) for (const u of w.units) {
    if (u.dead || !u.flight || u.flight.alt <= BOMBING.ceiling || allied(w, u.team, 0)) continue;
    if (radar.some((b) => Math.hypot(u.x - b.x, u.z - b.z) < BOMBING.radar.most + 8)) u.spotted = Math.max(u.spotted, w.time + 1.5);
  }
  for (const team of w.teams) {
    const towers = w.buildings.filter((b) => b.team === team && works(w, b));
    if (!towers.length) {
      bombersNear(w, team);
      continue;
    }
    let count = 0;
    let first = { x: 0, z: 0, d: Infinity };
    for (const u of w.units) {
      if (u.dead || u.def.armor !== 'air' || allied(w, u.team, team) || !(u.flight ? u.flight.alt > 3 : u.hover > 0.4)) continue;
      const d = Math.min(...towers.map((b) => Math.hypot(u.x - b.x, u.z - b.z) - b.def.warns!));
      if (d > 0) continue;
      count++;
      if (allied(w, team, 0)) u.spotted = Math.max(u.spotted, w.time + 1.5);
      if (d < first.d) first = { x: u.x, z: u.z, d };
    }
    const struck = w.buildings.some((b) => b.team === team && w.time - b.struckAt < ALERT.sirenAfterHit);
    if (count || struck) soundSirens(w, team);
    const tower = towers[0]!;
    if (!count || w.time - Math.max(...towers.map((b) => b.alerted)) < ALERT.airAlertEvery) continue;
    for (const b of towers) b.alerted = w.time;
    w.emit({ type: 'airAlert', team, tower, x: first.x, z: first.z, count });
  }
}

/** Fliegeralarm ohne Warnturm: Erst wenn Bomber schon nah sind, heult die Zentrale. */
function bombersNear(w: World, team: Team): void {
  const hq = w.buildings.find((b) => b.team === team && b.type === 'hq' && b.done && !b.dead);
  if (!hq) return;
  const near = w.units.filter((u) => !u.dead && u.flight && !allied(w, u.team, team) && carriesBombs(u) && w.buildings.some((b) => b.team === team && Math.hypot(b.x - u.x, b.z - u.z) < BOMBING.alarm));
  if (!near.length) return;
  if (hq.alertUntil < w.time) hq.alertFrom = w.time;
  hq.alertUntil = w.time + ALERT.sirenFor;
  if (w.time - hq.alerted < ALERT.airAlertEvery) return;
  hq.alerted = w.time;
  w.emit({ type: 'airAlert', team, tower: hq, x: near[0]!.x, z: near[0]!.z, count: near.length });
}

/** Alle Warntürme dieser Seite heulen. false = es gibt keinen. */
export function soundSirens(w: World, team: Team): boolean {
  const towers = w.buildings.filter((b) => b.team === team && works(w, b));
  for (const b of towers) {
    if (b.alertUntil < w.time) b.alertFrom = w.time;
    b.alertUntil = w.time + ALERT.sirenFor;
  }
  return towers.length > 0;
}
