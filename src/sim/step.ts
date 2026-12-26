import { think } from '../ai/ai';
import { AIRDROP, POWER_TYPES } from '../data/powers';
import { RULES, WRECKS } from '../data/rules';
import { stepBuilding } from './buildings';
import { countFire, stepProjectiles } from './combat';
import { stepPowers } from './powers';
import { buildNeighbourhood } from './steering';
import { stepHouses } from './houses';
import { stepMarches } from './march';
import { stepSuperweapons } from './superweapons';
import { TEAMS, type World } from './types';
import { resolveCollisions } from './collision';
import { incomeFactor, stepUnit, updateHeight } from './units';
import { hasBuilding, TICK, updateVision } from './world';

const VISION_INTERVAL = 0.2;
const AI_INTERVAL = 1;

/** Rechnet die Welt um einen festen Zeitschritt weiter. */
export function step(w: World): void {
  const dt = TICK;
  w.time += dt;
  for (const u of w.units) {
    u.prevX = u.x;
    u.prevZ = u.z;
    u.prevHeading = u.heading;
    u.prevTurret = u.turret;
  }
  for (const b of w.buildings) b.prevTurret = b.turret;

  for (const team of TEAMS) {
    if (hasBuilding(w, team, 'hq')) w.money[team] += RULES.hqIncome * dt * incomeFactor(w, team);
    for (const p of POWER_TYPES) w.cooldowns[team][p] = Math.max(0, w.cooldowns[team][p] - dt);
  }

  buildNeighbourhood(w);
  stepMarches(w, dt);
  countFire(w);
  // In diesem Schritt neu entstandene Einheiten sind erst beim nächsten Mal an der Reihe.
  const unitCount = w.units.length;
  for (let i = 0; i < unitCount; i++) {
    const u = w.units[i]!;
    if (u.dead) continue;
    if (u.fall > 0) u.fall -= dt * AIRDROP.fallSpeed;
    else stepUnit(w, u, dt);
  }
  for (const b of w.buildings) if (!b.dead) stepBuilding(w, b, dt);
  stepHouses(w, dt);
  for (const r of w.wrecks) r.age += dt;
  resolveCollisions(w);
  for (const u of w.units) updateHeight(u);
  stepProjectiles(w, dt);
  stepSuperweapons(w, dt);
  stepPowers(w, dt);

  if (w.units.some((u) => u.dead)) w.units = w.units.filter((u) => !u.dead);
  if (w.wrecks.some((r) => r.age > WRECKS.life)) w.wrecks = w.wrecks.filter((r) => r.age <= WRECKS.life);
  if (w.houses.some((h) => h.dead)) w.houses = w.houses.filter((h) => !h.dead);
  if (w.buildings.some((b) => b.dead)) w.buildings = w.buildings.filter((b) => !b.dead);

  w.visionIn -= dt;
  if (w.visionIn <= 0) {
    w.visionIn = VISION_INTERVAL;
    updateVision(w);
  }
  w.aiIn -= dt;
  if (w.aiIn <= 0) {
    w.aiIn = AI_INTERVAL;
    think(w, 1);
    think(w, 0);
  }
  if (!w.result && !w.sandbox) {
    const human = w.buildings.some((b) => b.team === 0);
    const computer = w.buildings.some((b) => b.team === 1);
    if (!human || !computer) w.result = computer ? -1 : 1;
  }
}
