/** Verstrahlte, brennende und vergiftete Gebiete. Sie schaden allen, die darin stehen, und vergehen mit der Zeit. */
import { HAZARD_TICK, HAZARDS } from '../data/superweapons';
import { hullGap } from '../core/hull';
import { damageRaw } from './combat';
import type { World } from './types';

export function stepHazards(w: World, dt: number): void {
  if (!w.hazards.length) return;
  w.hazardIn -= dt;
  for (const h of w.hazards) h.left -= dt;
  if (w.hazards.some((h) => h.left <= 0)) w.hazards = w.hazards.filter((h) => h.left > 0);
  if (w.hazardIn > 0) return;
  w.hazardIn = HAZARD_TICK;
  const near = (e: { x: number; z: number }, h: { x: number; z: number; radius: number }): boolean => Math.hypot(e.x - h.x, e.z - h.z) < h.radius;
  for (const u of w.units) {
    if (u.dead || (u.def.armor === 'air' && u.y > 3)) continue;
    // Mehrere Wolken übereinander zählen nur einmal, die schlimmste gilt.
    let worst = 0;
    let team = u.team;
    for (const h of w.hazards) {
      if (u.def.armor === 'ship' ? hullGap(u, h.x, h.z) >= h.radius : !near(u, h)) continue;
      const d = HAZARDS[h.kind][u.def.armor === 'infantry' ? 'infantry' : 'vehicle'] * Math.min(1, h.left / 8);
      if (d > worst) [worst, team] = [d, h.team];
    }
    if (worst) damageRaw(w, u, worst * HAZARD_TICK, team);
  }
  for (const b of w.buildings) {
    const h = b.dead ? undefined : w.hazards.find((o) => HAZARDS[o.kind].building > 0 && near(b, { ...o, radius: o.radius + b.radius * 0.5 }));
    if (h) damageRaw(w, b, HAZARDS[h.kind].building * HAZARD_TICK, h.team);
  }
}
