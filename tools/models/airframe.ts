/**
 * Bewegliche Teile an Flugzeugen: Der Rumpf ist ein Stück, deshalb werden zusammenhängende Teile an Lage und Farbe erkannt und markiert.
 * Zusatzwert a: Art, Höhe und Länge des Drehpunkts, Seite. b: Querlage des Drehpunkts und ein weiterer Wert. Bewegt wird in `src/render/animated/structures.ts`.
 */
import type { Mesh, P3 } from './mesh.ts';

/** Arten: Querruder, Leitwerk oder Entenflügel, Seitenruder, Kanzel, Schachtklappe, abwerfbare Last. */
export const MOVES = { aileron: 1, elevator: 2, rudder: 3, canopy: 4, door: 5, store: 6 } as const;
const BOMBS = new Set(['#5b6048', '#55573f', '#5f6f3d', '#6a7053', '#b98d2e', '#c9a23c', '#8c2a20', '#c9a63a']);
const ROCKETS = new Set(['#e2dfd2', '#c8c2b2', '#dcd9cc', '#d2cfc2']);

interface Piece { list: number[]; min: P3; max: P3; mid: P3; paint: string; kind: string }

/** Jede gezeichnete Form trägt eine Nummer, danach wird sortiert. */
function pieces(m: Mesh): Piece[] {
  const groups = new Map<number, number[]>();
  m.v.forEach((v, i) => groups.has(v.piece) ? groups.get(v.piece)!.push(i) : groups.set(v.piece, [i]));
  return [...groups.values()].map((list) => {
    const [min, max]: [number[], number[]] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    for (const i of list) m.v[i]!.p.toArray().forEach((c, k) => {
      min[k] = Math.min(min[k]!, c);
      max[k] = Math.max(max[k]!, c);
    });
    return { list, min: min as unknown as P3, max: max as unknown as P3, mid: min.map((c, k) => (c + max[k]!) / 2) as unknown as P3, paint: String(m.v[list[0]!]!.paint), kind: String(m.v[list[0]!]!.kind) };
  });
}

/** Sitz, Pilot und Wanne unter der Kanzel, damit beim Öffnen etwas zu sehen ist. */
function cockpit(m: Mesh, [x0, y0, z0]: P3, [x1, y1, z1]: P3): void {
  const [w, l, h] = [x1 - x0, z1 - z0, y1 - y0];
  const seats = w > 0.6 ? [-w * 0.24, w * 0.24] : [0];
  m.use('metall', '#15181a').box(w * 0.86, 0.02, l * 0.62, { at: [0, y0 + h * 0.42, z0 + l * 0.52], bevel: 0 });
  for (const x of seats) {
    m.use('stoff', '#3a3f35').box(0.17, h * 0.5, 0.05, { at: [x, y0 + h * 0.42, z0 + l * 0.32], rot: [-0.2, 0, 0], bevel: 0 });
    m.use('stoff', '#55604a').box(0.17, h * 0.26, 0.11, { at: [x, y0 + h * 0.42, z0 + l * 0.41], bevel: 0.02 });
    m.use('lack', '#d8dad4').lathe([[0, -0.07], [0.055, -0.04], [0.07, 0.01], [0.05, 0.055], [0, 0.07]], 10, { at: [x, y0 + h * 0.78, z0 + l * 0.43] });
    m.use('glas', '#10181c').box(0.09, 0.045, 0.05, { at: [x, y0 + h * 0.74, z0 + l * 0.43 + 0.045], bevel: 0 });
  }
}

/** Markiert alles Bewegliche. Liefert eine kurze Übersicht für die Ausgabe beim Backen. */
export function articulate(m: Mesh, bomber: boolean): string {
  const found: Record<string, number> = {};
  const mark = (name: keyof typeof MOVES, p: Piece, a: [number, number, number], b: [number, number]): void => {
    found[name] = (found[name] ?? 0) + 1;
    for (const i of p.list) [m.v[i]!.a, m.v[i]!.b] = [[MOVES[name], ...a], b];
  };
  const all = pieces(m);
  const size = (p: Piece, k: number): number => p.max[k]! - p.min[k]!;
  const taken = new Set<Piece>();
  // Lasten: erst die Körper, dann alles Kleine, was dicht daran sitzt
  const bodies = all.filter((p) => (BOMBS.has(p.paint) || ROCKETS.has(p.paint)) && size(p, 2) > 0.5 && p.mid[2] < 1.2);
  const order = [...bodies].sort((a, b) => Math.abs(b.mid[0]) - Math.abs(a.mid[0]) || a.mid[0] - b.mid[0]);
  for (const p of all) {
    const near = bodies.find((o) => Math.abs(p.mid[0] - o.mid[0]) < 0.16 && Math.abs(p.mid[1] - o.mid[1]) < 0.16 && p.min[2] > o.min[2] - 0.35 && p.max[2] < o.max[2] + 0.45 && size(p, 0) < 0.45 && size(p, 1) < 0.45);
    if (!near || (p !== near && !BOMBS.has(p.paint) && !ROCKETS.has(p.paint) && p.kind !== 'metall')) continue;
    // Träger bleiben am Flügel
    if (p.kind === 'metall' && size(p, 2) > 0.4) continue;
    taken.add(p);
    mark('store', p, [(order.indexOf(near) + 0.5) / order.length, near.mid[2], Math.sign(near.mid[0])], [near.mid[0], near.mid[1]]);
  }
  const glass = all.filter((p) => p.kind === 'glas' && p.mid[2] > 0.2 && p.max[1] > 0.25 && size(p, 2) > 0.3);
  for (const p of glass) {
    taken.add(p);
    const hinge: [number, number, number] = [p.min[1] + size(p, 1) * 0.35, p.min[2], 0];
    mark('canopy', p, hinge, [0, 0]);
    // Bügel der Haube
    for (const o of all) if (!taken.has(o) && size(o, 1) < 0.2 && size(o, 0) < 0.95 && size(o, 2) < 1.3 && o.mid[1] > p.min[1] && Math.abs(o.mid[0]) < 0.05 && o.min[2] > p.min[2] && o.max[2] < p.max[2] + 0.05 && o.list.length < 400) {
      taken.add(o);
      mark('canopy', o, hinge, [0, 0]);
    }
  }
  for (const p of all) {
    if (taken.has(p) || p.kind !== 'lack') continue;
    const [w, h, l] = [size(p, 0), size(p, 1), size(p, 2)];
    const s = Math.sign(p.mid[0]);
    const flat = h < 0.24 && Math.abs(p.mid[0]) > 0.45 && p.min[0] * p.max[0] > 0;
    if (flat && p.max[2] < -1.75 && w > 0.5 && w < 1.4 && l > 0.4) mark('elevator', p, [p.mid[1], p.mid[2] + l * 0.1, s], [0, 1]);
    else if (flat && p.mid[2] > 0.25 && w > 0.4 && w < 1.3 && l < 1.4) mark('elevator', p, [p.mid[1], p.mid[2], s], [0, -1]);
    else if (flat && l < 0.6 && w > 0.3 && h < 0.16 && p.mid[2] < -0.3) mark('aileron', p, [p.mid[1], p.max[2], s], [0, 0]);
    else if (h > 0.45 && w < 0.5 && l < 0.55 && p.mid[2] < -1.3 && p.min[1] > 0) mark('rudder', p, [0, p.max[2], s], [p.mid[0], 0]);
  }
  for (const p of glass.slice(0, 1)) cockpit(m, p.min, p.max);
  if (bomber) {
    // Schacht im Bauch: dunkle Wanne, davor zwei Klappen, die zur Seite aufgehen
    const belly = Math.min(...m.v.filter((v) => Math.abs(v.p.x) < 0.25 && Math.abs(v.p.z + 0.2) < 1.1 && !v.a[0]).map((v) => v.p.y));
    m.use('metall', '#0b0c0d').box(0.42, 0.02, 1.35, { at: [0, belly - 0.012, -0.2], bevel: 0 });
    for (const s of [-1, 1]) {
      const from = m.v.length;
      m.use('lack', 'D').box(0.23, 0.022, 1.4, { at: [s * 0.115, belly - 0.038, -0.2], bevel: 0 });
      for (let i = from; i < m.v.length; i++) [m.v[i]!.a, m.v[i]!.b] = [[MOVES.door, belly - 0.03, -0.2, s], [s * 0.23, 0]];
    }
    found.door = 2;
  }
  // Alles Übrige sitzt fest. Der Export braucht die Werte an jedem Eckpunkt
  for (const v of m.v) if (!v.a[0]) [v.a, v.b] = [[0, 0, 0, 0], [0, 0]];
  return Object.entries(found).map(([k, n]) => `${k} ${n}`).join(', ');
}
