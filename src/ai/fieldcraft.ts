/** Der Computer gräbt Wachen ein und nebelt angeschlagene Panzer ein, mit denselben Befehlen wie ein Mensch. */
import { LEVELS } from '../data/difficulty';
import { AI_FIELDCRAFT as AI } from '../data/fieldcraft';
import { execute } from '../sim/commands';
import { canDig, smokeReady } from '../sim/fieldcraft';
import type { Team, World } from '../sim/types';

export function useFieldcraft(w: World, team: Team, base: { x: number; z: number }): void {
  if (LEVELS.indexOf(w.difficulty) < AI.from) return;
  const dig: number[] = [];
  for (const u of w.units) {
    if (u.team !== team || u.dead) continue;
    if (smokeReady(w, u) && u.hp < u.maxHp * AI.below && w.time - u.lastHit < AI.hit) execute(w, team, { type: 'smoke', units: [u.id] });
    // Nur jeder zweite, die anderen bleiben beweglich
    else if (!u.dug && u.id % AI.every === 0 && canDig(u) && u.def.weapon && u.order === 'idle' && !u.target && !u.inWave && Math.hypot(u.x - base.x, u.z - base.z) < AI.near) dig.push(u.id);
  }
  if (dig.length) execute(w, team, { type: 'dig', units: dig, on: true });
}
