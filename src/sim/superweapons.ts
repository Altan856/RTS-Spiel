/** Superwaffen: Countdown in der Waffenzentrale, Auslösen und Ablauf des Angriffs. */
import { TAU } from '../core/math';
import { GENERALS } from '../data/generals';
import { BOMBERS, FALL_SECONDS, SUPERWEAPON_CHARGE, type SuperweaponType, SUPERWEAPONS } from '../data/superweapons';
import { WORLD } from '../map/terrain';
import { strikeDirection } from './powers';
import type { Building, SuperStrike, Team, World } from './types';
import { lowPower } from './world';

export const superweaponOf = (w: World, team: Team): SuperweaponType | null => {
  const general = w.generals[team];
  return general && GENERALS[general].superweapon;
};

/** Fertige Waffenzentrale einer Seite. */
export const weaponCentre = (w: World, team: Team): Building | undefined =>
  w.buildings.find((b) => b.team === team && b.type === 'waffe' && b.done && !b.dead);

export function chargeSuperweapon(w: World, b: Building, dt: number): void {
  if (b.charge >= SUPERWEAPON_CHARGE || lowPower(w, b.team)) return;
  b.charge = Math.min(SUPERWEAPON_CHARGE, b.charge + dt);
  if (b.charge >= SUPERWEAPON_CHARGE) w.emit({ type: 'superReady', team: b.team });
}

export function launchSuperweapon(w: World, team: Team, x: number, z: number): string {
  const kind = superweaponOf(w, team);
  const centre = weaponCentre(w, team);
  if (!kind || !centre) return 'Dafür brauchst du eine Waffenzentrale';
  if (centre.stun > 0) return 'Die Waffenzentrale ist lahmgelegt';
  if (centre.charge < SUPERWEAPON_CHARGE) return `${SUPERWEAPONS[kind].name} ist noch nicht bereit`;
  centre.charge = 0;
  w.superStrikes.push({ team, kind, x, z, t: -SUPERWEAPONS[kind].warning, fired: 0 });
  w.emit({ type: 'superLaunch', team, kind, x, z });
  return '';
}

/** Zeitpunkt des Einschlags Nummer `i`, gerechnet ab dem ersten. */
const hitTime = (kind: SuperweaponType, i: number): number => (SUPERWEAPONS[kind].duration * i) / Math.max(1, SUPERWEAPONS[kind].shots - 1);

export function stepSuperweapons(w: World, dt: number): void {
  for (const s of w.superStrikes) {
    s.t += dt;
    const { shots } = SUPERWEAPONS[s.kind];
    const fall = FALL_SECONDS[shotOf[s.kind]];
    while (s.fired < shots && s.t >= hitTime(s.kind, s.fired) - fall) release(w, s, fall);
  }
  w.superStrikes = w.superStrikes.filter((s) => s.t < SUPERWEAPONS[s.kind].duration + 4);
}

const shotOf = { einschlag: 'einschlag', teppich: 'bombe', raketenhagel: 'rakete' } as const;

function release(w: World, s: SuperStrike, fall: number): void {
  const def = SUPERWEAPONS[s.kind];
  let [x, z] = [s.x, s.z];
  if (s.kind === 'teppich') {
    // Streifen in Flugrichtung, die Bomben fallen vom Anfang bis zum Ende
    const along = (s.fired / (def.shots - 1)) * 2 - 1;
    x += w.rng.centered() * BOMBERS.width;
    z += strikeDirection(s.team) * along * def.radius + w.rng.centered() * 3;
  } else if (s.kind === 'raketenhagel') {
    const a = w.rng.next() * TAU;
    const r = Math.sqrt(w.rng.next()) * def.radius;
    x += Math.cos(a) * r;
    z += Math.sin(a) * r;
  }
  s.fired++;
  w.bombs.push({
    team: s.team, kind: shotOf[s.kind], x: Math.min(WORLD, Math.max(0, x)), z: Math.min(WORLD, Math.max(0, z)),
    t: fall, damage: def.damage, radius: def.splash,
  });
}
