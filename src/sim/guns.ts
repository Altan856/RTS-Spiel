/** Nebenstellungen der Abwehranlagen: Jede sucht sich ihr Ziel selbst, dreht sich dorthin und feuert. Und die Feuerleitung durch Radartürme. */
import { turned } from '../core/facing';
import { turnTowards, wrapAngle } from '../core/math';
import type { GunDef } from '../data/buildings';
import { RULES } from '../data/rules';
import { effectFrom, findTarget, isDoomed, reachFor, shoot, tubeOf } from './combat';
import type { Building, Entity, World } from './types';
import { distanceTo, isHuman, isSeen, lowPower, startHeading } from './world';

export interface GunState {
  /** Richtung auf der Karte. */
  angle: number;
  prev: number;
  cooldown: number;
  scanIn: number;
  burstLeft: number;
  side: 1 | -1;
  target: Entity | null;
  /** Spielzeit des letzten Schusses, für den Rücklauf der Rohre. */
  fired: number;
}

/** Lage einer Stellung auf der Karte. */
export function gunSpot(b: { x: number; z: number; facing: Building['facing'] }, g: GunDef): [x: number, z: number] {
  const [dx, dz] = turned(b.facing, g.at[0], g.at[1]);
  return [b.x + dx, b.z + dz];
}

/** Zustand der Stellungen. Er wird nicht gespeichert, nach dem Laden richten sie sich einfach neu aus. */
export function gunsOf(b: Building): GunState[] {
  return (b.guns ??= (b.def.guns ?? []).map((_, i) => ({ angle: b.turret, prev: b.turret, cooldown: 0.6 + i * 0.4, scanIn: i * 0.12, burstLeft: 0, side: 1, target: null, fired: -99 })));
}

/** Steht ein Radarturm mit Feuerleitung in der Nähe, geht das Nachladen schneller. */
export function hasteOf(w: World, b: Building): number {
  let best = 1;
  for (const t of w.buildings) {
    const { guides } = t.def;
    if (guides && t.team === b.team && t.done && !t.dead && t.stun <= 0 && Math.hypot(t.x - b.x, t.z - b.z) < guides.radius && !lowPower(w, t.team)) best = Math.max(best, guides.haste);
  }
  return best;
}

export function stepGuns(w: World, b: Building, dt: number): void {
  const states = gunsOf(b);
  b.def.guns!.forEach((g, i) => {
    const s = states[i]!;
    const { weapon } = g;
    const [x, z] = gunSpot(b, g);
    s.prev = s.angle;
    s.cooldown -= dt;
    s.scanIn -= dt;
    const fits = (t: Entity): boolean => !t.dead && distanceTo(b, t) <= weapon.range * reachFor(weapon, t) && effectFrom(b, weapon.kind, t) > 0 && !(isHuman(w, b.team) && !isSeen(w, t, b.team));
    if (s.target && (!fits(s.target) || (!s.burstLeft && isDoomed(w, s.target)))) s.target = null;
    if (!s.target && s.scanIn <= 0) {
      s.scanIn = 0.3;
      // Beide Stellungen teilen sich die Ziele auf, solange es genug gibt
      const others = states.filter((o) => o !== s).map((o) => o.target);
      s.target = findTarget(w, b, weapon, weapon.range, (t) => fits(t) && !others.includes(t)) ?? findTarget(w, b, weapon, weapon.range, fits);
    }
    const t = s.target;
    const { angle, speed } = RULES.towerSweep;
    const wanted = t ? Math.atan2(t.x - x, t.z - z) : startHeading(w, b.team) + Math.sin(w.time * speed * 1.3 + b.id + i * 2.1) * angle * 1.2;
    s.angle = turnTowards(s.angle, wanted, (t ? RULES.towerTurnRate * 1.5 : RULES.towerSweep.turnRate) * dt);
    if (!t || s.cooldown > 0 || Math.abs(wrapAngle(wanted - s.angle)) > 0.14 || (weapon.minRange && distanceTo(b, t) < weapon.minRange)) return;
    const { burst, muzzle } = weapon;
    if (burst) s.burstLeft = (s.burstLeft || burst.count) - 1;
    s.cooldown = burst && s.burstLeft ? burst.interval : (weapon.cooldown * (0.94 + w.rng.next() * 0.12)) / hasteOf(w, b);
    s.side = s.side === 1 ? -1 : 1;
    s.fired = w.time;
    const k = g.scale;
    shoot(w, b, t, { ...weapon, muzzle: { forward: muzzle.forward * k, height: muzzle.height * k, side: (muzzle.side ?? 0) * k } }, { x, y: b.y, z, angle: s.angle, side: tubeOf(weapon, s.burstLeft) ?? s.side, mount: i });
  });
}
