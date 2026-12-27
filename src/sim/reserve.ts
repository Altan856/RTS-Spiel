/** Hält neben jeder Basis einen Bauplatz für den großen Transportflugplatz frei. Vorräte, die dort liegen, wandern auf die übrigen Vorkommen der Umgebung. */
import type { Facing } from '../core/facing';
import { AI } from '../data/ai';
import { BUILDINGS } from '../data/buildings';
import { RULES } from '../data/rules';
import { CELL, GRID } from '../map/terrain';
import { whyNotHere } from './placement';
import type { Team, World } from './types';

const TYPE = 'frachthof';
/** Halbe Kante samt Streifen vor den Rampen. */
const reach = ((BUILDINGS[TYPE].size / 2 + (BUILDINGS[TYPE].flanks ?? 0)) * CELL) + 1;

const oreIn = (w: World, x: number, z: number): number[] => w.ore.flatMap((o, i) => (o.max > 0 && Math.abs(o.x - x) < reach && Math.abs(o.z - z) < reach ? [i] : []));

/** Für jede Seite der Platz mit den wenigsten Vorräten im Weg, möglichst nah am Hauptquartier. */
export function reserveSites(w: World): void {
  w.sites = {};
  for (const team of w.teams) {
    const hq = w.buildings.find((b) => b.team === team && b.type === 'hq');
    if (!hq) continue;
    let best: { x: number; z: number; facing: Facing; score: number } | null = null;
    const R = AI.airlift.search;
    const spots: { x: number; z: number; score: number }[] = [];
    for (let dz = -R; dz <= R; dz += 1) for (let dx = -R; dx <= R; dx += 1) {
      const [x, z] = [Math.round(hq.x / CELL + dx) * CELL, Math.round(hq.z / CELL + dz) * CELL];
      if (Math.max(Math.abs(dx), Math.abs(dz)) < 13 || x < reach || z < reach || x > GRID * CELL - reach || z > GRID * CELL - reach) continue;
      spots.push({ x, z, score: oreIn(w, x, z).length * 5 + Math.hypot(dx, dz) + Number(taken(w, x, z)) * 1000 });
    }
    spots.sort((a, b) => a.score - b.score);
    for (const s of spots) {
      if (s.score >= 1000) break;
      const facing = ([0, 1] as Facing[]).find((f) => !whyNotHere(w, TYPE, s.x, s.z, RULES.buildGap, f, true));
      if (facing === undefined) continue;
      best = { ...s, facing };
      break;
    }
    if (!best) continue;
    w.sites[team] = [best.x, best.z, best.facing];
    clearSite(w, best.x, best.z);
  }
}

const taken = (w: World, x: number, z: number): boolean => Object.values(w.sites ?? {}).some((s) => s && Math.abs(s[0] - x) < reach * 2 && Math.abs(s[1] - z) < reach * 2);

/** Räumt die Vorräte vom Bauplatz und schlägt sie den nächsten Vorkommen zu. */
export function clearSite(w: World, x: number, z: number): void {
  const inside = oreIn(w, x, z);
  if (!inside.length) return;
  const rest = w.ore.filter((o, i) => o.max > 0 && !inside.includes(i)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, Math.max(4, inside.length * 2));
  for (const i of inside) {
    const o = w.ore[i]!;
    for (const r of rest) {
      r.amount += o.amount / rest.length;
      r.max += o.max / rest.length;
    }
    [o.amount, o.max] = [0, 0];
  }
}

/** Liegt dieses Quadrat auf dem Bauplatz, den sich eine Seite für ihren Flugplatz freihält? */
export function onReserve(w: World, team: Team, x: number, z: number, half: number): boolean {
  const s = w.sites?.[team];
  return s !== undefined && !w.buildings.some((b) => b.team === team && b.type === TYPE && !b.dead) && Math.abs(s[0] - x) < reach + half && Math.abs(s[1] - z) < reach + half;
}
