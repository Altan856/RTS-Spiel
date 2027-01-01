/** Der Computer setzt Truppen mit Landungsbooten über: Boote am eigenen Strand füllen, gemeinsam auslaufen, beim Gegner anlanden, leer zurück. */
import { AI } from '../data/ai';
import { landConnected, WORLD } from '../map/terrain';
import { execute } from '../sim/commands';
import { capacityOf, freeRoom } from '../sim/houses';
import { isLandingCraft } from '../sim/landing';
import type { AiState, Building, Team, Unit, World } from '../sim/types';
import { flies, swims } from '../sim/units';
import { dangerAt } from './tactics';
import { attacks, mayAttack } from './turns';

const L = AI.landing;
const far = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Gelandete ohne Aufgabe rücken zum nächsten feindlichen Gebäude weiter. */
function pressOn(w: World, team: Team, base: Building, enemy: Building[]): void {
  const idle = w.units.filter((u) => u.team === team && !u.dead && u.def.weapon && !u.flight && !flies(u) && !swims(u) && u.order === 'idle' && !u.target && u.fall <= 0 && far(u, base) > WORLD * L.home * 1.3);
  for (const u of idle) {
    const next = enemy.reduce((a, b) => (far(b, u) < far(a, u) ? b : a));
    if (far(next, u) < WORLD * L.home * 1.3) execute(w, team, { type: 'attackMove', units: [u.id], x: next.x, z: next.z });
  }
}

export const landingCraft = (w: World, team: Team): Unit[] => w.units.filter((u) => u.team === team && !u.dead && isLandingCraft(u));

export function landTroops(w: World, team: Team, ai: AiState, base: Building, enemy: Building[]): void {
  if (landConnected || !enemy.length) return;
  pressOn(w, team, base, enemy);
  const boats = landingCraft(w, team);
  if (!boats.length) return;
  const coming = (b: Unit): number => w.units.filter((u) => u.team === team && !u.dead && u.order === 'enter' && u.houseId === b.id).length;
  const calm = boats.filter((b) => b.order === 'idle' && !b.dropping && !b.landAt);
  const home = calm.filter((b) => far(b, base) < WORLD * L.home);
  // Leere Boote kommen vom fremden Strand zurück
  const dock = w.buildings.find((b) => b.team === team && b.type === 'werft' && b.done) ?? base;
  const empty = calm.filter((b) => !home.includes(b) && !b.occupants.length);
  if (empty.length) execute(w, team, { type: 'move', units: empty.map((b) => b.id), x: dock.x, z: dock.z });

  const full = home.filter((b) => b.occupants.length && freeRoom(b) <= capacityOf(b) * L.spare && !coming(b));
  const some = home.filter((b) => b.occupants.length);
  if (some.length) ai.boatsSince ??= w.time;
  else ai.boatsSince = undefined;
  const waited = ai.boatsSince !== undefined ? w.time - ai.boatsSince : 0;
  if (w.time > (ai.nextLanding ?? 0) && mayAttack(w, team) && some.length && (full.length >= Math.min(L.together, boats.length) || waited > L.patience)) {
    // Alle auf einmal an denselben Strand, dort wo am wenigsten steht
    const goal = enemy.filter((b) => b.done).map((b) => ({ b, score: far(b, dock) * 0.4 - AI.targetValue[b.type] + dangerAt(w, team, b) * AI.tactics.fear + w.rng.next() * 15 })).sort((p, q) => p.score - q.score)[0]?.b;
    if (goal && execute(w, team, { type: 'attackMove', units: some.map((b) => b.id), x: goal.x, z: goal.z }) === '') {
      attacks(w, team);
      ai.nextLanding = w.time + L.every;
      ai.boatsSince = undefined;
      return;
    }
  }
  // Einsteigen: je Boot entweder zwei Fahrzeuge oder ein Trupp Soldaten
  if (w.time < (ai.nextEmbark ?? 0)) return;
  const free = w.units.filter((u) => u.team === team && !u.dead && u.def.weapon && !flies(u) && !swims(u) && !u.flight && !u.inWave && !u.target && u.order === 'idle' && !u.def.weapon.minRange && far(u, base) < WORLD * L.home);
  for (const boat of home) {
    if (freeRoom(boat) < capacityOf(boat) * 0.5 || coming(boat)) continue;
    const tanks = free.filter((u) => u.def.armor === 'vehicle');
    const men = free.filter((u) => u.def.armor === 'infantry');
    const squad = tanks.length >= 2 + L.stay ? tanks.slice(0, 2) : men.length >= L.squad ? men.slice(0, capacityOf(boat)) : [];
    if (!squad.length) continue;
    ai.nextEmbark = w.time + L.boardEvery;
    if (execute(w, team, { type: 'garrison', units: squad.map((u) => u.id), house: boat.id }) === '') return;
  }
}
