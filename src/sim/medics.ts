/**
 * Rettungskette: Ein freier Sanitäter läuft zu schwer Verletzten, verbindet sie und geht zurück auf seinen Posten. Verbundene holt ein Transporthubschrauber ab,
 * siehe `rescue.ts`. Kommt keiner, macht der Sanitäter sie vor Ort wieder kampffähig.
 */
import { MEDIC } from '../data/captives';
import { setGoal, standHere } from './orders';
import type { Captive, Unit, World } from './types';
import { allied } from './world';

const far = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
const needy = (w: World, c: Captive, u: Unit): boolean => c.kind === 'verwundet' && !c.gone && !c.stable && !c.pull && c.jail === null && allied(w, c.team, u.team) && w.time >= c.lands;

/** Steht beim Verletzten noch ein bewaffneter Gegner? Dann wartet der Sanitäter, bis es ruhiger ist. */
const underFire = (w: World, c: Captive, u: Unit): boolean => w.units.some((o) => !o.dead && o.def.weapon !== undefined && !allied(w, o.team, u.team) && far(o, c) < MEDIC.shy);

export function stepMedics(w: World, dt: number): void {
  const think = Math.floor(w.time) !== Math.floor(w.time - dt);
  for (const u of w.units) {
    if (!u.def.heals || u.dead || u.fall > 0 || u.exit) continue;
    if (u.aid !== undefined) treat(w, u, dt);
    else if (think && w.captives.length && u.order === 'idle' && !u.dug && u.stance !== 'halten') look(w, u);
  }
}

function look(w: World, u: Unit): void {
  const taken = new Set(w.units.filter((o) => o !== u && !o.dead).map((o) => o.aid));
  const c = w.captives.filter((o) => needy(w, o, u) && !taken.has(o.id) && far(o, u) < MEDIC.reach).sort((a, b) => far(a, u) - far(b, u)).find((o) => !underFire(w, o, u));
  if (!c) return;
  u.aid = c.id;
  u.post = { x: u.x, z: u.z };
  setGoal(w, u, c.x, c.z, 'move');
}

/** Hin, hinknien, verbinden, zurück. Ein anderer Befehl löscht `aid`, siehe `execute`. */
function treat(w: World, u: Unit, dt: number): void {
  const c = w.captives.find((o) => o.id === u.aid);
  if (!c || !needy(w, c, u)) return done(w, u);
  if (far(u, c) > MEDIC.near) {
    if (u.order === 'idle') setGoal(w, u, c.x, c.z, 'move');
    return;
  }
  if (u.order !== 'idle') standHere(u);
  u.speed = 0;
  u.heading = u.turret = Math.atan2(c.x - u.x, c.z - u.z);
  c.until = Math.max(c.until, w.time + 10);
  c.treated = (c.treated ?? 0) + dt / MEDIC.seconds;
  if (c.treated < 1) return;
  c.stable = w.time;
  c.until = w.time + MEDIC.wait + 30;
  w.emit({ type: 'captive', what: 'versorgt', kind: c.kind, team: c.team, x: c.x, z: c.z, amount: 0 });
  done(w, u);
}

function done(w: World, u: Unit): void {
  const { post } = u;
  u.aid = u.post = undefined;
  if (post && u.order === 'idle' && far(u, post) > 3) setGoal(w, u, post.x, post.z, 'move');
}

/** Kann ihm bald jemand Besseres helfen als ein Kamerad? Dann bleibt er in Deckung liegen. */
export const helpNear = (w: World, c: Captive): boolean => w.units.some((u) => !u.dead && u.def.heals && allied(w, u.team, c.team) && far(u, c) < MEDIC.reach * 1.3);
