/** Straßen und Städte einer Karte. Alles in Zellen, punktsymmetrisch wie der Rest der Karte. Kennt keine Grafik. */
import { smoothstep, sq } from '../core/math';
import { MapRng } from '../core/rng';
import { BUILDINGS, type CivilType } from '../data/buildings';
import { type MapDef, SPAN, TOWN } from '../data/map';

export interface Road {
  points: [number, number][];
  /** Halbe Breite. */
  half: number;
  /** Stadtstraße mit Gehweg und Laternen, sonst Landstraße. */
  city: boolean;
}
/** Kreuzung oder Einmündung. */
export interface Junction { x: number; z: number; half: number; angle: number; city: boolean }
export interface HousePlot { type: CivilType; x: number; z: number }
/** Freier Häuserblock: Platz mit Bäumen und Bänken. */
export interface Park { x: number; z: number; size: number }

/** Hohe Brücke: ein Stück einer Straße samt beiden Auffahrten. Lagen in Zellen entlang der Straße. */
export interface Span {
  points: [number, number][];
  /** Weg bis zu jedem Punkt. */
  way: number[];
  half: number;
  /** Beginn und Ende des Wassers, dazu Beginn und Ende samt Auffahrt. */
  wet: [number, number];
  all: [number, number];
}

export interface Streets { roads: Road[]; junctions: Junction[]; plots: HousePlot[]; parks: Park[]; towns: { x: number; z: number; w: number; d: number }[] }

/** Weiche Kurve durch alle Punkte (Catmull-Rom). */
function curve(path: readonly (readonly [number, number])[]): [number, number][] {
  if (path.length < 3) return path.map(([x, z]) => [x, z]);
  const at = (i: number): readonly [number, number] => path[Math.max(0, Math.min(path.length - 1, i))]!;
  const out: [number, number][] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const steps = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 1.5));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const mix = (k: 0 | 1): number => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      out.push([mix(0), mix(1)]);
    }
  }
  out.push([...at(path.length - 1)] as [number, number]);
  return out;
}

export function planStreets(map: MapDef, grid: number): Streets {
  const rng = new MapRng(map.seed + 991);
  const roads: Road[] = [];
  const plots: HousePlot[] = [];
  const parks: Park[] = [];
  const towns: Streets['towns'] = [];
  for (const r of map.roads ?? []) {
    const points = curve(r.path);
    roads.push({ points, half: TOWN.country / 2, city: false });
    // Verläuft die Straße selbst durch die Mitte, ist sie ihr eigenes Spiegelbild
    if (!r.through) roads.push({ points: points.map(([x, z]) => [grid - x, grid - z]), half: TOWN.country / 2, city: false });
  }
  for (const t of map.towns ?? []) planTown(rng, t, grid, { roads, plots, parks, towns });
  return { roads, junctions: findJunctions(roads), plots, parks, towns };
}

type Town = NonNullable<MapDef['towns']>[number];

/** Breiten der Blöcke in einer Richtung: mal schmal, mal breit, zusammen so lang wie im Plan. Von beiden Seiten gelesen gleich, damit die Stadt symmetrisch bleibt. */
function widths(rng: MapRng, n: number, block: number): number[] {
  const out = Array<number>(n).fill(block);
  const half = Math.floor(n / 2);
  const room = Math.min(TOWN.uneven, block - TOWN.narrowest);
  for (let i = 0; i + 1 < half + (n % 2); i += 2) {
    const d = Math.round((rng.next() * 2 - 1) * room);
    const other = i + 1 === half && n % 2 ? null : i + 1;
    if (other === null) {
      // Die Mitte gleicht beide Seiten aus
      if (block - 2 * d < TOWN.narrowest) continue;
      [out[i], out[n - 1 - i], out[half]] = [block + d, block + d, block - 2 * d];
    } else [out[i], out[n - 1 - i], out[other], out[n - 1 - other]] = [block + d, block + d, block - d, block - d];
  }
  return out;
}

/** Eine Stadt: ungleiche Blöcke, eine breite Allee, zusammengelegte Blöcke, Plätze. Die Hochhäuser stehen in der Mitte. */
function planTown(rng: MapRng, t: Town, grid: number, out: Omit<Streets, 'junctions'>): void {
  const { roads, plots, parks, towns } = out;
  const central = Math.abs(t.x * 2 - grid) < 0.1 && Math.abs(t.z * 2 - grid) < 0.1;
  const pitch = t.block + TOWN.street;
  const [w, d] = [t.nx * pitch, t.nz * pitch];
  const side = (start: number, sizes: number[]): number[] => sizes.reduce((list, s) => [...list, list.at(-1)! + s + TOWN.street], [start]);
  const xs = side(t.x - w / 2, widths(rng, t.nx, t.block));
  const zs = side(t.z - d / 2, widths(rng, t.nz, t.block));
  // Allee: bei ungerader Zahl von Straßen genau in der Mitte, sonst außen herum gibt es keine
  const avenueX = t.nx >= 3 && t.nx % 2 === 0 ? t.nx / 2 : -1;
  const avenueZ = t.nz >= 3 && t.nz % 2 === 0 ? t.nz / 2 : -1;
  const halfOf = (i: number, avenue: number): number => (i === avenue ? TOWN.avenue : TOWN.street) / 2;
  const mirrored = (i: number, k: number): string => `${t.nx - 1 - i} ${t.nz - 1 - k}`;

  // Nachbarblöcke zusammenlegen: Die Straße dazwischen fällt weg
  const joined = new Map<string, 'x' | 'z'>();
  const used = new Set<string>();
  for (let k = 0; k < t.nz; k++) for (let i = 0; i < t.nx; i++) {
    if (rng.next() >= TOWN.joined) continue;
    const dir = rng.next() < 0.5 ? 'x' : 'z';
    const [i2, k2] = dir === 'x' ? [i + 1, k] : [i, k + 1];
    if (i2 >= t.nx || k2 >= t.nz || (dir === 'x' ? i2 === avenueX : k2 === avenueZ)) continue;
    const cells = [`${i} ${k}`, `${i2} ${k2}`, ...(central ? [mirrored(i, k), mirrored(i2, k2)] : [])];
    if (new Set(cells).size !== cells.length || cells.some((c) => used.has(c))) continue;
    cells.forEach((c) => used.add(c));
    joined.set(`${i} ${k}`, dir);
    // Gespiegelt beginnt das Paar beim anderen Block
    if (central) joined.set(mirrored(i2, k2), dir);
  }

  const add = (x0: number, z0: number, x1: number, z1: number, half: number): void => {
    roads.push({ points: [[x0, z0], [x1, z1]], half, city: true });
    if (!central) roads.push({ points: [[grid - x0, grid - z0], [grid - x1, grid - z1]], half, city: true });
  };
  /** Zieht eine Straße Stück für Stück, wo sie nicht für einen zusammengelegten Block wegfällt. */
  const street = (count: number, open: (n: number) => boolean, draw: (from: number, to: number) => void): void => {
    for (let from = 0; from < count; from++) {
      if (!open(from)) continue;
      let to = from;
      while (to < count && open(to)) to++;
      draw(from, to);
      from = to;
    }
  };
  for (let i = 0; i <= t.nx; i++) street(t.nz, (k) => joined.get(`${i - 1} ${k}`) !== 'x', (a, b) => add(xs[i]!, zs[a]!, xs[i]!, zs[b]!, halfOf(i, avenueX)));
  for (let k = 0; k <= t.nz; k++) street(t.nx, (i) => joined.get(`${i} ${k - 1}`) !== 'z', (a, b) => add(xs[a]!, zs[k]!, xs[b]!, zs[k]!, halfOf(k, avenueZ)));
  towns.push({ x: t.x, z: t.z, w: w + TOWN.street, d: d + TOWN.street });
  if (!central) towns.push({ x: grid - t.x, z: grid - t.z, w: w + TOWN.street, d: d + TOWN.street });

  const blocks = t.nx * t.nz;
  for (let b = 0; b < blocks; b++) {
    const [i, k] = [b % t.nx, Math.floor(b / t.nx)];
    const dir = joined.get(`${i} ${k}`);
    // Der zweite Teil eines Paars gehört schon zum ersten
    if (used.has(`${i} ${k}`) && !dir) continue;
    const [i2, k2] = dir === 'x' ? [i + 1, k] : dir === 'z' ? [i, k + 1] : [i, k];
    // Eine Stadt in der Kartenmitte wird nur halb geplant, die andere Hälfte ist das Spiegelbild
    const middle = central && !dir && b * 2 + 1 === blocks;
    if (central && !middle && (k + k2 > t.nz - 1 || (k + k2 === t.nz - 1 && i + i2 >= t.nx - 1))) continue;
    const [left, right] = [xs[i]! + halfOf(i, avenueX), xs[i2 + 1]! - halfOf(i2 + 1, avenueX)];
    const [back, front] = [zs[k]! + halfOf(k, avenueZ), zs[k2 + 1]! - halfOf(k2 + 1, avenueZ)];
    const [cx, cz] = [(left + right) / 2, (back + front) / 2];
    if (middle || (!dir && rng.next() < TOWN.parks)) {
      const size = Math.min(right - left, front - back);
      parks.push({ x: cx, z: cz, size });
      if (!middle) parks.push({ x: grid - cx, z: grid - cz, size });
      continue;
    }
    // Zum Zentrum hin wird es höher
    const away = Math.min(1, Math.hypot((cx - t.x) / (w / 2 || 1), (cz - t.z) / (d / 2 || 1)));
    const tall = (t.tall ?? 0.3) * (1.75 - 1.45 * away);
    const kinds = tall > 0.6 ? 'zentrum' : (['geschaefte', 'wohnen', 'wohnen', 'gewerbe', 'geschaefte'] as const)[Math.floor(rng.next() * 5)]!;
    // Nur ganze Zellen, die nicht mehr zur Straße gehören
    const [x0, z0] = [Math.ceil(left), Math.ceil(back)];
    fillBlock(rng, plots, x0, z0, Math.floor(right) - x0, Math.floor(front) - z0, tall, kinds);
  }
}

/** Niedrige Häuser je Viertel, mehrfach genannte sind häufiger. */
const DISTRICTS: Record<'zentrum' | 'geschaefte' | 'wohnen' | 'gewerbe', { low: readonly CivilType[]; gaps: number }> = {
  zentrum: { low: ['laden', 'altbau', 'laden', 'hotel'], gaps: 0.06 },
  geschaefte: { low: ['laden', 'altbau', 'laden', 'markthalle', 'laden', 'altbau'], gaps: 0.1 },
  wohnen: { low: ['wohnhaus', 'altbau', 'wohnhaus', 'altbau', 'wohnhaus'], gaps: 0.2 },
  gewerbe: { low: ['lagerhalle', 'laden', 'parkhaus', 'lagerhalle', 'wohnhaus'], gaps: 0.16 },
};

/** Häuser an die Straßenseiten eines Blocks stellen, in der Mitte bleibt ein Hof. */
function fillBlock(rng: MapRng, plots: HousePlot[], x0: number, z0: number, w: number, d: number, tall: number, district: keyof typeof DISTRICTS): void {
  const { low, gaps } = DISTRICTS[district];
  const taken: [number, number, number][] = [];
  const pick = (): CivilType => {
    const r = rng.next();
    if (r < tall) return (['hochhaus', 'buero', 'buero', 'glasturm', 'hochhaus', 'hotel'] as const)[Math.floor(rng.next() * 6)]!;
    return low[Math.floor(rng.next() * low.length)]!;
  };
  const free = (x: number, z: number, s: number): boolean => x + s <= x0 + w && z + s <= z0 + d && taken.every(([a, b, c]) => x + s <= a || a + c <= x || z + s <= b || b + c <= z);
  for (let z = z0; z < z0 + d; z++) for (let x = x0; x < x0 + w; x++) {
    const edge = x === x0 || z === z0 || x >= x0 + w - 4 || z >= z0 + d - 4;
    if (!edge) continue;
    let type = pick();
    let s = BUILDINGS[type].size;
    if (!free(x, z, s)) {
      type = rng.next() < 0.5 ? 'wohnhaus' : 'altbau';
      s = 3;
      if (!free(x, z, s)) continue;
    }
    if (rng.next() < gaps) {
      taken.push([x, z, 2]);
      continue;
    }
    taken.push([x, z, s]);
    plots.push({ type, x, z });
  }
}

/** Wo sich Straßen schneiden oder eine in die andere mündet. */
function findJunctions(roads: Road[]): Junction[] {
  const found: Junction[] = [];
  const add = (x: number, z: number, a: Road, b: Road, angle: number): void => {
    if (!found.some((j) => Math.hypot(j.x - x, j.z - z) < 2)) found.push({ x, z, half: Math.max(a.half, b.half), angle, city: a.city || b.city });
  };
  roads.forEach((a, i) => roads.slice(i + 1).forEach((b) => {
    for (let p = 0; p + 1 < a.points.length; p++) for (let q = 0; q + 1 < b.points.length; q++) {
      const [[x1, z1], [x2, z2], [x3, z3], [x4, z4]] = [a.points[p]!, a.points[p + 1]!, b.points[q]!, b.points[q + 1]!];
      const det = (x2 - x1) * (z4 - z3) - (z2 - z1) * (x4 - x3);
      if (Math.abs(det) < 1e-6) continue;
      const t = ((x3 - x1) * (z4 - z3) - (z3 - z1) * (x4 - x3)) / det;
      const u = ((x3 - x1) * (z2 - z1) - (z3 - z1) * (x2 - x1)) / det;
      const [sa, sb] = [1.2 / Math.hypot(x2 - x1, z2 - z1), 1.2 / Math.hypot(x4 - x3, z4 - z3)];
      if (t < -sa || t > 1 + sa || u < -sb || u > 1 + sb) continue;
      const main = a.city ? a : b;
      const [m, n] = main === a ? [[x1, z1], [x2, z2]] : [[x3, z3], [x4, z4]];
      add(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t, a, b, Math.atan2(n![0]! - m![0]!, n![1]! - m![1]!));
    }
  }));
  return found;
}

/** Raster mit dem Abstand zum Rand der nächsten Straße in Zellen, negativ auf der Straße, höchstens `far`. `fine`: Rasterpunkte je Zelle. */
export function roadRaster(roads: Road[], grid: number, fine: number, far: number): Float32Array<ArrayBuffer> {
  const row = grid * fine + 1;
  const out = new Float32Array(row * row).fill(far);
  for (const r of roads) for (let i = 0; i + 1 < r.points.length; i++) {
    const [ax, az] = r.points[i]!;
    const [bx, bz] = r.points[i + 1]!;
    const [dx, dz] = [bx - ax, bz - az];
    const length = dx * dx + dz * dz || 1;
    const reach = far + r.half;
    const from = (v: number): number => Math.max(0, Math.ceil((v - reach) * fine));
    const to = (v: number): number => Math.min(row - 1, Math.floor((v + reach) * fine));
    for (let j = from(Math.min(az, bz)); j <= to(Math.max(az, bz)); j++) for (let k = from(Math.min(ax, bx)); k <= to(Math.max(ax, bx)); k++) {
      const [x, z] = [k / fine - ax, j / fine - az];
      const t = Math.max(0, Math.min(1, (x * dx + z * dz) / length));
      const d = Math.sqrt(sq(x - dx * t) + sq(z - dz * t)) - r.half;
      if (d < out[j * row + k]!) out[j * row + k] = d;
    }
  }
  return out;
}

/** Höhe der Fahrbahn: an beiden Enden am Boden, weich ansteigend, über dem Wasser ganz oben. */
export function spanHeight(b: Span, s: number): number {
  const d = Math.min(s - b.all[0], b.all[1] - s);
  return SPAN.high * smoothstep(0, SPAN.climb, d);
}

/** Stelle auf der Brücke nach `s` Zellen Weg. */
export function spanPoint(b: Span, s: number): { x: number; z: number; dx: number; dz: number } {
  let i = 0;
  while (i + 2 < b.way.length && b.way[i + 1]! < s) i++;
  const [[ax, az], [bx, bz]] = [b.points[i]!, b.points[i + 1]!];
  const length = b.way[i + 1]! - b.way[i]! || 1;
  const t = (s - b.way[i]!) / length;
  return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: (bx - ax) / length, dz: (bz - az) / length };
}

/** Überall, wo eine Straße breites Wasser quert, steht eine hohe Brücke. `wet`: Ist hier Wasser? */
export function findSpans(roads: Road[], wet: (x: number, z: number) => boolean): Span[] {
  const spans: Span[] = [];
  for (const r of roads) {
    const way = [0];
    for (let i = 1; i < r.points.length; i++) way.push(way[i - 1]! + Math.hypot(r.points[i]![0] - r.points[i - 1]![0], r.points[i]![1] - r.points[i - 1]![1]));
    const total = way.at(-1)!;
    const probe: Span = { points: r.points, way, half: r.half, wet: [0, 0], all: [0, 0] };
    let from = -1;
    let last = -1;
    const close = (): void => {
      if (from >= 0 && last - from >= SPAN.from) spans.push({ ...probe, wet: [from, last], all: [Math.max(0, from - SPAN.ramp), Math.min(total, last + SPAN.ramp)] });
      from = -1;
    };
    for (let s = 0; s <= total; s += 0.25) {
      const { x, z } = spanPoint(probe, s);
      if (wet(x, z)) {
        if (from < 0) from = s;
        last = s;
      } else if (from >= 0 && s - last > 5) close();
    }
    close();
  }
  return spans;
}
