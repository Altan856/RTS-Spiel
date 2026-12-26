/** Warntürme: machen feindliche Flugzeuge früh sichtbar und schlagen Alarm. */
import { ALERT } from '../data/rules';
import type { Team, World } from './types';
import { allied, lowPower } from './world';

/** Einmal je Sekunde. */
export function stepWarnings(w: World): void {
  for (const b of w.buildings) {
    const { warns } = b.def;
    if (!warns || !b.done || b.dead || b.stun > 0 || lowPower(w, b.team)) continue;
    const raiders = w.units.filter((u) => !u.dead && u.def.armor === 'air' && !allied(w, u.team, b.team) && (u.flight ? u.flight.alt > 3 : u.hover > 0.4) && Math.hypot(u.x - b.x, u.z - b.z) < warns);
    if (!raiders.length) continue;
    if (allied(w, b.team, 0)) for (const u of raiders) u.spotted = Math.max(u.spotted, w.time + 1.5);
    const towers = w.buildings.filter((o) => o.team === b.team && o.def.warns);
    if (towers.some((o) => o.alertUntil > 0 && w.time < o.alertUntil - ALERT.sirenFor + ALERT.airAlertEvery)) continue;
    soundSirens(w, b.team);
    const first = raiders.reduce((p, q) => (Math.hypot(q.x - b.x, q.z - b.z) < Math.hypot(p.x - b.x, p.z - b.z) ? q : p));
    w.emit({ type: 'airAlert', team: b.team, tower: b, x: first.x, z: first.z, count: raiders.length });
  }
}

/** Alle Warntürme dieser Seite heulen. false = es gibt keinen. */
export function soundSirens(w: World, team: Team): boolean {
  const towers = w.buildings.filter((b) => b.team === team && b.def.warns && b.done && !b.dead);
  for (const b of towers) b.alertUntil = w.time + ALERT.sirenFor;
  return towers.length > 0;
}
