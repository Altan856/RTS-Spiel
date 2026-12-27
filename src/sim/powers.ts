/** Fähigkeiten des Generals: Luftschlag, Luftlandung, Feldreparatur, Aufklärung, Störimpuls. */
import { AIRBORNE, SORTIE_RULES } from '../data/sorties';
import { arrivalOf, carpet, launchSortie } from './sorties';
import { formMarch } from './march';
import { orderMove } from './orders';
import { clamp, TAU } from '../core/math';
import { AIRDROP, AIRSTRIKE, AURAS, BARRAGES, EMP, FIELD_REPAIR, NAPALM, POWERS, type PowerType, RESERVE, SCAN, SUPPLIES, WARHEAD } from '../data/powers';
import { CELL, cellAt, cellX, cellZ, WORLD } from '../map/terrain';
import { freeSpot } from './collision';
import { powerSource, splash } from './combat';
import { freeCellNear } from './pathing';
import type { Entity, Team, World } from './types';
import { allied, buildingDefOf, hasBuilding, homeSide, spawnUnit, updateVision } from './world';

export function usePower(w: World, team: Team, power: PowerType, x: number, z: number): void {
  w.cooldowns[team][power] = POWERS[power].cooldown;
  const level = Math.max(0, w.careers[team].levels[power] - 1);
  if (power === 'luft' || power === 'napalm') {
    // Bomben gleichmäßig auf die Jets verteilt: Wer abgeschossen wird, wirft nichts
    const { bombs, damage } = power === 'luft' ? AIRSTRIKE.levels[level]! : { bombs: NAPALM.levels[level]!.bombs, damage: NAPALM.damage };
    const each = Math.ceil(bombs / SORTIE_RULES.jets);
    const bomb = power === 'luft' ? { kind: 'jet' as const, damage, radius: AIRSTRIKE.radius }
      : { kind: 'napalm' as const, damage, radius: NAPALM.radius, hazard: { kind: 'feuer' as const, radius: NAPALM.fire, seconds: NAPALM.levels[level]!.burn } };
    launchSortie(w, team, 'jet', x, z, Array.from({ length: SORTIE_RULES.jets }, () => carpet(w, each, each * AIRSTRIKE.spacingAlong, AIRSTRIKE.scatter * 2, () => bomb)), SORTIE_RULES.arrival.jet);
    w.emit({ type: 'airstrike', team, x, z, power, seconds: arrivalOf(w, team, 'jet', x, z, SORTIE_RULES.arrival.jet) });
  } else if (power === 'rep') {
    w.repairFields.push({ team, x, z, t: FIELD_REPAIR.duration, level });
  } else if (power === 'schild' || power === 'sturm') {
    const { armour, haste, levels } = AURAS[power];
    const { radius, seconds } = levels[level]!;
    const boost = { armour, haste };
    for (const u of w.units) {
      if (u.dead || !allied(w, u.team, team) || Math.hypot(u.x - x, u.z - z) > radius) continue;
      [u.led, u.ledUntil, u.boost] = [boost, w.time + seconds, power];
    }
    w.emit({ type: 'boost', team, x, z, radius, power });
  } else if (power === 'nachschub') {
    w.money[team] += SUPPLIES[level]!;
    w.emit({ type: 'supplies', team, amount: SUPPLIES[level]! });
  } else if (power === 'reserve') {
    // Rollen vom Kartenrand hinter der eigenen Basis an
    const [hx, hz] = [w.homes[team][0] * CELL, w.homes[team][1] * CELL];
    const units = RESERVE[level]!.map((type, i) => {
      const cell = freeCellNear(w, cellAt(clamp(hx + (i - 2) * 5, 4, WORLD - 4), clamp(hz + homeSide(w, team) * 12, 4, WORLD - 4)));
      const [px, pz] = freeSpot(w, type, cellX(cell), cellZ(cell));
      return spawnUnit(w, type, team, px, pz, { heading: Math.atan2(x - px, z - pz), formation: 'linie' });
    });
    orderMove(w, units, 'attackMove', x, z);
    formMarch(w, units, 'attackMove', x, z);
    w.emit({ type: 'airdrop', team, x: units[0]!.x, z: units[0]!.z });
  } else if (BARRAGES[power]) barrage(w, team, power, level, x, z);
  else if (power === 'spaeh') {
    const { radius, duration } = SCAN.levels[level]!;
    w.scans.push({ team, x, z, t: duration, radius });
    updateVision(w);
  } else if (power === 'emp') {
    const { radius, duration } = EMP.levels[level]!;
    stun(w, team, x, z, radius, duration);
    w.emit({ type: 'emp', team, x, z, radius });
  } else {
    const squad = AIRDROP.levels[level]!;
    const planes = Math.ceil(squad.length / SORTIE_RULES.seats);
    const loads = Array.from({ length: planes }, (_, p) => {
      const inside = squad.filter((_type, i) => i % planes === p);
      return inside.map((soldier, i) => ({ along: (i - (inside.length - 1) / 2) * SORTIE_RULES.jumpEvery, side: ((i % 2) - 0.5) * 2, soldier }));
    });
    launchSortie(w, team, 'transport', x, z, loads, SORTIE_RULES.arrival.transport);
    w.emit({ type: 'airstrike', team, x, z, power, seconds: arrivalOf(w, team, 'transport', x, z, SORTIE_RULES.arrival.transport) });
    w.emit({ type: 'airdrop', team, x, z });
  }
}

/** Was der Luftlandestaffel noch fehlt, sonst leer. */
export function missingForAirborne(w: World, team: Team): string {
  const need = AIRBORNE.requires.find((b) => !hasBuilding(w, team, b));
  if (need) return `Dafür brauchst du: ${buildingDefOf(w, team, need).name}`;
  if (w.airborneIn[team] > 0) return `Die Staffel ist noch nicht zurück, bereit in ${Math.ceil(w.airborneIn[team])} s`;
  return w.money[team] < AIRBORNE.cost ? 'Nicht genug Vorräte' : '';
}

/** Vier Flugzeuge in Formation, aus jedem springt ein Trupp mit Fallschirmen. */
export function sendAirborne(w: World, team: Team, x: number, z: number): string {
  const missing = missingForAirborne(w, team);
  if (missing) return missing;
  w.money[team] -= AIRBORNE.cost;
  w.airborneIn[team] = AIRBORNE.cooldown;
  const { stick, jumpEvery, aside, planes, vehicles, vehicleAfter } = AIRBORNE;
  const load = stick.map((soldier, i) => ({ along: (i - (stick.length - 1) / 2) * jumpEvery, side: (i % 2 ? 1 : -1) * aside, soldier }));
  launchSortie(w, team, 'staffel', x, z, Array.from({ length: planes }, (_, i) => [...load, { along: ((stick.length - 1) / 2) * jumpEvery + vehicleAfter, side: 0, soldier: vehicles[i % vehicles.length]! }]));
  w.emit({ type: 'airstrike', team, x, z, power: 'drop', seconds: arrivalOf(w, team, 'staffel', x, z) });
  w.emit({ type: 'airdrop', team, x, z });
  return '';
}

/** Reihe von Einschlägen, jeder mit eigener Zeit bis zum Treffer. Suchende Waffen verteilen sich auf die Gegner im Gebiet. */
function barrage(w: World, team: Team, power: PowerType, level: number, x: number, z: number): void {
  const b = BARRAGES[power]!;
  const count = b.shots[level]!;
  const radius = b.radius[level]!;
  const scale = power === 'atomrakete' ? WARHEAD[level]! : 1;
  const prey = b.prey
    ? [...w.units.filter((u) => u.def.armor !== 'air'), ...w.buildings].filter((e) => !e.dead && !allied(w, e.team, team) && Math.hypot(e.x - x, e.z - z) < radius).sort((p, q) => q.def.cost - p.def.cost)
    : [];
  for (let i = 0; i < count; i++) {
    const a = w.rng.next() * TAU;
    const r = i ? Math.sqrt(w.rng.next()) * radius : 0;
    const e = prey[i % Math.max(1, prey.length)];
    const [tx, tz] = e ? [e.x + w.rng.centered() * 1.6, e.z + w.rng.centered() * 1.6] : [x + Math.cos(a) * r, z + Math.sin(a) * r];
    w.bombs.push({
      team, kind: b.shot, x: clamp(tx, 1, WORLD - 1), z: clamp(tz, 1, WORLD - 1), t: b.delay + (count > 1 ? (i / (count - 1)) * b.seconds : 0),
      damage: b.damage * scale, radius: b.splash * scale, ...(b.hazard && { hazard: { ...b.hazard, radius: b.hazard.radius * scale } }),
    });
  }
  w.emit({ type: 'barrage', team, x, z, radius: power === 'atomrakete' ? b.splash * scale : radius, seconds: b.delay, power });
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
  stepBombs(w, dt);
  stepRepairFields(w, dt);
  for (const s of w.scans) s.t -= dt;
  if (w.scans.some((s) => s.t <= 0)) w.scans = w.scans.filter((s) => s.t > 0);
}

function stepBombs(w: World, dt: number): void {
  for (const b of w.bombs) {
    b.t -= dt;
    if (b.t > 0) continue;
    w.emit({ type: 'bombHit', kind: b.kind, x: b.x, z: b.z, radius: b.radius });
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
