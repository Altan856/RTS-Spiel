/** Dauerklänge aus der Lage auf dem Schlachtfeld: Motoren, Rotoren, Brände, ferne Front, Wind und Brandung. */
import { SIREN_FADE, SIRENS } from '../data/sounds';
import type { Loop } from '../data/sounds';
import { cellAt, hasSea, MAP, SEA_CELLS } from '../map/terrain';
import { allied, isSeen } from '../sim/world';
import type { World } from '../sim/types';

/** Räder statt Ketten. */
const WHEELS: ReadonlySet<string> = new Set(['fuchs', 'hagel', 'technical', 'sprengwagen', 'taifun', 'kuppel', 'transporter', 'sammler', 'lichtlanze', 'wuestenjaeger', 'donnerkeil', 'kampfgespann', 'jaguar']);

export function ambience(w: World, at: { x: number; z: number; range: number }, heat: number): Partial<Record<Loop, number>> {
  const sum: Partial<Record<Loop, number>> = {};
  const add = (loop: Loop, x: number, z: number, level: number, reach = 1): void => {
    const near = 1 - Math.hypot(x - at.x, z - at.z) / (at.range * reach);
    if (near > 0) sum[loop] = (sum[loop] ?? 0) + level * near ** 1.4;
  };
  for (const u of w.units) {
    if (u.dead || !isSeen(w, u)) continue;
    const { armor } = u.def;
    if (u.flight) {
      if (u.def.hauler) {
        // Turbinen: im Stand still, beim Rollen leiser als im Flug
        if (u.flight.phase !== 'parked' || u.flight.lift) add('l-duese', u.x, u.z, u.flight.alt > 0.5 ? 0.7 : 0.4, 1.7);
      } else if (u.flight.alt > 0.5) add('l-duese', u.x, u.z, 0.5, 1.4);
    } else if (armor === 'air') add('l-hubschrauber', u.x, u.z, 0.55, 1.4);
    else if (armor === 'ship') add('l-schiff', u.x, u.z, 0.15 + Math.min(1, u.speed / 5) * 0.4);
    else if (armor === 'vehicle') add(WHEELS.has(u.type) ? 'l-laster' : 'l-panzer', u.x, u.z, 0.05 + Math.min(1, u.speed / 6) * 0.34);
  }
  for (const b of w.buildings) if (b.done && !b.dead && b.hp < b.maxHp * 0.5 && isSeen(w, b)) add('l-feuer', b.x, b.z, 0.6);
  // Eigene Sirenen hört man überall, in der Nähe laut
  for (const b of w.buildings) {
    if (b.alertUntil <= w.time || !b.done || b.dead || !allied(w, b.team, 0)) continue;
    const loop = SIRENS[w.countries[b.team]];
    // Erst laut, nach ein paar Sekunden nur noch im Hintergrund
    const tired = 1 - (1 - SIREN_FADE.rest) * Math.min(1, Math.max(0, w.time - b.alertFrom - SIREN_FADE.loudFor) / SIREN_FADE.over);
    sum[loop] = Math.max(sum[loop] ?? 0, tired * (0.3 + 1.1 * Math.max(0, 1 - Math.hypot(b.x - at.x, b.z - at.z) / (at.range * 1.5))));
  }
  // Viele Motoren werden nicht beliebig laut
  for (const k of Object.keys(sum) as Loop[]) sum[k] = 1 - Math.exp(-sum[k]! * 1.3);
  sum['l-front'] = heat * 0.7;
  sum[MAP.climate === 'schnee' ? 'l-schneewind' : 'l-wind'] = 0.8;
  if (hasSea) {
    let sea = 0;
    for (const [dx, dz] of [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]] as const) if (SEA_CELLS[cellAt(at.x + dx, at.z + dz)]) sea++;
    sum['l-brandung'] = 0.15 + sea * 0.17;
  }
  return sum;
}
