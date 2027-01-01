/** Testhilfe: eine ganze Basis merken und später von den Bulldozern wieder aufbauen lassen. Die Kosten dürfen das Konto ins Minus ziehen. */
import { type Facing, turned } from '../core/facing';
import { BUILDINGS, type BuildingType } from '../data/buildings';
import { hasBuildingType } from '../data/generals';
import { LAYOUT } from '../data/testTools';
import { CELL } from '../map/terrain';
import { buildersOf, startBuilding } from './builders';
import { whyNotHere } from './placement';
import type { Building, Team, World } from './types';
import { rebuildWall } from './walls';
import { buildingDefOf, spawnBuilding } from './world';

export interface LayoutItem {
  type: BuildingType;
  /** Mitte auf der Karte, beim Merken gemessen ab dem Hauptquartier. */
  x: number;
  z: number;
  facing: Facing;
  gate?: 1 | 2;
}

export interface Layout {
  /** Lage des Hauptquartiers beim Speichern. */
  home: [x: number, z: number];
  items: LayoutItem[];
}

const hqOf = (w: World, team: Team): Building | undefined => w.buildings.find((b) => b.team === team && b.type === 'hq' && !b.dead);

/** Alle eigenen Gebäude in der Reihenfolge, in der sie gebaut wurden, Mauern zuletzt. null ohne Hauptquartier. */
export function captureLayout(w: World, team: Team): Layout | null {
  const hq = hqOf(w, team);
  if (!hq) return null;
  const own = w.buildings.filter((b) => b.team === team && !b.dead && !b.captured && b.type !== 'hq').sort((a, b) => Number(a.type === 'mauer') - Number(b.type === 'mauer') || a.id - b.id);
  return { home: [hq.x, hq.z], items: own.map((b) => ({ type: b.type, x: b.x - hq.x, z: b.z - hq.z, facing: b.facing, ...(b.gate && { gate: b.gate }) })) };
}

/** Auf den jetzigen Startplatz übertragen: Liegt er woanders als beim Speichern, dreht sich die ganze Basis in Vierteln mit zur Kartenmitte. */
export function fitLayout(w: World, team: Team, layout: Layout, middle: number): LayoutItem[] {
  const hq = hqOf(w, team);
  if (!hq) return [];
  const inward = ([x, z]: readonly [number, number]): number => Math.atan2(middle - x, middle - z);
  const moved = Math.hypot(hq.x - layout.home[0], hq.z - layout.home[1]) > CELL * 4;
  const turn = (moved ? (((Math.round((inward([hq.x, hq.z]) - inward(layout.home)) / (Math.PI / 2)) % 4) + 4) % 4) : 0) as Facing;
  return layout.items.map((i) => {
    const [x, z] = turned(turn, i.x, i.z);
    return { type: i.type, x: hq.x + x, z: hq.z + z, facing: ((i.facing + turn) % 4) as Facing, ...(i.gate && { gate: (turn % 2 ? 3 - i.gate : i.gate) as 1 | 2 }) };
  });
}

/** Der gewünschte Platz, sonst der nächste freie. */
function placeFor(w: World, i: LayoutItem): [number, number] | null {
  if (!whyNotHere(w, i.type, i.x, i.z, undefined, i.facing)) return [i.x, i.z];
  for (let r = 1; r <= LAYOUT.search; r++) {
    for (let a = -r; a <= r; a++) for (const [dx, dz] of [[a, -r], [a, r], [-r, a], [r, a]] as const) {
      const [x, z] = [i.x + dx * CELL, i.z + dz * CELL];
      if (!whyNotHere(w, i.type, x, z, undefined, i.facing)) return [x, z];
    }
  }
  return null;
}

/** Setzt alle Baustellen auf einmal, ohne auf Voraussetzungen oder Geld zu warten. Liefert, wie viele Gebäude keinen Platz fanden. */
export function buildLayout(w: World, team: Team, items: readonly LayoutItem[]): { placed: number; missing: number; cost: number } {
  let [placed, missing] = [0, 0];
  const before = w.money[team];
  let order = Math.max(0, ...w.buildings.map((b) => b.plan ?? 0));
  for (const i of items) {
    if (i.type === 'mauer' || i.type === 'hq' || !hasBuildingType(i.type, w.countries[team]) || (i.type === 'waffe' && !w.generals[team])) continue;
    const same = w.buildings.filter((b) => b.team === team && b.type === i.type && !b.dead);
    // Steht dort schon eins, wird es nicht doppelt gebaut
    if (same.some((b) => Math.hypot(b.x - i.x, b.z - i.z) < CELL * 1.5) || same.length >= (BUILDINGS[i.type].limit ?? Infinity)) continue;
    const at = placeFor(w, i);
    if (!at) {
      missing++;
      continue;
    }
    const { cost, size } = buildingDefOf(w, team, i.type);
    w.money[team] -= cost;
    spawnBuilding(w, i.type, team, at[0] / CELL - size / 2, at[1] / CELL - size / 2, false, i.facing).plan = ++order;
    placed++;
  }
  for (const b of rebuildWall(w, team, items.filter((i) => i.type === 'mauer'))) {
    b.plan = ++order;
    placed++;
  }
  // Wer frei ist, fährt gleich los. Danach geht es der Reihe nach weiter
  const waiting = w.buildings.filter((b) => b.team === team && b.plan && !b.done && !b.dead).sort((a, b) => a.plan! - b.plan!);
  for (const u of buildersOf(w, team).filter((u) => u.order !== 'build')) {
    const next = waiting.shift();
    if (next) startBuilding(u, next);
  }
  return { placed, missing, cost: before - w.money[team] };
}
