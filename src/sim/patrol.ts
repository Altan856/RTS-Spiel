/** Patrouille: Eine Gruppe läuft ihre Wegpunkte immer wieder ab und kämpft unterwegs gegen alles, was sie sieht. Jeder andere Befehl beendet sie. */
import { PATROL } from '../data/patrol';
import { cellAt, cellX, cellZ, WORLD } from '../map/terrain';
import { execute } from './commands';
import { freeCellNear } from './pathing';
import type { Team, Unit, World } from './types';

/** Läuft Patrouille: alles, was marschiert. Jets sichern Bereiche. */
export const canPatrol = (u: Unit): boolean => u.def.weapon !== undefined && !u.flight && !u.def.squadron && !u.def.oneWay && !u.sortie;

export function startPatrol(w: World, team: Team, units: readonly Unit[], points: readonly (readonly [number, number])[]): string {
  const men = units.filter(canPatrol);
  if (!men.length) return 'Nur bewaffnete Truppen können Patrouille laufen, Jets sichern stattdessen einen Bereich';
  const list = points.slice(0, PATROL.most).filter(([x, z]) => Number.isFinite(x + z));
  if (!list.length) return 'Hier geht das nicht';
  const inside = (v: number): number => Math.min(WORLD - 6, Math.max(6, v));
  const swims = men.every((u) => u.def.armor === 'ship' || u.def.armor === 'air');
  const route = (list.length > 1 ? list : ring(list[0]!, men.length)).map(([x, z]): [number, number] => {
    if (swims) return [inside(x), inside(z)];
    const cell = freeCellNear(w, cellAt(inside(x), inside(z)));
    return [cellX(cell), cellZ(cell)];
  });
  const id = w.nextId++;
  for (const u of men) u.patrol = id;
  // Beim nächstgelegenen Punkt anfangen
  const [cx, cz] = [men.reduce((n, u) => n + u.x, 0) / men.length, men.reduce((n, u) => n + u.z, 0) / men.length];
  const at = list.length > 1 ? 0 : route.reduce((best, p, i) => (Math.hypot(p[0] - cx, p[1] - cz) < Math.hypot(route[best]![0] - cx, route[best]![1] - cz) ? i : best), 0);
  w.patrols.push({ id, team, points: route, at, since: w.time, there: 0 });
  send(w, team, id, men, route[at]!);
  return '';
}

function ring([x, z]: readonly [number, number], count: number): [number, number][] {
  const { radius, perUnit, corners } = PATROL.ring;
  const r = radius + count * perUnit;
  return Array.from({ length: corners }, (_, i) => [x + Math.sin((i / corners) * Math.PI * 2) * r, z + Math.cos((i / corners) * Math.PI * 2) * r]);
}

/** Der Marsch selbst ist ein gewöhnlicher Befehl. Er würde die Patrouille beenden, deshalb wird sie danach wieder eingetragen. */
function send(w: World, team: Team, id: number, men: readonly Unit[], [x, z]: readonly [number, number]): void {
  execute(w, team, { type: 'attackMove', units: men.map((u) => u.id), x, z });
  for (const u of men) u.patrol = id;
}

/** Einmal je Sekunde. */
export function stepPatrols(w: World): void {
  if (!w.patrols.length) return;
  for (const p of w.patrols) {
    const men = w.units.filter((u) => u.patrol === p.id && !u.dead);
    if (!men.length) {
      p.at = -1;
      continue;
    }
    const idle = men.filter((u) => u.order === 'idle' && !u.target).length;
    if (idle < men.length * PATROL.arrived && w.time - p.since < PATROL.patience) {
      p.there = 0;
      continue;
    }
    p.there ||= w.time;
    if (w.time - p.there < PATROL.look && w.time - p.since < PATROL.patience) continue;
    p.at = (p.at + 1) % p.points.length;
    [p.since, p.there] = [w.time, 0];
    send(w, p.team, p.id, men, p.points[p.at]!);
  }
  w.patrols = w.patrols.filter((p) => p.at >= 0);
}
