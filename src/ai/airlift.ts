/** Der Computer füllt seine Transportflugzeuge mit wartenden Truppen und setzt sie dort ab, wo der Gegner schwach verteidigt ist. */
import { AI } from '../data/ai';
import { landConnected } from '../map/terrain';
import { HUB_SEATS, hubLoad, hubOf, idleNear, planesOf } from '../sim/airlift';
import { execute } from '../sim/commands';
import { isInfantry, loadOf } from '../sim/houses';
import { landingCraft } from './landing';
import { attacks, mayAttack } from './turns';
import type { AiState, Building, Team, Unit, World } from '../sim/types';
import { allied } from '../sim/world';

const L = AI.airlift;

export function flyTroops(w: World, team: Team, ai: AiState, enemy: Building[]): void {
  const hub = hubOf(w, team);
  if (!hub || !enemy.length) return;
  const planes = planesOf(w, hub);
  const ready = planes.filter((p) => p.flight!.phase === 'parked' && !p.flight!.lift);
  // Macht sich schon ein Flug startklar, würde ein neuer Befehl ihn nur wieder von vorn anfangen lassen
  if (!ready.length || planes.some((p) => p.flight!.phase === 'parked' && p.flight!.lift)) return;
  const { coming } = hubLoad(w, hub);
  // Nur wer noch am Boden sitzt: Was schon fliegt, bekommt keinen zweiten Befehl
  const load = ready.reduce((n, p) => n + loadOf(p), 0);
  if (landConnected && !load && w.time < (ai.nextFlight ?? 0)) return;
  const full = landConnected ? L.landMost : HUB_SEATS * L.full;
  if (w.time > (ai.nextBoard ?? 0) && load < full) {
    ai.nextBoard = w.time + L.boardEvery;
    // Eine Reserve bleibt zu Hause, auf Inseln darf fast jeder mit
    const home = idleNear(w, hub).filter((u) => u.def.weapon && !u.inWave && !u.target && !u.def.weapon.minRange);
    const spare = home.length - (landConnected ? Math.max(L.stayHome, Math.ceil(ai.waveSize)) : 2);
    const pick = [...home.filter(isInfantry), ...(landConnected || landingCraft(w, team).length ? [] : home.filter((u) => !isInfantry(u)))].slice(0, Math.max(0, Math.min(spare, landConnected ? L.landMost - load - coming : L.atOnce)));
    if (pick.length) {
      execute(w, team, { type: 'garrison', units: pick.map((u) => u.id), house: hub.id });
      return;
    }
  }
  if (!load) ai.loadedAt = undefined;
  if (!load || coming > 0) return;
  // Voll genug: noch kurz auf Nachzügler warten, dann los
  ai.loadedAt ??= w.time;
  const waited = w.time - ai.loadedAt;
  if (load < full && !(load >= (landConnected ? L.few : L.least) && waited > L.patience) && !(load >= L.few && waited > L.longest)) return;
  const target = mayAttack(w, team) ? weakSpot(w, team, enemy) : null;
  if (target && execute(w, team, { type: 'airborne', ...target }) === '') {
    [ai.loadedAt, ai.nextFlight] = [undefined, w.time + L.landGap];
    attacks(w, team);
  }
}

/** Lohnendes Gebäude mit wenig Abwehr ringsum, der Absprung liegt auf der abgewandten Seite. */
function weakSpot(w: World, team: Team, enemy: Building[]): { x: number; z: number } | null {
  const guards: (Building | Unit)[] = [...w.buildings.filter((b) => b.def.weapon && b.done), ...w.units.filter((u) => u.def.weapon)].filter((e) => !e.dead && !allied(w, e.team, team));
  const score = (b: Building): number => AI.targetValue[b.type] * 1.4 - guards.reduce((n, g) => n + (Math.hypot(g.x - b.x, g.z - b.z) < L.danger ? (g.kind === 'building' ? 7 : 2) : 0), 0) + w.rng.next() * 12;
  const best = enemy.filter((b) => b.done).map((b) => ({ b, s: score(b) })).sort((p, q) => q.s - p.s)[0]?.b;
  if (!best) return null;
  const mid = { x: enemy.reduce((n, b) => n + b.x, 0) / enemy.length, z: enemy.reduce((n, b) => n + b.z, 0) / enemy.length };
  const away = Math.atan2(best.x - mid.x, best.z - mid.z);
  return { x: best.x + Math.sin(away) * L.beside, z: best.z + Math.cos(away) * L.beside };
}

