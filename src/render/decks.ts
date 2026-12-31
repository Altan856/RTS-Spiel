/** Findet freie Wege an Deck eines Schiffsmodells: ebene Stellen auf Deckshöhe, auf denen ein Matrose gehen kann, ohne durch Aufbauten zu laufen. */
import type * as THREE from 'three';

/** Weg an Deck in Modelleinheiten: von, nach und Höhe. */
export interface DeckWalk { ax: number; az: number; bx: number; bz: number; y: number }

export function deckWalks(geometry: THREE.BufferGeometry, scale: number): DeckWalk[] {
  const p = geometry.getAttribute('position');
  const { index } = geometry;
  if (!index) return [];
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  // Höhenbild des Schiffs von oben, etwa ein halber Meter je Feld
  const cell = 0.42 / scale;
  const [nx, nz] = [Math.ceil((max.x - min.x) / cell) + 1, Math.ceil((max.z - min.z) / cell) + 1];
  const high = new Float32Array(nx * nz).fill(-99);
  const range = geometry.drawRange.count === Infinity ? index.count : Math.min(index.count, geometry.drawRange.start + geometry.drawRange.count);
  for (let i = geometry.drawRange.start; i + 2 < range; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [p.getX(a), p.getY(a), p.getZ(a), p.getX(b), p.getY(b), p.getZ(b), p.getX(c), p.getY(c), p.getZ(c)];
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < 1e-7) continue;
    const [x0, x1] = [Math.floor((Math.min(ax, bx, cx) - min.x) / cell), Math.ceil((Math.max(ax, bx, cx) - min.x) / cell)];
    const [z0, z1] = [Math.floor((Math.min(az, bz, cz) - min.z) / cell), Math.ceil((Math.max(az, bz, cz) - min.z) / cell)];
    for (let ix = Math.max(0, x0); ix <= Math.min(nx - 1, x1); ix++) for (let iz = Math.max(0, z0); iz <= Math.min(nz - 1, z1); iz++) {
      const [x, z] = [min.x + ix * cell, min.z + iz * cell];
      const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area;
      const v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
      if (u < -0.02 || v < -0.02 || u + v > 1.02) continue;
      const y = ay + u * (by - ay) + v * (cy - ay);
      const k = iz * nx + ix;
      if (y > high[k]!) high[k] = y;
    }
  }
  // Deckshöhe: die häufigste Höhe über der Wasserlinie
  const counts = new Map<number, number>();
  for (const y of high) if (y > 0.3 / scale) counts.set(Math.round((y * scale) / 0.25), (counts.get(Math.round((y * scale) / 0.25)) ?? 0) + 1);
  // Vordeck und Achterdeck liegen oft verschieden hoch, deshalb die drei häufigsten Höhen
  const total = [...counts.values()].reduce((n, c) => n + c, 0);
  const levels = [...counts].filter(([, n]) => n > total * 0.04).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => (k * 0.25) / scale);
  if (!levels.length) return [];
  const free = (ix: number, iz: number, level: number): boolean => {
    if (ix < 1 || iz < 1 || ix >= nx - 1 || iz >= nz - 1) return false;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (Math.abs(high[(iz + dz) * nx + ix + dx]! - level) > 0.28 / scale) return false;
    return true;
  };
  // Längs zum Schiff: möglichst lange freie Bahnen, auf beiden Seiten verteilt
  const lanes: (DeckWalk & { length: number })[] = [];
  for (const level of levels) for (let ix = 1; ix < nx - 1; ix++) {
    let from = -1;
    for (let iz = 1; iz < nz; iz++) {
      const ok = iz < nz - 1 && free(ix, iz, level);
      if (ok && from < 0) from = iz;
      if (ok || from < 0) continue;
      const x = min.x + ix * cell;
      if ((iz - from) * cell * scale > 1.7) lanes.push({ ax: x, az: min.z + from * cell, bx: x, bz: min.z + (iz - 1) * cell, y: high[from * nx + ix]!, length: iz - from });
      from = -1;
    }
  }
  // Der Reihe nach immer die Bahn, die lang ist und weit weg von den schon gewählten liegt
  const picked: DeckWalk[] = [];
  const middle = (l: DeckWalk): number => (l.az + l.bz) / 2;
  while (picked.length < 6) {
    let best: (typeof lanes)[number] | null = null;
    let most = 0;
    for (const l of lanes) {
      const away = Math.min(9, ...picked.map((o) => Math.hypot((o.ax - l.ax) * 1.6, middle(o) - middle(l)) * scale));
      const value = Math.min(9, l.length * cell * scale) * (away < 1.8 ? 0 : away);
      if (value > most) [most, best] = [value, l];
    }
    if (!best) break;
    picked.push(best);
  }
  return picked;
}
