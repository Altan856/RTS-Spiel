/** Gebäude: Baufortschritt, Produktion, Reparatur, Türme. */
import { RULES } from '../data/rules';
import { aimAt, findTarget, reload, shoot } from './combat';
import { unitFor } from '../data/generals';
import { orderMove } from './orders';
import { doorOf, frontOf } from './pathing';
import { chargeSuperweapon } from './superweapons';
import type { Building, World } from './types';
import { distanceTo, isSeen, lowPower, spawnUnit, updatePower } from './world';

export function stepBuilding(w: World, b: Building, dt: number): void {
  b.cooldown -= dt;
  b.scanIn -= dt;
  if (!b.done) return;
  if (b.stun > 0) {
    b.stun -= dt;
    return;
  }
  if (b.repairing) repair(w, b, dt);
  if (b.def.weapon && !lowPower(w, b.team)) defend(w, b, dt);
  if (b.queue.length) produce(w, b, dt);
  if (b.type === 'waffe') chargeSuperweapon(w, b, dt);
}

/** Baut `dt` Sekunden lang weiter. Ruft ein Bulldozer auf, solange er vor Ort ist. */
export function construct(w: World, b: Building, dt: number): void {
  const part = dt / b.def.buildTime;
  b.progress += part;
  b.hp = Math.min(b.maxHp, b.hp + b.maxHp * (1 - RULES.constructionStartHp) * part);
  if (b.progress < 1) return;
  b.done = true;
  b.progress = 1;
  updatePower(w);
  // Eine Superwaffe bleibt keiner Seite verborgen.
  if (b.type === 'waffe') b.known = true;
  // Jede Raffinerie bringt einen Sammler mit.
  if (b.type === 'raffinerie') {
    const [x, z] = doorOf(b);
    spawnUnit(w, 'sammler', b.team, x, z, { heading: 0 });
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
  const { buildTime, body, armor } = unitFor(w.generals[b.team], type);
  b.queueProgress += (dt / buildTime) * (lowPower(w, b.team) ? RULES.lowPowerFactor : 1);
  if (b.queueProgress < 1) return;
  b.queueProgress = 0;
  b.queue.shift();
  // Bodeneinheiten entstehen im Gebäude und kommen durch das Tor heraus.
  const { length } = body;
  const air = armor === 'air';
  const front = frontOf(b);
  const exit = air ? null : { building: b.id, z: front + length / 2 + 0.4 };
  const unit = spawnUnit(w, type, b.team, b.x, b.z - (air ? 0 : 0.6), { heading: 0, exit });
  if (type !== 'sammler') {
    const [gx, gz] = b.rally ?? [b.x + w.rng.centered() * 12, front + 6 + w.rng.next() * 6];
    orderMove(w, [unit], unit.def.weapon ? 'attackMove' : 'move', gx, gz);
  }
  w.emit({ type: 'trained', unit });
}
