/** Baut Modelle aus Grundkörpern und verschmilzt sie zu einer einzigen Geometrie. */
import * as THREE from 'three';
import { TAU } from '../../core/math';

/** Farben einer Seite: T = Teamfarbe, H = Hülle, D = dunkle Teile. */
export interface Palette {
  T: string;
  H: string;
  D: string;
}

export const PALETTES: [Palette, Palette] = [
  { T: '#1f8fd0', H: '#8d9a94', D: '#5d6a68' },
  { T: '#cf3a2a', H: '#a88a62', D: '#6e5a44' },
];

export interface PartOptions {
  rx?: number;
  ry?: number;
  rz?: number;
  /** Glatte Schattierung statt harter Kanten. */
  smooth?: boolean;
}

interface BoxOptions extends PartOptions {
  /** Verjüngung der Oberseite in x und z, 1 = keine. */
  tx?: number;
  tz?: number;
  /** Verschiebung der Oberseite in z. */
  sz?: number;
}

interface CylinderOptions extends PartOptions {
  segments?: number;
}

export class ModelBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly glow: number[] = [];

  constructor(private readonly palette: Palette) {}

  /** `color`: Farbwert oder Palettenschlüssel (T, H, D). Mit * davor leuchtet die Fläche. */
  add(source: THREE.BufferGeometry, x: number, y: number, z: number, color: string, o: PartOptions = {}): this {
    const g = source.index ? source.toNonIndexed() : source;
    const rotation = new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(rotation).setPosition(x, y, z));
    if (!o.smooth) g.computeVertexNormals();
    const glows = color.startsWith('*');
    const key = glows ? color.slice(1) : color;
    const c = new THREE.Color(this.palette[key as keyof Palette] ?? key);
    const position = g.getAttribute('position');
    const normal = g.getAttribute('normal');
    for (let i = 0; i < position.count; i++) {
      this.positions.push(position.getX(i), position.getY(i), position.getZ(i));
      this.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      this.colors.push(c.r, c.g, c.b);
      this.glow.push(glows ? 1 : 0);
    }
    return this;
  }

  /** Quader mit leicht verjüngter Oberseite. y ist die Unterkante. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: string, o: BoxOptions = {}): this {
    const g = new THREE.BoxGeometry(w, h, d);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) <= 0) continue;
      p.setX(i, p.getX(i) * (o.tx ?? 0.94));
      p.setZ(i, p.getZ(i) * (o.tz ?? 0.94) + (o.sz ?? 0));
    }
    return this.add(g, x, y + h / 2, z, color, o);
  }

  /** Zylinder, y ist die Mitte. */
  cylinder(
    top: number,
    bottom: number,
    h: number,
    x: number,
    y: number,
    z: number,
    color: string,
    o: CylinderOptions = {},
  ): this {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, o.segments ?? 12), x, y, z, color, {
      smooth: true,
      ...o,
    });
  }

  sphere(r: number, x: number, y: number, z: number, color: string, half = false): this {
    const g = new THREE.SphereGeometry(r, 12, 8, 0, TAU, 0, half ? Math.PI / 2 : Math.PI);
    return this.add(g, x, y, z, color, { smooth: true });
  }

  build(glowEverywhere?: { share: number; value: number }): THREE.BufferGeometry {
    if (glowEverywhere) {
      for (let i = 0; i < this.glow.length * glowEverywhere.share; i++) this.glow[i] = glowEverywhere.value;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    g.setAttribute('glow', new THREE.Float32BufferAttribute(this.glow, 1));
    g.computeBoundingSphere();
    return g;
  }
}

/** Gemeinsame Farben. */
export const DARK = '#25292b';
export const STEEL = '#3b4144';
export const LIGHT_METAL = '#b9b3a2';
export const CONCRETE = '#c9bfa9';
export const WINDOW = '*#ffd58a';
export const GLASS = '#1b3f4c';
export const SIGNAL = '#e8b53a';
