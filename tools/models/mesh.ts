/**
 * Werkzeugkasten für die Modelle: Grundformen mit gefasten Kanten und Zusatzwerte je Eckpunkt
 * für die Shader. Die Oberfläche (Farbe, Relief, Schatten) entsteht danach in `surface.ts`. Läuft nur beim Erzeugen der GLB-Dateien, nicht im Spiel.
 */
import * as THREE from 'three';

export type P2 = readonly [number, number];
export type P3 = readonly [number, number, number];

/** Farbe: T = Teamfarbe, H = Hauptanstrich der Seite, D = dunkler Anstrich, sonst ein fester Farbwert. */
export type Paint = 'T' | 'H' | 'D' | (string & {});

/** Werkstoff, bestimmt Rauheit, Metall, Relief und Abnutzung. */
export type Kind =
  | 'lack' | 'metall' | 'gummi' | 'beton' | 'glas' | 'stoff' | 'leder' | 'haut' | 'holz' | 'blech' | 'erde' | 'licht';

export interface Placement {
  at?: P3;
  /** Drehung in Bogenmaß, Reihenfolge XYZ. */
  rot?: P3;
  scale?: number;
}

interface Corner {
  p: THREE.Vector3;
  n: THREE.Vector3;
}

export interface Vertex {
  p: THREE.Vector3;
  n: THREE.Vector3;
  paint: Paint;
  kind: Kind;
  shade: number;
  glow: number;
  joints: P2;
  weight: number;
  /** Freie Werte für den Shader, je Modell anders belegt. */
  a: number[];
  b: number[];
  /** Laufende Nummer der Form, zu der der Punkt gehört, und ob sie erst ganz am Ende des Baus dazukommt. */
  piece: number;
  late: boolean;
}

export class Mesh {
  readonly v: Vertex[] = [];
  /** Einstellungen für die folgenden Formen. */
  paint: Paint = '#ffffff';
  kind: Kind = 'lack';
  glow = 0;
  shade = 1;
  a: number[] = [];
  b: number[] = [];
  bone = 0;
  /** Für Kleinkram, der beim Bauen zuletzt aufgestellt wird: Kisten, Sandsäcke, Fahnen. */
  late = false;
  /** Hier weht im Spiel die Flagge des Landes: oberes Ende des Masts. Der Stoff gehört nicht zum Modell. */
  flag: P3 | null = null;
  private piece = 0;
  /** Weiche Übergänge an Gelenken: liefert Knochen und Gewicht für einen Punkt. */
  skin: ((p: THREE.Vector3) => { joints: P2; weight: number }) | null = null;
  /** Zieht alles in Längsrichtung auseinander. Kästen und Rümpfe werden länger, runde Teile wandern nur mit und bleiben rund. */
  long = 1;
  private round = false;
  /** Teile, die sich im Spiel für sich drehen (Heckrotor, Schiffsradar). `build.ts` macht daraus eigene Teile des Modells. */
  readonly turning: { name: string; mesh: Mesh; at: P3 }[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  /** Eckpunkt -> gleicher Eckpunkt eines früheren, baugleichen Teils, der dieselbe Textur benutzt. */
  readonly sameAs = new Map<number, number>();
  private readonly shared = new Map<string, number>();
  /** Sparsam: Ähnliche Stäbe (Ziegelbahnen, Rippen, Sprossen) teilen sich von selbst eine Textur, damit Wände mehr Platz bekommen. */
  thrifty = false;

  /** Baugleiche Teile (Räder, Kettenglieder) teilen sich den Platz in der Textur. */
  share(key: string, draw: () => void): this {
    const start = this.v.length;
    draw();
    const first = this.shared.get(key);
    if (first === undefined) this.shared.set(key, start);
    else for (let i = start; i < this.v.length; i++) this.sameAs.set(i, first + i - start);
    return this;
  }

  set(o: Partial<Pick<Mesh, 'paint' | 'kind' | 'glow' | 'shade' | 'a' | 'b' | 'bone' | 'skin' | 'late'>>): this {
    Object.assign(this, o);
    return this;
  }

  /** Werkstoff und Farbe für die folgenden Formen. */
  use(kind: Kind, paint: Paint, shade = 1, glow = 0): this {
    return this.set({ kind, paint, shade, glow });
  }

  /** Alles in `draw` wird gemeinsam verschoben und gedreht. */
  group(o: Placement, draw: () => void): this {
    this.stack.push(this.stack.at(-1)!.clone().multiply(matrixOf(o)));
    draw();
    this.stack.pop();
    return this;
  }

  /** Drehteil mit der Achse durch `at`, `draw` zeichnet es um den Nullpunkt. */
  apart(name: string, at: P3, draw: (part: Mesh) => void): this {
    const mesh = new Mesh();
    draw(mesh);
    const p = new THREE.Vector3(...at).applyMatrix4(this.stack.at(-1)!);
    const count = this.turning.filter((t) => t.name.startsWith(name)).length;
    this.turning.push({ name: count ? `${name}${count + 1}` : name, mesh, at: [p.x, p.y, p.z * this.long] });
    return this;
  }

  /** Heckrotor: Blätter um eine Achse quer zum Rumpf. */
  tailRotor(at: P3, angles: readonly number[], length: number, width: number, paint: Paint): this {
    return this.apart('heck', at, (r) => {
      for (const a of angles) r.use('metall', paint).box(0.033, length, width, { rot: [a, 0, 0], bevel: 0 });
    });
  }

  private triangles(corners: Corner[], o: Placement): void {
    const m = this.stack.at(-1)!.clone().multiply(matrixOf(o));
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(m);
    const centre = m.elements[14]!;
    for (const { p, n } of corners) {
      const q = p.clone().applyMatrix4(m);
      if (this.long !== 1) q.z = this.round ? q.z + centre * (this.long - 1) : q.z * this.long;
      if (!Number.isFinite(q.x + q.y + q.z)) throw new Error('Ungültiger Eckpunkt');
      const bind = this.skin?.(q) ?? { joints: [this.bone, this.bone] as const, weight: 1 };
      this.v.push({
        p: q, n: n.clone().applyMatrix3(normalMatrix).normalize(),
        paint: this.paint, kind: this.kind, shade: this.shade, glow: this.glow, ...bind, a: [...this.a], b: [...this.b], piece: this.piece, late: this.late,
      });
    }
  }

  /** Flache Fläche durch beliebig viele Punkte, Außenseite weg von `inner`. */
  private face(points: THREE.Vector3[], inner: THREE.Vector3, o: Placement): void {
    const [a, b, c] = points as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const n = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a));
    if (n.lengthSq() < 1e-12) return;
    n.normalize();
    const list = n.dot(a.clone().sub(inner)) < 0 ? [...points].reverse() : points;
    if (list !== points) n.negate();
    const out: Corner[] = [];
    for (let i = 2; i < list.length; i++) out.push({ p: list[0]!, n }, { p: list[i - 1]!, n }, { p: list[i]!, n });
    this.triangles(out, o);
  }

  /** Quader. `at` ist die Mitte der Unterseite. `top` verjüngt die Oberseite, `shift` verschiebt sie. */
  box(w: number, h: number, d: number, o: Placement & { bevel?: number; top?: P2; shift?: P2 } = {}): this {
    this.piece++;
    this.round = false;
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
        this.face([corner(-1, s, t)[1], corner(1, s, t)[1], corner(1, s, t)[2], corner(-1, s, t)[2]], inner, o);
        this.face([corner(s, -1, t)[0], corner(s, 1, t)[0], corner(s, 1, t)[2], corner(s, -1, t)[2]], inner, o);
        this.face([corner(s, t, -1)[0], corner(s, t, 1)[0], corner(s, t, 1)[1], corner(s, t, -1)[1]], inner, o);
        for (const u of S) this.face([...corner(s, t, u)], inner, o);
      }
    }
    return this;
  }

  /**
   * Körper zwischen zwei waagerechten Vielecken mit gleich vielen Punkten (x, z), konvex.
   * `y0`, `y1` sind die Höhen, eine Zahl je Punkt ist für schräge Decks erlaubt.
   */
  loft(bottom: P2[], y0: number | number[], top: P2[], y1: number | number[], o: Placement & { bevel?: number } = {}): this {
    this.piece++;
    this.round = false;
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
      this.face([rim[i]!, rim[j]!, deck[j]!, deck[i]!], inner, o);
    }
    this.face(deck, inner, o);
    this.face(lo, inner, o);
    return this;
  }

  /** Rotationskörper um y. `profile`: (Radius, Höhe) von unten nach oben. */
  lathe(profile: P2[], segments: number, o: Placement & { smooth?: boolean; joined?: boolean; stretch?: boolean } = {}): this {
    if (!o.joined) this.piece++;
    this.round = !o.stretch;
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
        this.triangles(quad, o);
      }
    }
    return this;
  }

  /**
   * Weicher Schlauch durch elliptische Ringe: Mitte (x, y, z) und Radien quer und längs.
   * `boxy` über 2 macht den Querschnitt eckiger.
   */
  tube(rings: [x: number, y: number, z: number, rx: number, rz: number][], segments: number, o: Placement & { boxy?: number; open?: boolean } = {}): this {
    this.piece++;
    this.round = false;
    const e = 2 / (o.boxy ?? 2);
    const point = (k: number, i: number): THREE.Vector3 => {
      const [x, y, z, rx, rz] = rings[k]!;
      const a = (i / segments) * Math.PI * 2;
      const [s, c] = [Math.sin(a), Math.cos(a)];
      return new THREE.Vector3(x + Math.sign(s) * Math.abs(s) ** e * rx, y, z + Math.sign(c) * Math.abs(c) ** e * rz);
    };
    const normal = (k: number, i: number): THREE.Vector3 => {
      const around = point(k, i + 1).sub(point(k, i - 1));
      const along = point(Math.min(rings.length - 1, k + 1), i).sub(point(Math.max(0, k - 1), i));
      return new THREE.Vector3().crossVectors(around, along).normalize();
    };
    for (let k = 1; k < rings.length; k++) {
      for (let i = 0; i < segments; i++) {
        const c = (r: number, j: number): Corner => ({ p: point(r, j), n: normal(r, j) });
        this.triangles([c(k - 1, i), c(k - 1, i + 1), c(k, i + 1), c(k - 1, i), c(k, i + 1), c(k, i)], o);
      }
    }
    if (o.open) return this;
    for (const [k, up] of [[0, -1], [rings.length - 1, 1]] as const) {
      const [x, y, z] = rings[k]!;
      const n = new THREE.Vector3(0, up, 0);
      const middle: Corner = { p: new THREE.Vector3(x, y, z), n };
      for (let i = 0; i < segments; i++) {
        const [a, b]: Corner[] = [{ p: point(k, i), n }, { p: point(k, i + 1), n }] as [Corner, Corner];
        this.triangles(up > 0 ? [middle, a!, b!] : [middle, b!, a!], o);
      }
    }
    return this;
  }

  /** Zylinder mit Deckeln und kleinen Fasen. `at` ist die Mitte der Unterseite, die Achse zeigt nach y. */
  cylinder(r0: number, r1: number, h: number, segments: number, o: Placement & { bevel?: number } = {}): this {
    const b = Math.min(o.bevel ?? Math.min(r0, r1, h) * 0.18, h * 0.45);
    this.lathe([[r0, b], [r1, h - b]], segments, o);
    if (b > 0.004) {
      this.lathe([[Math.max(0, r0 - b), 0], [r0, b]], segments, { ...o, joined: true });
      this.lathe([[r1, h - b], [Math.max(0, r1 - b), h]], segments, { ...o, joined: true });
    }
    this.lathe([[0, 0], [Math.max(0, r0 - b), 0]], segments, { ...o, smooth: false, joined: true });
    this.lathe([[Math.max(0, r1 - b), h], [0, h]], segments, { ...o, smooth: false, joined: true });
    return this;
  }

  /** Stange zwischen zwei Punkten. */
  rod(from: P3, to: P3, r: number, segments = 5): this {
    const a = new THREE.Vector3(...from);
    const d = new THREE.Vector3(...to).sub(a);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    const e = new THREE.Euler().setFromQuaternion(q);
    const draw = (): this => this.lathe([[r, 0], [r, d.length()]], segments, { at: from, rot: [e.x, e.y, e.z], stretch: true });
    return this.thrifty ? this.share(`stab ${this.kind} ${this.paint} ${this.shade} ${r} ${segments} ${Math.round(d.length() * 2)}`, draw) : draw();
  }
}

export function matrixOf(o: Placement): THREE.Matrix4 {
  const [x, y, z] = o.rot ?? [0, 0, 0];
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z)).scale(new THREE.Vector3().setScalar(o.scale ?? 1)).setPosition(...(o.at ?? ([0, 0, 0] as const)));
}
