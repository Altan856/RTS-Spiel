/** Warntürme: machen feindliche Flugzeuge früh sichtbar und heulen, solange die Gefahr anhält. */
import { ALERT, MARKING } from '../data/rules';
import type { Building, Team, World } from './types';
import { allied, lowPower } from './world';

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
  for (const team of w.teams) {
    const towers = w.buildings.filter((b) => b.team === team && works(w, b));
    if (!towers.length) continue;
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

/** Alle Warntürme dieser Seite heulen. false = es gibt keinen. */
export function soundSirens(w: World, team: Team): boolean {
  const towers = w.buildings.filter((b) => b.team === team && works(w, b));
  for (const b of towers) {
    if (b.alertUntil < w.time) b.alertFrom = w.time;
    b.alertUntil = w.time + ALERT.sirenFor;
  }
  return towers.length > 0;
}
