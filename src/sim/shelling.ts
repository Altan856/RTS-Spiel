/**
 * Raketensalven und was man dagegen tun kann: Wer schießt, zielt erst kurz auf eine feste Stelle, dort warnt ein Kreis. Soldaten laufen heraus oder werfen sich hin.
 * Der Werfer verrät sich dabei, und freie Artillerie des Gegners schießt von selbst zurück. Gilt für beide Seiten gleich.
 */
import { SALVO } from '../data/rules';
import type { WeaponDef } from '../data/weapons';
import { PROJECTILE_SPEED } from '../data/weapons';
import { cellAt, WORLD } from '../map/terrain';
import { freeCellNear } from './pathing';
import type { Entity, Team, Unit, World } from './types';
import { allied } from './world';

/** Flächenwaffen, vor denen gewarnt wird. */
export const warnsAhead = (weapon: WeaponDef): boolean => weapon.kind === 'salvo' || weapon.kind === 'ballistic';
/** Steht noch frei und kann ausweichen? */
const canDodge = (u: Unit): boolean => !u.dead && u.def.armor === 'infantry' && u.fall <= 0 && !u.exit && (u.order === 'idle' || u.order === 'attackMove' || u.order === 'guard' || u.order === 'attack');

/** Werfer richtet sich aus: Ab jetzt steht fest, wohin die Salve geht. `false`, solange er noch zielt. */
export function salvoReady(w: World, u: Unit, t: Entity, weapon: WeaponDef): boolean {
  if (weapon.kind !== 'salvo' || u.burstLeft) return true;
  if (u.salvo && w.time >= u.salvo.at && w.time < u.salvo.until) return true;
  if (!u.salvo || w.time >= u.salvo.until) {
    const at = w.time + SALVO.aim;
    u.salvo = { x: t.x, z: t.z, at, until: at + SALVO.valid };
    const flight = Math.hypot(t.x - u.x, t.z - u.z) / PROJECTILE_SPEED.salvo;
    warn(w, u.team, u.id, t.x, t.z, (weapon.spread ?? 0) / 2 + (weapon.splash ?? 2), SALVO.aim + flight);
  }
  return false;
}

/** Werfer an Gebäuden und Fernraketen zielen nicht vorher, gewarnt wird mit dem ersten Schuss. */
export function warnOfShot(w: World, by: Entity, t: Entity, weapon: WeaponDef): void {
  if (!warnsAhead(weapon) || (by.kind === 'unit' && weapon.kind === 'salvo') || w.dangers?.some((d) => d.by === by.id)) return;
  const speed = weapon.speed ?? PROJECTILE_SPEED[weapon.kind as 'salvo' | 'ballistic'];
  warn(w, by.team, by.id, t.x, t.z, (weapon.spread ?? 0) / 2 + (weapon.splash ?? 2), Math.hypot(t.x - by.x, t.z - by.z) / speed);
}

function warn(w: World, team: Team, by: number, x: number, z: number, radius: number, seconds: number): void {
  w.dangers = [...(w.dangers ?? []).filter((d) => d.until > w.time), { x, z, radius, team, by, until: w.time + seconds }];
  w.emit({ type: 'salvoWarning', team, x, z, radius, seconds });
  for (const u of w.units) {
    if (!canDodge(u) || allied(w, u.team, team)) continue;
    const [dx, dz] = [u.x - x, u.z - z];
    const d = Math.hypot(dx, dz);
    if (d > radius + 1) continue;
    const way = radius + SALVO.beyond - d;
    // Wer es nicht mehr hinaus schafft oder die Stellung halten soll, wirft sich hin
    const angle = d > 0.3 ? Math.atan2(dx, dz) : u.id;
    const [tx, tz] = [x + Math.sin(angle) * (radius + SALVO.beyond), z + Math.cos(angle) * (radius + SALVO.beyond)];
    if (u.stance === 'frei' && way < u.def.speed * seconds * SALVO.hurry && tx > 3 && tz > 3 && tx < WORLD - 3 && tz < WORLD - 3) u.dodge = { x: tx, z: tz, cell: freeCellNear(w, cellAt(tx, tz)), until: w.time + seconds };
    else u.prone = w.time + seconds + SALVO.stayDown;
  }
}

/** Artillerie und Werfer verraten sich beim Schießen. Freie Geschütze des Gegners in Reichweite antworten. */
export function betray(w: World, by: Unit, weapon: WeaponDef): void {
  if (!weapon.minRange || (by.betrayed ?? 0) > w.time + SALVO.shown - 1) return;
  by.betrayed = w.time + SALVO.shown;
  by.spotted = Math.max(by.spotted, by.betrayed);
  for (const u of w.units) {
    const own = u.def.weapon;
    if (u.dead || !own?.minRange || u.def.armor !== 'vehicle' || u.order !== 'idle' || u.target || u.stance !== 'frei' || u.stun > 0 || allied(w, u.team, by.team)) continue;
    const d = Math.hypot(u.x - by.x, u.z - by.z);
    if (d > own.range || d < own.minRange) continue;
    u.target = by;
    u.helpUntil = w.time + SALVO.shown;
  }
}
