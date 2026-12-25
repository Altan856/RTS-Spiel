/**
 * Werkzeugkasten für die Modelle: Grundformen mit gefasten Kanten, Verdeckungsschatten und
 * Zusatzwerte je Eckpunkt für die Shader. Läuft nur beim Erzeugen der GLB-Dateien, nicht im Spiel.
 */
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

export type P2 = readonly [number, number];
export type P3 = readonly [number, number, number];

/** Farbplätze, die erst im Spiel mit den Farben der Seite gefüllt werden. */
export type Paint = 'T' | 'H' | 'D' | (string & {});
const PALETTE_INDEX: Record<string, number> = { T: 1, H: 2, D: 3 };

export interface Placement {
  at?: P3;
  /** Drehung in Bogenmaß, Reihenfolge XYZ. */
  rot?: P3;
}

interface Corner {
  p: THREE.Vector3;
  n: THREE.Vector3;
}

export interface Vertex {
  p: THREE.Vector3;
  n: THREE.Vector3;
  /** Lineare Farbe, bei Palettenfarben nur ein Helligkeitsfaktor. */
  c: THREE.Color;
  palette: number;
  glow: number;
  dust: number;
  joints: P2;
  weight: number;
  /** Freie Werte für den Shader, je Modell anders belegt. */
  a: number[];
  b: number[];
}

const srgb = (hex: string): THREE.Color => new THREE.Color(hex);

export class Mesh {
  readonly v: Vertex[] = [];
  /** Einstellungen für die folgenden Formen. */
  paint: Paint = '#ffffff';
  glow = 0;
  shade = 1;
  a: number[] = [];
  b: number[] = [];
  bone = 0;
  /** Weiche Übergänge an Gelenken: liefert Knochen und Gewicht für einen Punkt. */
  skin: ((p: THREE.Vector3) => { joints: P2; weight: number }) | null = null;
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];

  set(o: Partial<Pick<Mesh, 'paint' | 'glow' | 'shade' | 'a' | 'b' | 'bone' | 'skin'>>): this {
    Object.assign(this, o);
    return this;
  }

  /** Alles in `draw` wird gemeinsam verschoben und gedreht. */
  group(o: Placement, draw: () => void): this {
    this.stack.push(this.stack.at(-1)!.clone().multiply(matrixOf(o)));
    draw();
    this.stack.pop();
    return this;
  }

  /** Dreiecke anfügen. `light` hellt Fasen auf, das wirkt wie abgenutzte Kanten. */
  private triangles(corners: Corner[], o: Placement, light = 1): void {
    const m = this.stack.at(-1)!.clone().multiply(matrixOf(o));
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(m);
    const palette = PALETTE_INDEX[this.paint] ?? 0;
    for (const { p, n } of corners) {
      const c = palette ? new THREE.Color(1, 1, 1) : srgb(this.paint);
      const q = p.clone().applyMatrix4(m);
      if (!Number.isFinite(q.x + q.y + q.z)) throw new Error('Ungültiger Eckpunkt');
      const bind = this.skin?.(q) ?? { joints: [this.bone, this.bone] as const, weight: 1 };
      this.v.push({
        p: q, n: n.clone().applyMatrix3(normalMatrix).normalize(), c: c.multiplyScalar(this.shade * light),
        palette, glow: this.glow, dust: 0, ...bind, a: [...this.a], b: [...this.b],
      });
    }
  }

  /** Flache Fläche durch beliebig viele Punkte, Außenseite weg von `inner`. */
  private face(points: THREE.Vector3[], inner: THREE.Vector3, o: Placement, light = 1): void {
    const [a, b, c] = points as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const n = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a));
    if (n.lengthSq() < 1e-12) return;
    n.normalize();
    const list = n.dot(a.clone().sub(inner)) < 0 ? [...points].reverse() : points;
    if (list !== points) n.negate();
    const out: Corner[] = [];
    for (let i = 2; i < list.length; i++) out.push({ p: list[0]!, n }, { p: list[i - 1]!, n }, { p: list[i]!, n });
    this.triangles(out, o, light);
  }

  /** Quader. `at` ist die Mitte der Unterseite. `top` verjüngt die Oberseite, `shift` verschiebt sie. */
  box(w: number, h: number, d: number, o: Placement & { bevel?: number; top?: P2; shift?: P2 } = {}): this {
    const bevel = Math.min(o.bevel ?? Math.min(w, h, d) * 0.16, Math.min(w, h, d) * 0.45);
    const [tx, tz] = o.top ?? [1, 1];
    const [sx, sz] = o.shift ?? [0, 0];
    const warp = (x: number, y: number, z: number): THREE.Vector3 => {
      const k = (y + 1) / 2;
      const X = (x * w) / 2;
      const Z = (z * d) / 2;
      return new THREE.Vector3(X * (1 + (tx - 1) * k) + sx * k, k * h, Z * (1 + (tz - 1) * k) + sz * k);
    };
    const inner = warp(0, 0, 0);
    const [bx, by, bz] = [(2 * bevel) / w, (2 * bevel) / h, (2 * bevel) / d];
    const corner = (x: number, y: number, z: number): [THREE.Vector3, THREE.Vector3, THREE.Vector3] => [
      warp(x, y * (1 - by), z * (1 - bz)),
      warp(x * (1 - bx), y, z * (1 - bz)),
      warp(x * (1 - bx), y * (1 - by), z),
    ];
    const S = [-1, 1] as const;
    for (const s of S) {
      this.face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => corner(s, u!, v!)[0]), inner, o);
      this.face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => corner(u!, s, v!)[1]), inner, o);
      this.face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => corner(u!, v!, s)[2]), inner, o);
    }
    if (bevel < 0.012) return this;
    for (const s of S) {
      for (const t of S) {
        // Kanten entlang x, y und z
        this.face([corner(-1, s, t)[1], corner(1, s, t)[1], corner(1, s, t)[2], corner(-1, s, t)[2]], inner, o, EDGE);
        this.face([corner(s, -1, t)[0], corner(s, 1, t)[0], corner(s, 1, t)[2], corner(s, -1, t)[2]], inner, o, EDGE);
        this.face([corner(s, t, -1)[0], corner(s, t, 1)[0], corner(s, t, 1)[1], corner(s, t, -1)[1]], inner, o, EDGE);
        for (const u of S) this.face([...corner(s, t, u)], inner, o, EDGE);
      }
    }
    return this;
  }

  /**
   * Körper zwischen zwei waagerechten Vielecken mit gleich vielen Punkten (x, z), konvex.
   * `y0`, `y1` sind die Höhen, eine Zahl je Punkt ist für schräge Decks erlaubt.
   */
  loft(bottom: P2[], y0: number | number[], top: P2[], y1: number | number[], o: Placement & { bevel?: number } = {}): this {
    const yOf = (y: number | number[], i: number): number => (typeof y === 'number' ? y : y[i]!);
    const lo = bottom.map(([x, z], i) => new THREE.Vector3(x, yOf(y0, i), z));
    const hi = top.map(([x, z], i) => new THREE.Vector3(x, yOf(y1, i), z));
    const inner = [...lo, ...hi].reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(lo.length * 2);
    const bevel = o.bevel ?? 0.05;
    const mid = hi.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(hi.length);
    // Deck etwas kleiner, dazwischen eine umlaufende Fase.
    const deck = hi.map((p) => p.clone().lerp(mid, Math.min(0.4, (bevel * 1.4) / p.distanceTo(mid))));
    const rim = hi.map((p, i) => p.clone().lerp(lo[i]!, Math.min(0.4, bevel / Math.max(0.01, p.distanceTo(lo[i]!)))));
    const n = lo.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.face([lo[i]!, lo[j]!, rim[j]!, rim[i]!], inner, o);
      this.face([rim[i]!, rim[j]!, deck[j]!, deck[i]!], inner, o, EDGE);
    }
    this.face(deck, inner, o);
    this.face(lo, inner, o);
    return this;
  }

  /** Rotationskörper um y. `profile`: (Radius, Höhe) von unten nach oben. */
  lathe(profile: P2[], segments: number, o: Placement & { smooth?: boolean; light?: number } = {}): this {
    const ring = (r: number, y: number, i: number): THREE.Vector3 => {
      const a = (i / segments) * Math.PI * 2;
      return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
    };
    for (let k = 1; k < profile.length; k++) {
      const [r0, y0] = profile[k - 1]!;
      const [r1, y1] = profile[k]!;
      const slope = new THREE.Vector2(y1 - y0, r0 - r1).normalize();
      for (let i = 0; i < segments; i++) {
        const normal = (j: number): THREE.Vector3 => {
          const a = ((o.smooth === false ? i + 0.5 : j) / segments) * Math.PI * 2;
          return new THREE.Vector3(Math.sin(a) * slope.x, slope.y, Math.cos(a) * slope.x);
        };
        const [a, b, c, d] = [ring(r0, y0, i), ring(r0, y0, i + 1), ring(r1, y1, i + 1), ring(r1, y1, i)];
        const [na, nb] = [normal(i), normal(i + 1)];
        const quad: Corner[] = [];
        if (r0 > 1e-5) quad.push({ p: a, n: na }, { p: b, n: nb }, { p: c, n: nb });
        if (r1 > 1e-5) quad.push({ p: a, n: na }, { p: c, n: nb }, { p: d, n: na });
        this.triangles(quad, o, o.light ?? 1);
      }
    }
    return this;
  }

  /** Zylinder mit Deckeln und kleinen Fasen. `at` ist die Mitte der Unterseite, die Achse zeigt nach y. */
  cylinder(r0: number, r1: number, h: number, segments: number, o: Placement & { bevel?: number } = {}): this {
    const b = Math.min(o.bevel ?? Math.min(r0, r1, h) * 0.18, h * 0.45);
    this.lathe([[r0, b], [r1, h - b]], segments, o);
    if (b > 0.004) {
      this.lathe([[Math.max(0, r0 - b), 0], [r0, b]], segments, { ...o, light: EDGE });
      this.lathe([[r1, h - b], [Math.max(0, r1 - b), h]], segments, { ...o, light: EDGE });
    }
    this.lathe([[0, 0], [Math.max(0, r0 - b), 0]], segments, { ...o, smooth: false });
    this.lathe([[Math.max(0, r1 - b), h], [0, h]], segments, { ...o, smooth: false });
    return this;
  }

  /** Stange zwischen zwei Punkten. */
  rod(from: P3, to: P3, r: number, segments = 5): this {
    const a = new THREE.Vector3(...from);
    const d = new THREE.Vector3(...to).sub(a);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    const e = new THREE.Euler().setFromQuaternion(q);
    return this.lathe([[r, 0], [r, d.length()]], segments, { at: from, rot: [e.x, e.y, e.z] });
  }

  /** Große Flächen teilen, damit Schatten und Schmutz darauf weich verlaufen können. */
  subdivide(maxEdge: number): this {
    const queue = this.v.splice(0);
    while (queue.length) {
      const [a, b, c] = queue.splice(-3) as [Vertex, Vertex, Vertex];
      const edges = [[a, b, c], [b, c, a], [c, a, b]] as [Vertex, Vertex, Vertex][];
      const longest = edges.reduce((x, y) => (y[0].p.distanceTo(y[1].p) > x[0].p.distanceTo(x[1].p) ? y : x));
      if (longest[0].p.distanceTo(longest[1].p) <= maxEdge) {
        this.v.push(a, b, c);
        continue;
      }
      const [p, q, r] = longest;
      const m: Vertex = {
        ...p, p: p.p.clone().lerp(q.p, 0.5), n: p.n.clone().add(q.n).normalize(), c: p.c.clone().lerp(q.c, 0.5),
      };
      queue.push(p, m, r, m, q, r);
    }
    return this;
  }

  /** Staub nach Höhe: unten viel, oben nichts. */
  dusty(from: number, to: number, amount: number): this {
    for (const v of this.v) {
      const k = Math.min(1, Math.max(0, (to - v.p.y) / (to - from)));
      const noise = 0.75 + 0.5 * Math.abs(Math.sin(v.p.x * 7.3 + v.p.z * 5.1 + v.p.y * 9.7));
      v.dust = Math.min(1, Math.max(v.dust, k * amount * noise));
    }
    return this;
  }
}

const EDGE = 1.28;

export function matrixOf(o: Placement): THREE.Matrix4 {
  const [x, y, z] = o.rot ?? [0, 0, 0];
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z)).setPosition(...(o.at ?? ([0, 0, 0] as const)));
}

/**
 * Verdunkelt Ecken und Unterseiten: Von jedem Punkt gehen Strahlen aus, blockierte machen ihn dunkler.
 * `blockers` sind alle Teile, die dabei im Weg stehen können.
 */
export function bakeOcclusion(targets: Mesh[], blockers: Mesh[], o: { reach: number; strength: number; ground?: boolean }): void {
  const position = blockers.flatMap((m) => m.v.flatMap((v) => v.p.toArray()));
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  const bvh = new MeshBVH(geometry);
  const rays: THREE.Vector3[] = [];
  const COUNT = 56;
  for (let i = 0; i < COUNT; i++) {
    // Gleichmäßig verteilte Richtungen der oberen Halbkugel, nach Kosinus gewichtet
    const r = Math.sqrt((i + 0.5) / COUNT);
    const a = i * 2.399963;
    rays.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - r * r)));
  }
  const ray = new THREE.Ray();
  const q = new THREE.Quaternion();
  const cache = new Map<string, number>();
  for (const mesh of targets) {
    for (const v of mesh.v) {
      const key = [...v.p.toArray(), ...v.n.toArray()].map((x) => x.toFixed(3)).join();
      let light = cache.get(key);
      if (light === undefined) {
        q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), v.n);
        ray.origin.copy(v.p).addScaledVector(v.n, 0.015);
        let blocked = 0;
        for (const d of rays) {
          ray.direction.copy(d).applyQuaternion(q);
          const hit = bvh.raycastFirst(ray, THREE.DoubleSide);
          let distance = hit ? hit.distance : Infinity;
          if (o.ground && ray.direction.y < 0) distance = Math.min(distance, -ray.origin.y / ray.direction.y);
          if (distance < o.reach) blocked += 1 - distance / o.reach;
        }
        light = 1 - o.strength * (blocked / COUNT);
        cache.set(key, light);
      }
      v.c.multiplyScalar(light);
    }
  }
}
