/** Superwaffen: Aufladen in der Waffenzentrale, Auslösen und Einschläge. */
import { SORTIE_RULES, SORTIES } from '../data/sorties';
import { carpet, bomberSeconds, launchSortie } from './sorties';
import { TAU } from '../core/math';
import { superweaponFor } from '../data/generals';
import { ATOM_PRICE, beamOffset, BY_BOMBER, FALL_SECONDS, SUPERWEAPON_CHARGE, type SuperweaponType, SUPERWEAPONS } from '../data/superweapons';
import { WORLD } from '../map/terrain';
import { isMissile } from '../data/missiles';
import { flightSeconds, launchMissile, launchSite } from './missiles';
import type { Bomb, Building, SuperStrike, Team, World } from './types';
import { allied, atPeace, lowPower, watchStrike } from './world';

export function superweaponOf(w: World, team: Team): SuperweaponType | null {
  const general = w.generals[team];
  return general && superweaponFor(general, w.countries[team]);
}

/** Was die Waffenzentrale starten kann: die eigene Superwaffe oder statt ihr die Atombombe. */
export function choicesOf(w: World, team: Team): SuperweaponType[] {
  const own = superweaponOf(w, team);
  return !own ? [] : own === 'atom' ? [own] : [own, 'atom'];
}

/** Die eigene Superwaffe kostet nichts, die Atombombe statt ihr schon. */
export const superPrice = (w: World, team: Team, kind: SuperweaponType): number => (kind === superweaponOf(w, team) ? 0 : ATOM_PRICE);

export const weaponCentre = (w: World, team: Team): Building | undefined => w.buildings.find((b) => b.team === team && b.type === 'waffe' && b.done && !b.dead);

/** Lädt nur mit genug Energie. */
export function chargeSuperweapon(w: World, b: Building, dt: number): void {
  if (atPeace(w) || !superweaponOf(w, b.team) || b.charge >= SUPERWEAPON_CHARGE || lowPower(w, b.team)) return;
  b.charge = Math.min(SUPERWEAPON_CHARGE, b.charge + dt);
  if (b.charge >= SUPERWEAPON_CHARGE) w.emit({ type: 'superReady', team: b.team });
}

export function launchSuperweapon(w: World, team: Team, x: number, z: number, wanted = superweaponOf(w, team)): string {
  const kind = choicesOf(w, team).find((k) => k === wanted);
  const centre = weaponCentre(w, team);
  if (!kind || !centre) return 'Dafür brauchst du eine Waffenzentrale';
  if (centre.stun > 0) return 'Die Waffenzentrale ist lahmgelegt';
  if (centre.charge < SUPERWEAPON_CHARGE) return `${SUPERWEAPONS[kind].name} ist noch nicht bereit`;
  const price = superPrice(w, team, kind);
  if (w.money[team] < price) return 'Nicht genug Vorräte';
  w.money[team] -= price;
  centre.charge = 0;
  const { warning } = SUPERWEAPONS[kind];
  const wait = BY_BOMBER.has(kind) ? Math.max(warning, bomberSeconds(w, team, x, z)) : warning;
  w.superStrikes.push({ team, kind, x, z, t: -wait, fired: 0 });
  watchStrike(w, team, x, z, SUPERWEAPONS[kind].radius, wait, SUPERWEAPONS[kind].duration);
  w.emit({ type: 'superLaunch', team, kind, x, z });
  return '';
}

/** Zeitpunkt des Einschlags Nummer `i`, gerechnet ab dem ersten. */
const hitTime = (kind: SuperweaponType, i: number): number => (SUPERWEAPONS[kind].duration * i) / Math.max(1, SUPERWEAPONS[kind].shots - 1);

export function stepSuperweapons(w: World, dt: number): void {
  for (const s of w.superStrikes) {
    s.t += dt;
    const { shots, shot } = SUPERWEAPONS[s.kind];
    if (BY_BOMBER.has(s.kind)) {
      // Die Bomber starten so, dass sie zum Ende des Countdowns über dem Ziel sind
      if (!s.fired) sendBombers(w, s, dt - s.t);
      continue;
    }
    // Raketen starten so früh, wie ihr Weg lang ist, alles andere fällt einfach vom Himmel
    const site = launchSite(w, s.team);
    const lead = isMissile(shot) ? flightSeconds(shot, Math.hypot(s.x - site.x, s.z - site.z)) + 0.4 : FALL_SECONDS[shot];
    while (s.fired < shots && s.t >= hitTime(s.kind, s.fired) - lead) release(w, s);
  }
  w.superStrikes = w.superStrikes.filter((s) => s.t < SUPERWEAPONS[s.kind].duration + 4);
}

function sendBombers(w: World, s: SuperStrike, warning: number): void {
  const def = SUPERWEAPONS[s.kind];
  const each = Math.ceil(def.shots / SORTIE_RULES.bombers);
  const { hazard } = def;
  const loads = Array.from({ length: SORTIE_RULES.bombers }, (_, p) => carpet(w, each, def.radius * 2, SORTIES.bomber.spacing * 0.9, (i) => ({
    kind: def.shot, damage: def.damage, radius: def.splash,
    ...(hazard && (i * SORTIE_RULES.bombers + p) % hazard.every === 0 && { hazard: { kind: hazard.kind, radius: hazard.radius, seconds: hazard.seconds } }),
  })));
  launchSortie(w, s.team, 'bomber', s.x, s.z, loads, warning);
  s.fired = def.shots;
}

function release(w: World, s: SuperStrike): void {
  const def = SUPERWEAPONS[s.kind];
  let [x, z] = [s.x, s.z];
  if (s.kind === 'partikel') {
    const [dx, dz] = beamOffset(s.fired / (def.shots - 1));
    x += dx;
    z += dz;
  } else if (def.shots > 1) {
    const prey = s.kind === 'drohnenschwarm' ? pickPrey(w, s, def.radius) : s.kind === 'hyperschall' ? strongest(w, s, def.radius) : null;
    if (prey) [x, z] = [prey.x + w.rng.centered() * 2, prey.z + w.rng.centered() * 2];
    else {
      // Wenige schwere Raketen decken das Gebiet gleichmäßig ab, die erste trifft die Mitte.
      const few = def.shots < 20;
      const a = few ? s.fired * 2.4 : w.rng.next() * TAU;
      const r = Math.sqrt(few ? s.fired / def.shots : w.rng.next()) * def.radius;
      x += Math.cos(a) * r;
      z += Math.sin(a) * r;
    }
  }
  const { hazard } = def;
  const bomb: Bomb = {
    team: s.team, kind: def.shot, x: Math.min(WORLD, Math.max(0, x)), z: Math.min(WORLD, Math.max(0, z)),
    t: isMissile(def.shot) ? Math.max(0, hitTime(s.kind, s.fired) - s.t) : FALL_SECONDS[def.shot], damage: def.damage, radius: def.splash,
    ...(hazard && s.fired % hazard.every === 0 && { hazard: { kind: hazard.kind, radius: hazard.radius, seconds: hazard.seconds } }),
  };
  if (isMissile(def.shot)) launchMissile(w, { ...bomb, kind: def.shot });
  else w.bombs.push(bomb);
  s.fired++;
}

/** Reihum die zähesten Gebäude, danach Truppen. */
function strongest(w: World, s: SuperStrike, radius: number): { x: number; z: number } | null {
  const list = [...w.buildings, ...w.units.filter((u) => u.y < 3)].filter((e) => !e.dead && !allied(w, e.team, s.team) && Math.hypot(e.x - s.x, e.z - s.z) < radius).sort((a, b) => b.hp - a.hp);
  return list[Math.min(list.length - 1, s.fired % 4)] ?? null;
}

/** Drohnen verteilen sich auf alles Feindliche im Gebiet. */
function pickPrey(w: World, s: SuperStrike, radius: number): { x: number; z: number } | null {
  const near = [...w.units, ...w.buildings].filter((e) => !allied(w, e.team, s.team) && !e.dead && !(e.kind === 'unit' && e.y > 3) && Math.hypot(e.x - s.x, e.z - s.z) < radius);
  return near[Math.floor(w.rng.next() * near.length)] ?? null;
}
