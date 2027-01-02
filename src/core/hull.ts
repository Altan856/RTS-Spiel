/** Lage eines Schiffs als Mittellinie vom Heck zum Bug. Für Treffer, Auswahl und Markierung zählt der ganze Rumpf, nicht nur ein Kreis in der Mitte. */
import type { Unit } from '../sim/types';

type Spot = readonly [x: number, z: number];

/** Enden der Mittellinie, so weit eingerückt, dass die halbe Breite rundum genau bis Bug und Heck reicht. */
export function hullEnds(u: Unit, x = u.x, z = u.z, heading = u.heading): readonly [bow: Spot, stern: Spot] {
  const { width, length } = u.def.body;
  const half = Math.max(0, length - width) / 2;
  const [dx, dz] = [Math.sin(heading) * half, Math.cos(heading) * half];
  return [[x + dx, z + dz], [x - dx, z - dz]];
}

/** Abstand eines Punktes von einer Strecke. */
export function toLine(px: number, py: number, x0: number, y0: number, x1: number, y1: number): number {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const t = Math.min(1, Math.max(0, ((px - x0) * dx + (py - y0) * dy) / Math.max(1e-6, dx * dx + dy * dy)));
  return Math.hypot(px - x0 - dx * t, py - y0 - dy * t);
}

/** Abstand eines Punktes von der Bordwand, 0 = auf dem Schiff. */
export function hullGap(u: Unit, x: number, z: number): number {
  const [bow, stern] = hullEnds(u);
  return Math.max(0, toLine(x, z, stern[0], stern[1], bow[0], bow[1]) - u.def.body.width / 2);
}

/** Umriss eines Rumpfs mit spitzem Bug und rundem Heck, um `out` nach außen versetzt. Der Bug zeigt nach +z. */
export function hullOutline(width: number, length: number, out: number, steps = 24): [x: number, z: number][] {
  const [w, l] = [width / 2 + out, length / 2 + out];
  // Halbe Breite von Heck (0) bis Bug (1)
  const beam = (t: number): number => w * (t < 0.14 ? Math.sqrt(1 - ((0.14 - t) / 0.14) ** 2 * 0.72) : t < 0.58 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.58) / 0.42) ** 2)));
  const side = Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const t = i / steps;
    return [beam(t), -l + 2 * l * t];
  });
  return [...side, ...side.slice(0, -1).reverse().map(([x, z]): [number, number] => [-x, z])];
}
