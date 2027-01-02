import { stepMedics } from './medics';
import { stepPatrols } from './patrol';
import { holdTrenches, stepSmokes } from './fieldcraft';
import { stepRepeat } from './commands';
import { isWall, standing } from './walls';
import { beaten, stepBattle } from './battle';
import { stepVariety } from './variety';
import { stepTowns } from './towns';
import { stepEscorts } from './escort';
import { stepFleets } from './fleet';
import { stepWarnings } from './warning';
import { stepIntercept } from './jets';
import { stepRaids } from './raid';
import { think } from '../ai/ai';
import { TRUCE } from '../data/match';
import { POWER_TYPES } from '../data/powers';
import { REGROW, RULES, WRECKS } from '../data/rules';
import { stepBuilding } from './buildings';
import { countFire, stepProjectiles } from './combat';
import { clearShotDown, stepMissiles } from './missiles';
import { stepPowers } from './powers';
import { buildNeighbourhood } from './steering';
import { stepHouses } from './houses';
import { stepWorkshops } from './mend';
import { stepMission } from './mission';
import { stepMarches } from './march';
import { stepSuperweapons } from './superweapons';
import type { World } from './types';
import { resolveCollisions } from './collision';
import { incomeFactor, stepUnit, updateHeight } from './units';
import { stepHazards } from './hazards';
import { buildingsChanged, fallRate, hasBuilding, TICK, updateVision } from './world';
import { earn, stepTrade } from './income';
import { stepCaptives } from './captives';
import { stepCreative } from './creative';

const VISION_INTERVAL = 0.2;
/** Schritte zwischen zwei Gedanken eines Computers, also eine Sekunde. */
const AI_BEATS = 30;

/** Rechnet die Welt um einen festen Zeitschritt weiter. */
export function step(w: World): void {
  const dt = TICK;
  w.time += dt;
  if (w.truce) for (const left of [TRUCE.warnAt, 0]) if (w.time >= w.truce - left && w.time - dt < w.truce - left) w.emit({ type: 'truce', left });
  for (const u of w.units) {
    u.prevX = u.x;
    u.prevZ = u.z;
    u.prevHeading = u.heading;
    u.prevTurret = u.turret;
  }
  for (const b of w.buildings) b.prevTurret = b.turret;

  for (const team of w.teams) {
    if (hasBuilding(w, team, 'hq')) earn(w, team, RULES.hqIncome * dt * incomeFactor(w, team));
    for (const p of POWER_TYPES) w.cooldowns[team][p] = Math.max(0, w.cooldowns[team][p] - dt);
  }

  stepCreative(w);
  stepTrade(w, dt);
  stepRepeat(w);
  stepMedics(w, dt);
  stepCaptives(w, dt);

  stepEscorts(w, dt);
  buildNeighbourhood(w);
  stepMarches(w, dt);
  countFire(w);
  // In diesem Schritt neu entstandene Einheiten sind erst beim nächsten Mal an der Reihe.
  const unitCount = w.units.length;
  for (let i = 0; i < unitCount; i++) {
    const u = w.units[i]!;
    if (u.dead) continue;
    if (u.fall > 0) u.fall -= dt * fallRate(u);
    else stepUnit(w, u, dt);
  }
  for (const b of w.buildings) if (!b.dead) stepBuilding(w, b, dt);
  stepHouses(w, dt);
  stepWorkshops(w, dt);
  for (const r of w.wrecks) r.age += dt;
  resolveCollisions(w);
  holdTrenches(w);
  for (const u of w.units) updateHeight(w, u);
  stepMissiles(w, dt);
  clearShotDown(w);
  stepProjectiles(w, dt);
  stepSuperweapons(w, dt);
  stepHazards(w, dt);
  stepSmokes(w);
  regrow(w, dt);
  stepPowers(w, dt);

  if (w.units.some((u) => u.dead)) w.units = w.units.filter((u) => !u.dead);
  if (w.wrecks.some((r) => r.age > WRECKS.life)) w.wrecks = w.wrecks.filter((r) => r.age <= WRECKS.life);
  if (w.houses.some((h) => h.dead)) w.houses = w.houses.filter((h) => !h.dead);
  if (w.buildings.some((b) => b.dead)) {
    const breached = w.buildings.some((b) => b.dead && isWall(b));
    w.buildings = w.buildings.filter((b) => !b.dead);
    if (breached) buildingsChanged(w);
  }

  w.visionIn -= dt;
  if (w.visionIn <= 0) {
    w.visionIn = VISION_INTERVAL;
    updateVision(w);
  }
  // Jeder Computer denkt einmal je Sekunde, aber nicht alle im selben Schritt, sonst ruckelt es
  const beat = Math.round(w.time / dt) % AI_BEATS;
  for (const team of w.teams) if (beat === AI_BEATS - 1 - team * 4) think(w, team);
  if (beat === 0) stepMission(w);
  if (beat === 15) stepIntercept(w);
  if (beat === 22) stepRaids(w);
  if (beat === 8) stepWarnings(w);
  if (beat === 12) stepVariety(w);
  if (beat === 18) stepPatrols(w);
  if (beat === 13) stepTowns(w);
  if (beat === 4 || beat === 19) stepFleets(w);
  if (w.battle && !w.result) stepBattle(w);
  if (!w.result && !w.sandbox) {
    // Ein Bündnis steht, solange einer daraus noch ein Gebäude hat. In einer Mission entscheidet die Zielliste über den Sieg.
    const ours = standing(w, false) && !(w.battle && beaten(w, false));
    const theirs = standing(w, true) && !(w.battle && beaten(w, true));
    if (!ours) w.result = -1;
    else if (!theirs && !w.mission) w.result = 1;
  }
}

/** Kupfer wächst langsam nach. Ganz erschöpfte Vorkommen ruhen, bis sich das Sammeln wieder lohnt. */
function regrow(w: World, dt: number): void {
  for (const o of w.ore) {
    if (!o.max) continue;
    const more = o.max * REGROW.perSecond * dt;
    if (o.amount > 0) o.amount = Math.min(o.max, o.amount + more * 0.4);
    else {
      o.growing += more;
      if (o.growing < o.max * REGROW.from) continue;
      // Steht inzwischen ein Gebäude darauf, bleibt es dabei.
      if (w.occupied[o.cell]) continue;
      o.amount = o.growing;
      o.growing = 0;
      w.emit({ type: 'oreChanged' });
    }
  }
}
