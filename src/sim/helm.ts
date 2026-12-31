/**
 * Ruder und Fahrt der Schiffe: Das Ruder braucht einen Moment, bis es greift, gedreht wird um einen Punkt im Vorschiff,
 * sodass das Heck ausschert. In der Kurve geht Fahrt verloren, und ohne Antrieb gleitet das Schiff aus.
 */
import { clamp, wrapAngle } from '../core/math';
import { HELM } from '../data/rules';
import type { Unit, World } from './types';
import { shift } from './units';

/** Dreht das Schiff auf einen Kurs zu, einen Schritt weit. */
export function helm(w: World, u: Unit, wanted: number, dt: number): void {
  const most = u.def.turnRate! * clamp(u.speed / (u.def.speed * HELM.fullAt), HELM.thruster, 1);
  const bite = u.def.turnRate! * HELM.bite;
  const off = wrapAngle(wanted - u.heading);
  // Rechtzeitig Gegenruder geben, damit der Bug nicht über den Kurs hinausschwingt
  const rate = Math.sign(off) * Math.min(most, Math.sqrt(2 * bite * Math.abs(off)) * 0.85, Math.abs(off) / dt);
  const before = u.yaw ?? 0;
  u.yaw = before + clamp(rate - before, -bite * dt, bite * dt);
  swing(w, u, u.yaw * dt);
}

/** Dreht um den Drehpunkt im Vorschiff: Der Bug schwenkt wenig, das Heck weit nach außen. */
function swing(w: World, u: Unit, by: number): void {
  if (Math.abs(by) < 1e-6) return;
  const lever = u.def.body.length * HELM.pivot;
  const next = wrapAngle(u.heading + by);
  shift(w, u, (Math.sin(u.heading) - Math.sin(next)) * lever, (Math.cos(u.heading) - Math.cos(next)) * lever);
  u.heading = next;
}

/** Anteil der Höchstfahrt, der in dieser Kurve übrig bleibt. */
export const wayInTurn = (u: Unit): number => 1 - HELM.drag * Math.min(1, Math.abs(u.yaw ?? 0) / u.def.turnRate!);

/** Maschine aus: Hat sich das Schiff in diesem Schritt nicht selbst bewegt, gleitet es mit dem Rest seiner Fahrt aus. */
export function glide(w: World, u: Unit, x: number, z: number, heading: number, speed: number, dt: number): void {
  if (u.exit || u.stun > 0) {
    u.yaw = 0;
    return;
  }
  // Auf dem Weg zum Liegeplatz steuert das Boot selbst. Das Ruder darf hier nicht zurückgestellt werden, sonst greift es nie
  if (u.landAt || u.berth !== undefined) return;
  if (u.heading === heading && u.yaw) {
    u.yaw *= Math.max(0, 1 - dt * HELM.settle);
    if (Math.abs(u.yaw) < 0.004) u.yaw = 0;
    else swing(w, u, u.yaw * dt);
  }
  if (speed < 0.08 || u.speed > 0 || Math.hypot(u.x - x, u.z - z) > speed * dt * 0.5) return;
  u.speed = speed * Math.max(0, 1 - dt * HELM.coast);
  if (u.speed < 0.08) u.speed = 0;
  shift(w, u, Math.sin(u.heading) * u.speed * dt, Math.cos(u.heading) * u.speed * dt);
}
