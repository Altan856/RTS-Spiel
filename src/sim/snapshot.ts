/**
 * Exaktes Abbild einer laufenden Partie, anders als der Spielstand in `save.ts`: mit allen Befehlen, Zielen und fliegenden Geschossen.
 * Wer es lädt, rechnet Schritt für Schritt genau dasselbe weiter wie das Gerät, von dem es stammt. Gebraucht wird es im Mehrspieler.
 * Die Welt ist ein Netz aus einfachen Objekten, die aufeinander zeigen. Jedes bekommt eine Nummer, Verweise werden zu Nummern.
 */
import { Rng } from '../core/rng';
import type { LoadType } from '../data/loadouts';
import type { BuildingType } from '../data/buildings';
import type { UnitType } from '../data/units';
import { useMap } from '../map/terrain';
import type { Team, World } from './types';
import { buildingDefOf, defOf } from './world';

/** Zahl, Text, Ja/Nein, null, `[n]` = Verweis auf Knoten n, `['…']` = Sonderwert. */
type Value = number | string | boolean | null | [number] | [string];
type Node =
  | ['o', number, ...Value[]] | ['a', ...Value[]] | ['m', ...Value[]] | ['s', ...Value[]] | ['r', number]
  /** Zahlenfeld, gleiche Werte hintereinander als Anzahl und Wert. */
  | ['t', string, number, ...number[]]
  /** Feste Spielwerte stehen in jeder Fassung des Spiels, hier reicht der Weg dorthin. */
  | ['d', 'u' | 'b', Team, string, string, string];
export interface Snapshot { v: number; map: World['map']; shapes: string[][]; nodes: Node[] }

const VERSION = 1;
/** Flussfelder rechnet jeder bei Bedarf neu, sie kommen immer gleich heraus. Wer zuschaut, ist auf jedem Gerät anders. */
const SKIP = new Set(['emit', 'fields', 'viewer', 'vision', 'revealAll']);
const ARRAYS = { Uint8Array, Int32Array, Uint16Array, Float32Array, Float64Array, Int8Array, Int16Array, Uint32Array } as const;
type Typed = InstanceType<(typeof ARRAYS)[keyof typeof ARRAYS]>;

export function freeze(w: World): Snapshot {
  const fixed = fixedValues(w);
  const shapes: string[][] = [];
  const shapeOf = new Map<string, number>();
  const numbers = new Map<object, number>();
  const queue: object[] = [];
  const nodes: Node[] = [];
  const value = (v: unknown): Value => {
    switch (typeof v) {
      case 'number':
        return Number.isNaN(v) ? ['n'] : v === Infinity ? ['+'] : v === -Infinity ? ['-'] : Object.is(v, -0) ? ['0'] : v;
      case 'undefined':
        return ['u'];
      case 'object': {
        if (v === null) return null;
        let n = numbers.get(v);
        if (n === undefined) {
          numbers.set(v, (n = queue.length));
          queue.push(v);
        }
        return [n];
      }
      case 'string': case 'boolean':
        return v;
      default:
        throw new Error(`Nicht speicherbar: ${typeof v}`);
    }
  };
  const fields = (o: object, keys: string[]): Node => {
    const name = keys.join();
    let shape = shapeOf.get(name);
    if (shape === undefined) {
      shapeOf.set(name, (shape = shapes.length));
      shapes.push(keys);
    }
    return ['o', shape, ...keys.map((k) => value((o as Record<string, unknown>)[k]))];
  };
  value(w);
  // Der Reihe nach statt verschachtelt: Einheiten zeigen auf Einheiten, das würde sonst zu tief
  for (let i = 0; i < queue.length; i++) {
    const o = queue[i]!;
    const known = fixed.get(o);
    if (known) nodes.push(known);
    else if (o === w) nodes.push(fields(o, Object.keys(o).filter((k) => !SKIP.has(k))));
    else if (Array.isArray(o)) nodes.push(['a', ...Array.from(o, value)]);
    else if (o instanceof Map) nodes.push(['m', ...[...o].flatMap(([k, v]) => [value(k), value(v)])]);
    else if (o instanceof Set) nodes.push(['s', ...[...o].map(value)]);
    else if (o instanceof Rng) nodes.push(['r', o.state]);
    else if (ArrayBuffer.isView(o)) nodes.push(packed(o as Typed));
    else if (Object.getPrototypeOf(o) === Object.prototype) nodes.push(fields(o, Object.keys(o)));
    else throw new Error(`Nicht speicherbar: ${o.constructor.name}`);
  }
  return { v: VERSION, map: w.map, shapes, nodes };
}

function packed(a: Typed): Node {
  const runs: number[] = [];
  for (let i = 0; i < a.length; ) {
    let n = 1;
    while (i + n < a.length && a[i + n] === a[i]) n++;
    runs.push(n, a[i]!);
    i += n;
  }
  return ['t', a.constructor.name, a.length, ...runs];
}

/** Werte aller Einheiten und Gebäude auf dem Feld mit ihren Teilen, zum Beispiel der Waffe. */
function fixedValues(w: World): Map<object, Node> {
  const known = new Map<object, Node>();
  const add = (o: object, path: string, node: (path: string) => Node): void => {
    if (known.has(o)) return;
    known.set(o, node(path));
    for (const [k, v] of Object.entries(o)) if (typeof v === 'object' && v !== null) add(v as object, path ? `${path}.${k}` : k, node);
  };
  for (const u of w.units) for (const load of u.loaded ? [u.loaded, undefined] : [undefined]) if (u.def === defOf(w, u.team, u.type, load)) add(u.def, '', (path) => ['d', 'u', u.team, u.type, load ?? '', path]);
  for (const b of w.buildings) if (b.def === buildingDefOf(w, b.team, b.type)) add(b.def, '', (path) => ['d', 'b', b.team, b.type, '', path]);
  return known;
}

/** Stellt die Partie wieder her. null, wenn das Abbild nicht zu dieser Fassung passt. */
export function thaw(raw: unknown, viewer: Team): World | null {
  const s = raw as Snapshot | null;
  if (s?.v !== VERSION || !Array.isArray(s.nodes) || !Array.isArray(s.shapes)) return null;
  useMap(s.map);
  // Erst leere Hüllen, dann füllen: So dürfen Objekte im Kreis aufeinander zeigen
  const made: unknown[] = s.nodes.map((n) => {
    switch (n[0]) {
      case 'o': return {};
      case 'a': return [];
      case 'm': return new Map();
      case 's': return new Set();
      case 'r': return new Rng(n[1]);
      case 't': return new ARRAYS[n[1] as keyof typeof ARRAYS](n[2]);
      default: return null;
    }
  });
  const world = made[0] as World;
  const value = (v: Value): unknown => {
    if (!Array.isArray(v)) return v;
    const [k] = v;
    if (typeof k === 'number') return made[k];
    return k === 'u' ? undefined : k === 'n' ? NaN : k === '+' ? Infinity : k === '-' ? -Infinity : -0;
  };
  const fill = (n: Node, i: number): void => {
    const o = made[i];
    if (n[0] === 'o') {
      const [, shape, ...values] = n;
      s.shapes[shape]!.forEach((k, j) => ((o as Record<string, unknown>)[k] = value(values[j]!)));
    } else if (n[0] === 'a') {
      const [, ...values] = n;
      for (const v of values) (o as unknown[]).push(value(v));
    } else if (n[0] === 'm') {
      const [, ...values] = n;
      for (let j = 0; j < values.length; j += 2) (o as Map<unknown, unknown>).set(value(values[j]!), value(values[j + 1]!));
    } else if (n[0] === 's') {
      const [, ...values] = n;
      for (const v of values) (o as Set<unknown>).add(value(v));
    } else if (n[0] === 't') {
      let at = 0;
      for (let j = 3; j < n.length; j += 2) (o as Typed).fill(n[j + 1] as number, at, (at += n[j] as number));
    }
  };
  // Feste Werte hängen an General, Land und Forschung. Die müssen zuerst stehen
  const waiting: number[] = [];
  s.nodes.forEach((n, i) => (n[0] === 'd' ? waiting.push(i) : n[0] !== 'o' && n[0] !== 'a' ? fill(n, i) : undefined));
  s.nodes.forEach((n, i) => n[0] === 'a' && fill(n, i));
  fill(s.nodes[0]!, 0);
  for (const i of waiting) {
    const [, kind, team, type, load, path] = s.nodes[i] as Extract<Node, ['d', ...unknown[]]>;
    let o: unknown = kind === 'u' ? defOf(world, team, type as UnitType, (load || undefined) as LoadType | undefined) : buildingDefOf(world, team, type as BuildingType);
    for (const k of path ? path.split('.') : []) o = (o as Record<string, unknown>)[k];
    made[i] = o;
  }
  s.nodes.forEach((n, i) => {
    if (n[0] === 'a') (made[i] as unknown[]).length = 0;
    if (n[0] === 'm') (made[i] as Map<unknown, unknown>).clear();
    if (n[0] === 's') (made[i] as Set<unknown>).clear();
    if (n[0] !== 'd' && n[0] !== 't' && n[0] !== 'r') fill(n, i);
  });
  world.fields = new Map();
  world.viewer = viewer;
  world.vision = world.visions[Math.max(0, world.humans.indexOf(viewer))]!;
  world.revealAll = false;
  world.emit = () => {};
  return world;
}
