/** Fähigkeiten des Generals: Luftschlag, Luftlandung, Feldreparatur. */
import { TAU } from '../core/math';
import { AIRDROP, AIRSTRIKE, FIELD_REPAIR, POWERS, type PowerType } from '../data/powers';
import { cellAt, cellX, cellZ } from '../map/terrain';
import { freeSpot } from './collision';
import { powerSource, splash } from './combat';
import { freeCellNear } from './pathing';
import type { Entity, Team, World } from './types';
import { spawnUnit } from './world';

export function usePower(w: World, team: Team, power: PowerType, x: number, z: number): void {
  w.cooldowns[team][power] = POWERS[power].cooldown;
  if (power === 'luft') {
    w.strikes.push({ team, x, z, t: -AIRSTRIKE.approach, dropped: 0 });
    w.emit({ type: 'airstrike', team, x, z });
  } else if (power === 'rep') {
    w.repairFields.push({ team, x, z, t: FIELD_REPAIR.duration });
  } else {
    AIRDROP.units.forEach((type, i) => {
      const a = (i / AIRDROP.units.length) * TAU;
      const cell = freeCellNear(w, cellAt(x + Math.cos(a) * AIRDROP.spread, z + Math.sin(a) * AIRDROP.spread));
      const [px, pz] = freeSpot(w, type, cellX(cell), cellZ(cell));
      spawnUnit(w, type, team, px, pz, { fall: AIRDROP.height + i * AIRDROP.heightStep });
    });
    w.emit({ type: 'airdrop', team, x, z });
  }
}

/** Flugrichtung der Jets: Der Mensch greift nach Norden an, der Computer nach Süden. */
export const strikeDirection = (team: Team): 1 | -1 => (team ? 1 : -1);

export function stepPowers(w: World, dt: number): void {
  stepStrikes(w, dt);
  stepBombs(w, dt);
  stepRepairFields(w, dt);
}

function stepStrikes(w: World, dt: number): void {
  for (const s of w.strikes) {
    s.t += dt;
    const dir = strikeDirection(s.team);
    while (s.dropped < AIRSTRIKE.bombs && s.t > AIRSTRIKE.releaseTime + s.dropped * AIRSTRIKE.bombInterval) {
      const column = (s.dropped % AIRSTRIKE.jets) - 1;
      const row = Math.floor(s.dropped / AIRSTRIKE.jets) - 2;
      w.bombs.push({
        team: s.team,
        x: s.x + column * AIRSTRIKE.spacingAcross + w.rng.next() * AIRSTRIKE.scatter,
        z: s.z + dir * row * AIRSTRIKE.spacingAlong + w.rng.next() * AIRSTRIKE.scatter,
        t: AIRSTRIKE.fallTime + s.dropped * AIRSTRIKE.fallStagger,
      });
      s.dropped++;
    }
  }
  w.strikes = w.strikes.filter((s) => s.t <= AIRSTRIKE.departure);
}

function stepBombs(w: World, dt: number): void {
  for (const b of w.bombs) {
    b.t -= dt;
    if (b.t > 0) continue;
    w.emit({ type: 'bombHit', x: b.x, z: b.z });
    splash(w, b.x, b.z, AIRSTRIKE.radius, AIRSTRIKE.damage, 'bomb', powerSource(b.team));
  }
  w.bombs = w.bombs.filter((b) => b.t > 0);
}

function stepRepairFields(w: World, dt: number): void {
  for (const f of w.repairFields) {
    f.t -= dt;
    const heal = (e: Entity, rate: number): void => {
      if (e.team === f.team && !e.dead && Math.hypot(e.x - f.x, e.z - f.z) < FIELD_REPAIR.radius) {
        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * rate * dt);
      }
    };
    for (const u of w.units) heal(u, FIELD_REPAIR.unitRate);
    for (const b of w.buildings) if (b.done) heal(b, FIELD_REPAIR.buildingRate);
  }
  w.repairFields = w.repairFields.filter((f) => f.t > 0);
}
