/** Eingraben und Nebelgranaten: Befehle, Ablauf und Wirkung. */
import { wrapAngle } from '../core/math';
import { SMOKE, TRENCH } from '../data/fieldcraft';
import type { WeaponKind } from '../data/weapons';
import { standHere } from './orders';
import type { DamageSource, Entity, Unit, World } from './types';
import { allied, distanceTo, isSeen } from './world';

/* ---------- Schützengraben ---------- */

export const canDig = (u: Unit): boolean => u.def.armor === 'infantry' && !u.dead && u.fall <= 0 && !u.exit;
export const dugIn = (w: World, u: Unit): boolean => u.dug !== undefined && u.dug.out === undefined && w.time >= u.dug.since + TRENCH.seconds;

/** Alle zeigen in dieselbe Richtung: zum nächsten gesichteten Gegner, sonst von der eigenen Basis weg. */
export function digIn(w: World, units: readonly Unit[]): void {
  if (!units.length) return;
  const { team } = units[0]!;
  const [cx, cz] = [units.reduce((n, u) => n + u.x, 0) / units.length, units.reduce((n, u) => n + u.z, 0) / units.length];
  let near: Entity | null = null;
  let best: number = TRENCH.sight;
  for (const o of [...w.units, ...w.buildings]) {
    if (o.dead || allied(w, o.team, team) || (o.kind === 'unit' && o.def.armor === 'air') || !isSeen(w, o, team)) continue;
    const d = Math.hypot(o.x - cx, o.z - cz);
    if (d < best) [best, near] = [d, o];
  }
  const hq = w.buildings.find((b) => b.team === team && b.type === 'hq' && !b.dead);
  const heading = near ? Math.atan2(near.x - cx, near.z - cz) : hq ? Math.atan2(cx - hq.x, cz - hq.z) : units[0]!.heading;
  for (const u of units) {
    if (u.dug && u.dug.out === undefined) continue;
    standHere(u);
    u.dodge = null;
    u.speed = 0;
    u.dug = { x: u.x, z: u.z, heading, since: w.time };
  }
}

/** Heraus aus dem Graben. */
export function climbOut(w: World, u: Unit): void {
  if (u.dug && u.dug.out === undefined) u.dug.out = w.time + TRENCH.leave;
}

/** Jeden Schritt vor allem anderen. false = gräbt oder klettert noch und tut sonst nichts. */
export function stepTrench(w: World, u: Unit): boolean {
  const d = u.dug!;
  u.speed = 0;
  u.dodge = null;
  delete u.prone;
  if (d.out !== undefined) {
    if (w.time < d.out) return false;
    delete u.dug;
    return true;
  }
  if (u.order === 'attack' && (!u.target || u.target.dead)) standHere(u);
  // Ein Ziel in Schussweite bekämpft er von hier aus, jeder andere Befehl holt ihn heraus
  const shoots = u.order === 'attack' && u.def.weapon !== undefined && distanceTo(u, u.target!) <= u.def.weapon.range;
  if (u.order !== 'idle' && !shoots) {
    climbOut(w, u);
    return false;
  }
  if (w.time >= d.since + TRENCH.seconds) return true;
  u.heading = u.turret = d.heading;
  return false;
}

/** Im Graben schiebt einen niemand beiseite. */
export function holdTrenches(w: World): void {
  for (const u of w.units) if (u.dug) [u.x, u.z] = [u.dug.x, u.dug.z];
}

/** Anteil des Schadens, der im Graben noch ankommt. */
export function trenchShare(w: World, u: Unit, kind: WeaponKind, source: DamageSource, fromAbove: boolean): number {
  if (!dugIn(w, u)) return 1;
  if (fromAbove) return TRENCH.above;
  const cover = TRENCH.cover[kind];
  if (cover === undefined || !('x' in source)) return 1;
  return Math.abs(wrapAngle(Math.atan2(source.x - u.x, source.z - u.z) - u.dug!.heading)) <= TRENCH.front ? cover : TRENCH.flank;
}

/* ---------- Nebel ---------- */

export const hasSmoke = (u: Unit): boolean => u.def.armor === 'vehicle' && u.def.weapon !== undefined && SMOKE.weapons.includes(u.def.weapon.kind);
export const smokeReady = (w: World, u: Unit): boolean => hasSmoke(u) && w.time >= (u.smokeAt ?? 0);

/** Wirft Nebel. Wer in der frischen Wolke eines anderen steht, hebt sich seine Ladung auf. Zurück kommt, wie viele geworfen haben. */
export function throwSmoke(w: World, units: readonly Unit[]): number {
  let thrown = 0;
  for (const u of units) {
    if (!smokeReady(w, u) || u.dead) continue;
    const [x, z] = [u.x + Math.sin(u.turret) * SMOKE.ahead, u.z + Math.cos(u.turret) * SMOKE.ahead];
    if (w.smokes.some((s) => w.time - s.from < 1 && Math.hypot(s.x - x, s.z - z) < s.radius * SMOKE.share)) continue;
    u.smokeAt = w.time + SMOKE.reload;
    w.smokes.push({ x, z, radius: SMOKE.radius, from: w.time, until: w.time + SMOKE.seconds });
    w.emit({ type: 'smoke', unit: u, x, z });
    thrown++;
    // Lenkraketen im Anflug verlieren ihr Ziel
    for (const p of w.projectiles) {
      if (p.lost || (p.kind !== 'missile' && p.kind !== 'rocket') || Math.hypot(p.target.x - x, p.target.z - z) > SMOKE.radius || allied(w, p.source.team, u.team)) continue;
      if (w.rng.next() < SMOKE.deceive) p.lost = true;
    }
  }
  return thrown;
}

export function stepSmokes(w: World): void {
  if (w.smokes.length && w.smokes.some((s) => w.time >= s.until)) w.smokes = w.smokes.filter((s) => w.time < s.until);
}

/** Steht eine Nebelwand dazwischen? Aus nächster Nähe sieht man sich trotzdem. */
export function smokeBetween(w: World, a: { x: number; z: number }, b: { x: number; z: number }): boolean {
  if (!w.smokes.length) return false;
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const long = dx * dx + dz * dz;
  if (long < SMOKE.see * SMOKE.see) return false;
  for (const s of w.smokes) {
    if (w.time < s.from + SMOKE.grow * 0.5) continue;
    const t = Math.min(1, Math.max(0, ((s.x - a.x) * dx + (s.z - a.z) * dz) / long));
    if (Math.hypot(a.x + dx * t - s.x, a.z + dz * t - s.z) < s.radius * 0.85) return true;
  }
  return false;
}
