/** Straßen und Städte einer Karte. Alles in Zellen, punktsymmetrisch wie der Rest der Karte. Kennt keine Grafik. */
import { MapRng } from '../core/rng';
import { BUILDINGS, type CivilType } from '../data/buildings';
import { type MapDef, TOWN } from '../data/map';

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
      const mix = (k: 0 | 1): number => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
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
  for (const t of map.towns ?? []) {
    const central = Math.abs(t.x * 2 - grid) < 0.1 && Math.abs(t.z * 2 - grid) < 0.1;
    const pitch = t.block + TOWN.street;
    const [w, d] = [t.nx * pitch, t.nz * pitch];
    const [left, back] = [t.x - w / 2, t.z - d / 2];
    const add = (x0: number, z0: number, x1: number, z1: number): void => {
      const line = (m: boolean): Road => ({ points: [m ? [grid - x0, grid - z0] : [x0, z0], m ? [grid - x1, grid - z1] : [x1, z1]], half: TOWN.street / 2, city: true });
      roads.push(line(false));
      if (!central) roads.push(line(true));
    };
    for (let i = 0; i <= t.nx; i++) add(left + i * pitch, back, left + i * pitch, back + d);
    for (let k = 0; k <= t.nz; k++) add(left, back + k * pitch, left + w, back + k * pitch);
    towns.push({ x: t.x, z: t.z, w: w + TOWN.street, d: d + TOWN.street });
    if (!central) towns.push({ x: grid - t.x, z: grid - t.z, w: w + TOWN.street, d: d + TOWN.street });
    const blocks = t.nx * t.nz;
    for (let b = 0; b < blocks; b++) {
      // Eine Stadt in der Kartenmitte wird nur halb geplant, die andere Hälfte ist das Spiegelbild
      if (central && b * 2 >= blocks) break;
      const [bx, bz] = [left + (b % t.nx) * pitch + TOWN.street / 2, back + Math.floor(b / t.nx) * pitch + TOWN.street / 2];
      const middle = central && b * 2 + 1 === blocks;
      if (middle || rng.next() < TOWN.parks) {
        parks.push({ x: bx + t.block / 2, z: bz + t.block / 2, size: t.block });
        if (!middle) parks.push({ x: grid - bx - t.block / 2, z: grid - bz - t.block / 2, size: t.block });
        continue;
      }
      // Nur ganze Zellen, die nicht mehr zur Straße gehören
      const [x0, z0] = [Math.ceil(bx), Math.ceil(bz)];
      fillBlock(rng, plots, x0, z0, Math.min(Math.floor(bx + t.block) - x0, Math.floor(bz + t.block) - z0), t.tall ?? 0.3);
    }
  }
  return { roads, junctions: findJunctions(roads), plots, parks, towns };
}

/** Häuser an die Straßenseiten eines Blocks stellen, in der Mitte bleibt ein Hof. */
function fillBlock(rng: MapRng, plots: HousePlot[], x0: number, z0: number, size: number, tall: number): void {
  const taken: [number, number, number][] = [];
  const pick = (): CivilType => {
    const r = rng.next();
    if (r < tall) return rng.next() < 0.38 ? 'hochhaus' : 'buero';
    const low: CivilType[] = ['laden', 'wohnhaus', 'laden', 'laden', 'lagerhalle', 'laden', 'wohnhaus'];
    return low[Math.floor(rng.next() * low.length)]!;
  };
  const free = (x: number, z: number, s: number): boolean => x + s <= x0 + size && z + s <= z0 + size && taken.every(([a, b, c]) => x + s <= a || a + c <= x || z + s <= b || b + c <= z);
  for (let z = z0; z < z0 + size; z++) for (let x = x0; x < x0 + size; x++) {
    const edge = x === x0 || z === z0 || x >= x0 + size - 4 || z >= z0 + size - 4;
    if (!edge) continue;
    let type = pick();
    let s = BUILDINGS[type].size;
    if (!free(x, z, s)) {
      type = 'wohnhaus';
      s = 3;
      if (!free(x, z, s)) continue;
    }
    if (rng.next() < TOWN.gaps) {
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
      const d = Math.sqrt((x - dx * t) ** 2 + (z - dz * t) ** 2) - r.half;
      if (d < out[j * row + k]!) out[j * row + k] = d;
    }
  }
  return out;
}
