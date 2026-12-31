/** Städte erobern: Wer die Mitte einer Stadt mit Bodentruppen hält, bekommt regelmäßig ein Fahrzeug geschenkt und dazu etwas Nachschub. */
import { TOWN_HOLD } from '../data/city';
import { CELL, cellAt, cellX, cellZ, STREETS } from '../map/terrain';
import { freeSpot } from './collision';
import { freeCellNear } from './pathing';
import type { Team, TownHold, World } from './types';
import { allied, spawnUnit } from './world';
import { earn } from './income';

export function foundTowns(w: World): void {
  w.towns = STREETS.towns.map((t, i): TownHold => {
    const cell = freeCellNear(w, cellAt(t.x * CELL, t.z * CELL));
    return { x: cellX(cell), z: cellZ(cell), name: TOWN_HOLD.names[i % TOWN_HOLD.names.length]!, team: null, claim: null, progress: 0, next: 0, sent: 0 };
  });
}

/** Einmal je Sekunde. */
export function stepTowns(w: World): void {
  if (w.result) return;
  for (const town of w.towns) {
    const count = new Map<Team, number>();
    for (const u of w.units) {
      if (u.dead || !u.def.weapon || u.def.armor === 'air' || u.def.armor === 'ship' || u.fall > 0 || Math.hypot(u.x - town.x, u.z - town.z) > TOWN_HOLD.radius) continue;
      count.set(u.team, (count.get(u.team) ?? 0) + 1);
    }
    const teams = [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)! || a - b);
    const contested = teams.some((t) => !allied(w, t, teams[0]!));
    const first = teams[0];
    if (first === undefined || contested || (town.team !== null && allied(w, first, town.team))) {
      if (!contested) town.progress = Math.max(0, town.progress - 1);
    } else if (town.claim === null || !allied(w, town.claim, first)) [town.claim, town.progress] = [first, 1];
    else if (++town.progress >= TOWN_HOLD.seconds) {
      [town.team, town.claim, town.progress, town.next] = [first, null, 0, w.time + TOWN_HOLD.first];
      w.emit({ type: 'townTaken', team: first, name: town.name, x: town.x, z: town.z });
    }
    if (town.progress === 0) town.claim = null;
    if (town.team !== null && w.time >= town.next) supply(w, town, town.team);
  }
}

function supply(w: World, town: TownHold, team: Team): void {
  town.next = w.time + TOWN_HOLD.every;
  earn(w, team, TOWN_HOLD.money);
  // Genug Geschenktes auf dem Feld: Dann gibt es nur den Nachschub, damit die Karte nicht vollläuft
  const type = w.units.filter((u) => u.team === team && !u.dead && u.gift).length < TOWN_HOLD.most ? TOWN_HOLD.gifts[town.sent++ % TOWN_HOLD.gifts.length]! : null;
  if (type) {
    const unit = spawnUnit(w, type, team, ...freeSpot(w, type, town.x, town.z), { gift: true });
    [unit.homeX, unit.homeZ] = [unit.x, unit.z];
  }
  w.emit({ type: 'townGift', team, unit: type, money: TOWN_HOLD.money, name: town.name, x: town.x, z: town.z });
}
