/** Zusätzliche Geschütze an Schiffen: Jedes sucht im eigenen Schussfeld ein Ziel, dreht sich dorthin und feuert. */
import { turnTowards, wrapAngle } from '../core/math';
import type { MountDef } from '../data/ships';
import type { WeaponDef } from '../data/weapons';
import { effectFrom, findTarget, isDoomed, reachFor, shoot, tubeOf } from './combat';
import type { Entity, Unit, World } from './types';
import { distanceTo } from './world';

export interface MountState {
  /** Drehung gegenüber dem Bug. */
  angle: number;
  prev: number;
  cooldown: number;
  scanIn: number;
  burstLeft: number;
  /** Bei Doppelrohren: welches dran ist. */
  side: 1 | -1;
  target: Entity | null;
}

export const newMounts = (defs: readonly MountDef[] | undefined): MountState[] =>
  (defs ?? []).map((d, i) => ({ angle: d.rest, prev: d.rest, cooldown: 1 + i * 0.23, scanIn: i * 0.07, burstLeft: 0, side: 1, target: null }));

export function stepMounts(w: World, u: Unit, dt: number): void {
  const [sin, cos] = [Math.sin(u.heading), Math.cos(u.heading)];
  u.def.mounts!.forEach((d, i) => {
    const m = u.mounts[i]!;
    const [side, forward, height] = d.at;
    const [x, z] = [u.x + cos * side + sin * forward, u.z - sin * side + cos * forward];
    m.prev = m.angle;
    m.cooldown -= dt;
    m.scanIn -= dt;
    /** Winkel zum Ziel gegenüber dem Bug, null wenn die eigenen Aufbauten im Weg sind. */
    const bearing = (t: Entity): number | null => {
      const a = wrapAngle(Math.atan2(t.x - x, t.z - z) - u.heading);
      return Math.abs(wrapAngle(a - d.rest)) <= d.arc ? a : null;
    };
    /** Flugzeuge bekommen Sprenggranaten, alles andere die normale Munition. */
    const loaded = (t: Entity): WeaponDef => (d.air && t.kind === 'unit' && t.def.armor === 'air' ? d.air : d.weapon);
    const fits = (t: Entity): boolean => !t.dead && distanceTo(u, t) <= loaded(t).range * reachFor(loaded(t), t) && effectFrom(u, loaded(t).kind, t) > 0 && bearing(t) !== null;
    if (m.target && !fits(m.target)) m.target = null;
    if (m.scanIn <= 0) {
      m.scanIn = 0.35;
      // Nahbereichsabwehr holt zuerst Flugzeuge herunter, sonst gilt das befohlene Ziel, dann das nächste im Schussfeld
      const against = d.air ?? d.weapon;
      const raider = (d.air || d.weapon.kind === 'gatling') && u.stance !== 'ruhe' ? findTarget(w, u, against, against.range, (t) => t.kind === 'unit' && t.def.armor === 'air' && fits(t)) : null;
      // Maschinengewehre halten Soldaten fern, für Panzer sind die Raketen da
      const men = d.weapon.kind === 'mg' && u.stance !== 'ruhe' ? findTarget(w, u, d.weapon, d.weapon.range, (t) => t.kind === 'unit' && t.def.armor === 'infantry' && fits(t)) : null;
      if (raider ?? men) m.target = raider ?? men;
      else if (u.target && fits(u.target)) m.target = u.target;
      else if (!m.target) m.target = u.stance === 'ruhe' ? null : findTarget(w, u, d.weapon, d.weapon.range, fits);
    }
    const t = m.target;
    const wanted = t ? bearing(t)! : d.rest;
    m.angle = turnTowards(m.angle, wanted, (t ? d.rate : d.rate * 0.4) * dt);
    if (!t || m.cooldown > 0 || Math.abs(wrapAngle(m.angle - wanted)) > 0.12) return;
    const weapon = loaded(t);
    const { burst, minRange, cooldown } = weapon;
    if (!m.burstLeft && isDoomed(w, t)) {
      m.target = null;
      return;
    }
    if (minRange && distanceTo(u, t) < minRange) return;
    if (burst) m.burstLeft = (m.burstLeft || burst.count) - 1;
    m.cooldown = burst && m.burstLeft ? burst.interval : cooldown * (0.92 + w.rng.next() * 0.16);
    m.side = m.side === 1 ? -1 : 1;
    shoot(w, u, t, weapon, { x, y: u.y + height, z, angle: wrapAngle(u.heading + m.angle), side: tubeOf(weapon, m.burstLeft) ?? m.side, mount: i });
  });
}
