/** Gebäude: Bauplatz prüfen, Baufortschritt, Produktion, Reparatur, Türme. */
import { BUILDINGS, type BuildingType } from '../data/buildings';
import { RULES } from '../data/rules';
import { UNITS } from '../data/units';
import { GRID, ORE_AT, ROCK_CELLS } from '../map/terrain';
import { aimAt, findTarget, reload, shoot } from './combat';
import { orderMove } from './orders';
import { doorOf } from './pathing';
import type { Building, Team, World } from './types';
import { distanceTo, isSeen, lowPower, spawnUnit, updatePower } from './world';

export function canPlace(w: World, team: Team, type: BuildingType, cx: number, cz: number): boolean {
  const s = BUILDINGS[type].size;
  if (cx < 1 || cz < 1 || cx + s >= GRID || cz + s >= GRID) return false;
  const nearOwn = w.buildings.some(
    (b) =>
      b.team === team &&
      !b.dead &&
      Math.max(
        Math.abs(b.cellX + b.def.size / 2 - cx - s / 2),
        Math.abs(b.cellZ + b.def.size / 2 - cz - s / 2),
      ) < b.def.size / 2 + s / 2 + RULES.buildRadius,
  );
  if (!nearOwn) return false;
  // Ein Rand von einer Zelle bleibt frei von Gebäuden, die Reihe vor dem Tor auch von Fels.
  for (let z = -1; z <= s; z++) {
    for (let x = -1; x <= s; x++) {
      const c = (cz + z) * GRID + cx + x;
      const inner = x >= 0 && z >= 0 && x < s && z < s;
      if (w.occupied[c]) return false;
      if (ROCK_CELLS[c] && (inner || z === s)) return false;
      if (inner && ORE_AT[c]! >= 0 && w.ore[ORE_AT[c]!]!.amount > 0) return false;
      if (inner && team === 0 && !w.vision[c]) return false;
    }
  }
  return true;
}

export function stepBuilding(w: World, b: Building, dt: number): void {
  b.cooldown -= dt;
  b.scanIn -= dt;
  if (!b.done) {
    construct(w, b, dt);
    return;
  }
  if (b.repairing) repair(w, b, dt);
  if (b.def.weapon && !lowPower(w, b.team)) defend(w, b, dt);
  if (b.queue.length) produce(w, b, dt);
}

function construct(w: World, b: Building, dt: number): void {
  const part = dt / b.def.buildTime;
  b.progress += part;
  b.hp = Math.min(b.maxHp, b.hp + b.maxHp * (1 - RULES.constructionStartHp) * part);
  if (b.progress < 1) return;
  b.done = true;
  b.progress = 1;
  updatePower(w);
  // Jede Raffinerie bringt einen Sammler mit.
  if (b.type === 'raffinerie') {
    const [x, z] = doorOf(b);
    spawnUnit(w, 'sammler', b.team, x, z + 1);
  }
  w.emit({ type: 'built', building: b });
}

function repair(w: World, b: Building, dt: number): void {
  const cost = Math.min(w.money[b.team], RULES.repairCostPerSecond * dt);
  w.money[b.team] -= cost;
  b.hp = Math.min(b.maxHp, b.hp + cost * RULES.repairHpPerMoney);
  if (b.hp >= b.maxHp || cost <= 0) b.repairing = false;
}

function defend(w: World, b: Building, dt: number): void {
  const weapon = b.def.weapon!;
  if (b.target && (b.target.dead || distanceTo(b, b.target) > weapon.range || (b.team === 0 && !isSeen(w, b.target)))) {
    b.target = null;
  }
  if (!b.target && b.scanIn <= 0) {
    b.scanIn = 0.25;
    b.target = findTarget(w, b, weapon, weapon.range);
  }
  if (b.target && aimAt(b, b.target, dt, RULES.towerTurnRate) && b.cooldown <= 0) {
    reload(b, weapon.cooldown, dt);
    shoot(w, b, b.target, weapon);
  }
}

function produce(w: World, b: Building, dt: number): void {
  const type = b.queue[0]!;
  b.queueProgress += (dt / UNITS[type].buildTime) * (lowPower(w, b.team) ? RULES.lowPowerFactor : 1);
  if (b.queueProgress < 1) return;
  b.queueProgress = 0;
  b.queue.shift();
  const [x, z] = doorOf(b);
  const unit = spawnUnit(w, type, b.team, x, z - 1.6, { heading: 0 });
  if (type !== 'sammler') {
    const [gx, gz] = b.rally ?? [x + w.rng.centered() * 7, z + 3 + w.rng.next() * 4];
    orderMove(w, [unit], 'attackMove', gx, gz);
  }
  w.emit({ type: 'trained', unit });
}
