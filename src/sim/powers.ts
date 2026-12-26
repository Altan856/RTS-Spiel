/** Fähigkeiten des Generals: Luftschlag, Luftlandung, Feldreparatur, Aufklärung, Störimpuls. */
import { TAU } from '../core/math';
import { AIRDROP, AIRSTRIKE, EMP, FIELD_REPAIR, POWERS, type PowerType, SCAN } from '../data/powers';
import { cellAt, cellX, cellZ } from '../map/terrain';
import { freeSpot } from './collision';
import { powerSource, splash } from './combat';
import { freeCellNear } from './pathing';
import type { Entity, Team, World } from './types';
import { allied, homeSide, spawnUnit, updateVision } from './world';

export function usePower(w: World, team: Team, power: PowerType, x: number, z: number): void {
  w.cooldowns[team][power] = POWERS[power].cooldown;
  const level = Math.max(0, w.careers[team].levels[power] - 1);
  if (power === 'luft') {
    w.strikes.push({ team, x, z, t: -AIRSTRIKE.approach, dropped: 0, level });
    w.emit({ type: 'airstrike', team, x, z });
  } else if (power === 'rep') {
    w.repairFields.push({ team, x, z, t: FIELD_REPAIR.duration, level });
  } else if (power === 'spaeh') {
    const { radius, duration } = SCAN.levels[level]!;
    w.scans.push({ team, x, z, t: duration, radius });
    updateVision(w);
  } else if (power === 'emp') {
    const { radius, duration } = EMP.levels[level]!;
    stun(w, team, x, z, radius, duration);
    w.emit({ type: 'emp', team, x, z, radius });
  } else {
    const squad = AIRDROP.levels[level]!;
    squad.forEach((type, i) => {
      const a = (i / squad.length) * TAU;
      const cell = freeCellNear(w, cellAt(x + Math.cos(a) * AIRDROP.spread, z + Math.sin(a) * AIRDROP.spread));
      const [px, pz] = freeSpot(w, type, cellX(cell), cellZ(cell));
      spawnUnit(w, type, team, px, pz, { fall: AIRDROP.height + i * AIRDROP.heightStep });
    });
    w.emit({ type: 'airdrop', team, x, z });
  }
}

/** Legt gegnerische Fahrzeuge und Gebäude im Umkreis lahm. */
function stun(w: World, team: Team, x: number, z: number, radius: number, seconds: number): void {
  const hit = (e: Entity): void => {
    if (!allied(w, e.team, team) && Math.hypot(e.x - x, e.z - z) - e.radius * 0.6 < radius) e.stun = Math.max(e.stun, seconds);
  };
  for (const u of w.units) if (u.def.armor === 'vehicle') hit(u);
  for (const b of w.buildings) if (b.done) hit(b);
}

/** Flugrichtung der Jets: Der Mensch greift nach Norden an, der Computer nach Süden. */
export const strikeDirection = (w: World, team: Team): 1 | -1 => (homeSide(w, team) > 0 ? -1 : 1);

export function stepPowers(w: World, dt: number): void {
  stepStrikes(w, dt);
  stepBombs(w, dt);
  stepRepairFields(w, dt);
  for (const s of w.scans) s.t -= dt;
  if (w.scans.some((s) => s.t <= 0)) w.scans = w.scans.filter((s) => s.t > 0);
}

function stepStrikes(w: World, dt: number): void {
  for (const s of w.strikes) {
    s.t += dt;
    const dir = strikeDirection(w, s.team);
    const { bombs, damage } = AIRSTRIKE.levels[s.level]!;
    const middle = (bombs / AIRSTRIKE.jets - 1) / 2;
    while (s.dropped < bombs && s.t > AIRSTRIKE.releaseTime + s.dropped * AIRSTRIKE.bombInterval) {
      const column = (s.dropped % AIRSTRIKE.jets) - 1;
      const row = Math.floor(s.dropped / AIRSTRIKE.jets) - middle;
      w.bombs.push({
        team: s.team, kind: 'jet', damage, radius: AIRSTRIKE.radius,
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
    w.emit({ type: 'bombHit', kind: b.kind, x: b.x, z: b.z });
    splash(w, b.x, b.z, b.radius, b.damage, 'bomb', powerSource(b.team));
    if (b.hazard) w.hazards.push({ kind: b.hazard.kind, team: b.team, x: b.x, z: b.z, radius: b.hazard.radius, left: b.hazard.seconds });
  }
  w.bombs = w.bombs.filter((b) => b.t > 0);
}

function stepRepairFields(w: World, dt: number): void {
  for (const f of w.repairFields) {
    f.t -= dt;
    const { radius, unitRate, buildingRate } = FIELD_REPAIR.levels[f.level]!;
    const heal = (e: Entity, rate: number): void => {
      if (allied(w, e.team, f.team) && !e.dead && Math.hypot(e.x - f.x, e.z - f.z) < radius) {
        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * rate * dt);
      }
    };
    for (const u of w.units) heal(u, unitRate);
    for (const b of w.buildings) if (b.done) heal(b, buildingRate);
  }
  w.repairFields = w.repairFields.filter((f) => f.t > 0);
}
