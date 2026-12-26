/** Schneller Strahlensucher über Dreiecken, alles in flachen Feldern. Liefert den nächsten Treffer von beiden Seiten. */
const LEAF = 4;

export class RayTree {
  /** Je Knoten sechs Grenzen und zwei Verweise: innen (linkes Kind, −1), Blatt (erstes Dreieck, Anzahl). */
  private readonly box: Float64Array;
  private readonly link: Int32Array;
  private readonly tri: Float64Array;
  private readonly stack = new Int32Array(128);
  private readonly entry = new Float64Array(128);
  /** Seite des letzten Treffers: größer als 0, wenn der Strahl von hinten kam. */
  facing = 0;

  /** `position`: neun Zahlen je Dreieck. */
  constructor(position: ArrayLike<number>) {
    const n = position.length / 9;
    const order = Array.from({ length: n }, (_, i) => i);
    const mid = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) mid[i * 3 + k] = (position[i * 9 + k]! + position[i * 9 + 3 + k]! + position[i * 9 + 6 + k]!) / 3;
    this.box = new Float64Array(Math.max(1, n * 2) * 6);
    this.link = new Int32Array(Math.max(1, n * 2) * 2);
    let nodes = 1;
    const jobs: [number, number, number][] = [[0, 0, n]];
    while (jobs.length) {
      const [node, from, to] = jobs.pop()!;
      const lo = [Infinity, Infinity, Infinity];
      const hi = [-Infinity, -Infinity, -Infinity];
      const cl = [Infinity, Infinity, Infinity];
      const ch = [-Infinity, -Infinity, -Infinity];
      for (let j = from; j < to; j++) {
        const i = order[j]!;
        for (let k = 0; k < 3; k++) {
          for (let c = 0; c < 9; c += 3) {
            const v = position[i * 9 + c + k]!;
            if (v < lo[k]!) lo[k] = v;
            if (v > hi[k]!) hi[k] = v;
          }
          const m = mid[i * 3 + k]!;
          if (m < cl[k]!) cl[k] = m;
          if (m > ch[k]!) ch[k] = m;
        }
      }
      for (let k = 0; k < 3; k++) {
        this.box[node * 6 + k] = lo[k]! - 1e-7;
        this.box[node * 6 + 3 + k] = hi[k]! + 1e-7;
      }
      const cut = to - from > LEAF ? split(position, order, mid, from, to, cl, ch) : 0;
      if (!cut) {
        this.link[node * 2] = from;
        this.link[node * 2 + 1] = to - from;
        continue;
      }
      this.link[node * 2] = nodes;
      this.link[node * 2 + 1] = -1;
      jobs.push([nodes, from, cut], [nodes + 1, cut, to]);
      nodes += 2;
    }
    // Dreiecke als Ecke und zwei Kanten in Blattreihenfolge
    this.tri = new Float64Array(n * 9);
    order.forEach((i, j) => {
      for (let k = 0; k < 3; k++) {
        const a = position[i * 9 + k]!;
        this.tri[j * 9 + k] = a;
        this.tri[j * 9 + 3 + k] = position[i * 9 + 3 + k]! - a;
        this.tri[j * 9 + 6 + k] = position[i * 9 + 6 + k]! - a;
      }
    });
  }

  /** Entfernung zum nächsten Treffer oder −1. */
  cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far = Infinity): number {
    const { box, link, tri, stack, entry } = this;
    const ix = 1 / dx;
    const iy = 1 / dy;
    const iz = 1 / dz;
    let best = far;
    let hit = false;
    let top = 0;
    stack[top] = 0;
    entry[top++] = 0;
    while (top) {
      const node = stack[--top]!;
      if (entry[top]! > best) continue;
      const first = link[node * 2]!;
      const count = link[node * 2 + 1]!;
      if (count >= 0) {
        for (let j = first; j < first + count; j++) {
          const o = j * 9;
          const ux = tri[o + 3]!;
          const uy = tri[o + 4]!;
          const uz = tri[o + 5]!;
          const vx = tri[o + 6]!;
          const vy = tri[o + 7]!;
          const vz = tri[o + 8]!;
          const px = dy * vz - dz * vy;
          const py = dz * vx - dx * vz;
          const pz = dx * vy - dy * vx;
          const det = ux * px + uy * py + uz * pz;
          if (det > -1e-14 && det < 1e-14) continue;
          const inv = 1 / det;
          const tx = ox - tri[o]!;
          const ty = oy - tri[o + 1]!;
          const tz = oz - tri[o + 2]!;
          const u = (tx * px + ty * py + tz * pz) * inv;
          if (u < 0 || u > 1) continue;
          const qx = ty * uz - tz * uy;
          const qy = tz * ux - tx * uz;
          const qz = tx * uy - ty * ux;
          const v = (dx * qx + dy * qy + dz * qz) * inv;
          if (v < 0 || u + v > 1) continue;
          const t = (vx * qx + vy * qy + vz * qz) * inv;
          if (t < 0 || t > best) continue;
          best = t;
          hit = true;
          this.facing = -det;
        }
        continue;
      }
      let near = -1;
      let other = -1;
      let nearAt = 0;
      let otherAt = 0;
      for (let child = first; child < first + 2; child++) {
        const b = child * 6;
        // Vorzeichen der Richtung bestimmt, welche Seite zuerst kommt
        const x0 = ((ix < 0 ? box[b + 3]! : box[b]!) - ox) * ix;
        const x1 = ((ix < 0 ? box[b]! : box[b + 3]!) - ox) * ix;
        const y0 = ((iy < 0 ? box[b + 4]! : box[b + 1]!) - oy) * iy;
        const y1 = ((iy < 0 ? box[b + 1]! : box[b + 4]!) - oy) * iy;
        const z0 = ((iz < 0 ? box[b + 5]! : box[b + 2]!) - oz) * iz;
        const z1 = ((iz < 0 ? box[b + 2]! : box[b + 5]!) - oz) * iz;
        const lo = x0 > y0 ? (x0 > z0 ? x0 : z0) : y0 > z0 ? y0 : z0;
        const hi = x1 < y1 ? (x1 < z1 ? x1 : z1) : y1 < z1 ? y1 : z1;
        if (hi < lo || hi < 0 || lo > best) continue;
        if (near < 0) {
          near = child;
          nearAt = lo;
        } else if (lo < nearAt) {
          other = near;
          otherAt = nearAt;
          near = child;
          nearAt = lo;
        } else {
          other = child;
          otherAt = lo;
        }
      }
      if (other >= 0) {
        stack[top] = other;
        entry[top++] = otherAt;
      }
      if (near >= 0) {
        stack[top] = near;
        entry[top++] = nearAt;
      }
    }
    return hit ? best : -1;
  }
}

const BINS = 12;

/** Teilt nach Oberfläche (SAH in Körben) und sortiert `order` um. Liefert die Grenze oder 0, wenn sich Teilen nicht lohnt. */
function split(position: ArrayLike<number>, order: number[], mid: Float64Array, from: number, to: number, cl: number[], ch: number[]): number {
  let [bestCost, axis, plane] = [Infinity, -1, 0];
  for (let k = 0; k < 3; k++) {
    const width = ch[k]! - cl[k]!;
    if (width < 1e-9) continue;
    const count = new Int32Array(BINS);
    const lo = new Float64Array(BINS * 3).fill(Infinity);
    const hi = new Float64Array(BINS * 3).fill(-Infinity);
    for (let j = from; j < to; j++) {
      const i = order[j]!;
      const b = Math.min(BINS - 1, Math.floor(((mid[i * 3 + k]! - cl[k]!) / width) * BINS));
      count[b]!++;
      for (let c = 0; c < 9; c++) {
        const v = position[i * 9 + c]!;
        const q = b * 3 + (c % 3);
        if (v < lo[q]!) lo[q] = v;
        if (v > hi[q]!) hi[q] = v;
      }
    }
    const sweep = (step: 1 | -1): Float64Array => {
      const cost = new Float64Array(BINS);
      const [l, h] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
      let n = 0;
      for (let s = 0; s < BINS; s++) {
        const b = step > 0 ? s : BINS - 1 - s;
        n += count[b]!;
        for (let c = 0; c < 3; c++) {
          l[c] = Math.min(l[c]!, lo[b * 3 + c]!);
          h[c] = Math.max(h[c]!, hi[b * 3 + c]!);
        }
        const [x, y, z] = [h[0]! - l[0]!, h[1]! - l[1]!, h[2]! - l[2]!];
        cost[b] = n ? n * (x * y + y * z + z * x) : 0;
      }
      return cost;
    };
    const [left, right] = [sweep(1), sweep(-1)];
    for (let b = 0; b < BINS - 1; b++) {
      const cost = left[b]! + right[b + 1]!;
      if (left[b]! && right[b + 1]! && cost < bestCost) [bestCost, axis, plane] = [cost, k, cl[k]! + ((b + 1) * width) / BINS];
    }
  }
  if (axis < 0) {
    if (to - from <= 24) return 0;
    return (from + to) >> 1;
  }
  let [i, j] = [from, to - 1];
  while (i <= j) {
    if (mid[order[i]! * 3 + axis]! < plane) i++;
    else {
      [order[i], order[j]] = [order[j]!, order[i]!];
      j--;
    }
  }
  return i === from || i === to ? (from + to) >> 1 : i;
}
