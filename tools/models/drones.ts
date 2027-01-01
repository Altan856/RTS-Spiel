/**
 * Aufklärungsdrohnen: jedes Land mit eigener Bauform, frei nach dem, was dort wirklich fliegt.
 * Gemeinsam sind Kamerakugel, Antennenbuckel und Teamstreifen. Die Propeller sind eigene Teile und drehen sich im Spiel.
 */
import type { Look } from '../../src/data/construction.ts';
import { DARK, FORWARD, STEEL } from './armour.ts';
import type { Part } from './glb.ts';
import type { Style } from './late.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import type { Decal } from './surface.ts';
import { number, vehicleSurface } from './vehicles.ts';

const { PI } = Math;
const SIDES = [-1, 1] as const;
const along = { rot: FORWARD };

type Ring = [z: number, y: number, rx: number, ry: number];
interface Drone {
  paint: string;
  dark: string;
  /** Rumpf aus Ringen und der Satellitenbuckel über der Nase. */
  body: Ring[];
  boxy?: number;
  dome?: [z: number, y: number, r: number];
  build(m: Mesh, d: Drone): void;
  /** Propeller: Lage, Länge der Blätter, Anzahl, zeigt nach vorn oder hinten. */
  props?: { at: P3; blade: number; count: number; pusher: boolean }[];
  eye: P3;
  stripes: [P3, [number, number]][];
}

/** Flügel von (x0, z0) nach (x1, z1). z ist die Vorderkante, c die Tiefe. */
function wing(m: Mesh, s: number, x0: number, z0: number, c0: number, x1: number, z1: number, c1: number, y0: number, y1: number, h = 0.075): void {
  const low: P2[] = [[s * x0, z0 - c0], [s * x0, z0], [s * x1, z1], [s * x1, z1 - c1]];
  const ring = s > 0 ? low : [...low].reverse();
  const y = (a: number, b: number): number[] => ring.map(([x]) => (Math.abs(x) > (x0 + x1) / 2 ? b : a));
  m.loft(ring, y(y0, y1), ring, y(y0 + h, y1 + h * 0.5), { bevel: 0.01 });
}
/** Seitenflosse mit Neigung nach außen. */
const fin = (m: Mesh, x: number, y: number, z: number, h: number, c: number, lean = 0): void => {
  m.box(0.05, h, c, { at: [x, y, z], rot: [0, 0, -lean], top: [0.6, 0.6], shift: [0, -c * 0.3], bevel: 0.012 });
};
const lights = (m: Mesh, x: number, y: number, z: number): void => {
  for (const s of SIDES) m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 1).box(0.05, 0.05, 0.1, { at: [s * x, y, z], bevel: 0 }).set({ glow: 0 });
};
const legs = (m: Mesh, nose: number, main: number, x: number, y: number): void => {
  for (const [px, z] of [[0, nose], [x, main], [-x, main]] as const) m.use('metall', DARK).rod([px * 0.4, y, z], [px, y - 0.34, z], 0.028, 5).cylinder(0.1, 0.1, 0.06, 12, { at: [px - 0.03, y - 0.36, z], rot: [0, 0, -PI / 2] });
};
const pod = (m: Mesh, d: Drone, x: number, y: number, z0: number, z1: number, r: number): void => {
  m.use('lack', d.dark).tube([[x, z0, -y, r * 0.5, r * 0.5], [x, z0 + (z1 - z0) * 0.25, -y, r, r], [x, z0 + (z1 - z0) * 0.75, -y, r, r], [x, z1, -y, r * 0.55, r * 0.55]], 14, along);
};
const slim: Ring[] = [[-1.7, 0, 0.12, 0.13], [-0.9, 0, 0.24, 0.24], [0.6, 0, 0.26, 0.26], [1.4, 0.03, 0.28, 0.32], [1.95, -0.02, 0.18, 0.2], [2.2, -0.08, 0.03, 0.03]];

const DRONES: Partial<Record<Look, Drone>> = {
  // Buckelnase, sehr lange schmale Flügel, V-Leitwerk und Kielflosse, Propeller am Heck
  usa: {
    paint: '#b9c0c2', dark: '#8c9598', body: slim, dome: [1.25, 0.2, 0.27], eye: [0, -0.36, 1.45],
    props: [{ at: [0, 0, -1.82], blade: 0.72, count: 3, pusher: true }],
    stripes: [[[2.2, 0.12, 0.05], [0.24, 0.36]], [[-2.2, 0.12, 0.05], [0.24, 0.36]]],
    build(m) {
      for (const s of SIDES) {
        wing(m, s, 0.18, 0.35, 0.62, 3.3, 0.12, 0.3, 0.02, 0.08);
        fin(m, s * 0.16, 0.05, -1.45, 0.95, 0.42, s * 0.85);
      }
      m.box(0.05, 0.42, 0.4, { at: [0, -0.5, -1.45], bevel: 0.012 });
      lights(m, 3.3, 0.08, 0);
      legs(m, 1.2, -0.45, 0.6, -0.2);
    },
  },
  // Zwei Flügelpaare, die außen zusammenlaufen, dazu ein Strahltriebwerk auf dem Rücken
  china: {
    paint: '#aeb8bd', dark: '#76838a', eye: [0, -0.32, 1.5],
    body: [[-2.1, 0.02, 0.14, 0.14], [-1.2, 0.02, 0.27, 0.26], [0.8, 0, 0.29, 0.28], [1.6, 0.02, 0.27, 0.3], [2.3, -0.04, 0.15, 0.16], [2.6, -0.08, 0.02, 0.02]], dome: [1.5, 0.17, 0.25],
    stripes: [[[1.5, 0.16, 0.12], [0.24, 0.4]], [[-1.5, 0.16, 0.12], [0.24, 0.4]]],
    build(m, d) {
      for (const s of SIDES) {
        wing(m, s, 0.2, 0.95, 0.6, 2.5, -0.55, 0.32, -0.02, 0.2);
        wing(m, s, 0.12, -1.75, 0.42, 1.9, -0.55, 0.32, 0.75, 0.24);
        wing(m, s, 2.4, -0.5, 0.34, 3.0, -0.72, 0.2, 0.2, 0.26);
      }
      m.use('lack', d.paint).box(0.07, 0.72, 0.6, { at: [0, 0.18, -1.85], top: [0.8, 0.75], bevel: 0.015 });
      m.use('lack', d.dark).tube([[0, -1.75, -0.4, 0.14, 0.13], [0, -1.0, -0.42, 0.2, 0.19], [0, -0.35, -0.4, 0.17, 0.15]], 14, along);
      m.use('metall', '#0c0d0e').cylinder(0.14, 0.14, 0.02, 14, { at: [0, 0.4, -0.35], ...along, bevel: 0 });
      lights(m, 3.0, 0.27, -0.8);
      legs(m, 1.4, -0.5, 0.5, -0.22);
    },
  },
  // Gerader Schulterflügel, Propeller vorn, klassisches Leitwerk am schlanken Heck
  russland: {
    paint: '#c3c6bd', dark: '#7f857c', eye: [0, -0.34, 0.55], boxy: 3.2,
    body: [[-2.3, 0.05, 0.06, 0.07], [-1.2, 0.03, 0.1, 0.11], [-0.7, 0, 0.24, 0.24], [0.9, 0, 0.26, 0.26], [1.45, 0, 0.2, 0.2], [1.6, 0, 0.15, 0.15]],
    props: [{ at: [0, 0, 1.72], blade: 0.68, count: 2, pusher: false }],
    stripes: [[[1.9, 0.36, 0.1], [0.26, 0.46]], [[-1.9, 0.36, 0.1], [0.26, 0.46]]],
    build(m, d) {
      for (const s of SIDES) {
        wing(m, s, 0, 0.42, 0.7, 2.7, 0.3, 0.48, 0.24, 0.32);
        m.box(0.05, 0.3, 0.42, { at: [s * 2.7, 0.3, 0.06], rot: [0, 0, -s * 0.25], top: [0.6, 0.6], bevel: 0.01 });
        wing(m, s, 0, -1.85, 0.42, 0.85, -1.95, 0.3, 0.08, 0.08, 0.05);
        m.use('metall', STEEL).rod([s * 0.2, -0.12, 0.2], [s * 1.05, 0.24, 0.15], 0.022, 5).use('lack', d.paint);
      }
      fin(m, 0, 0.08, -2.05, 0.68, 0.46);
      m.use('metall', DARK).cylinder(0.05, 0.05, 0.4, 8, { at: [0.17, 0.12, 0.9], rot: [-0.4, 0, 0] });
      lights(m, 2.72, 0.36, 0.1);
      legs(m, 1.0, -0.4, 0.5, -0.2);
    },
  },
  // Knickflügel mit zwei Propellergondeln, breite Nase, V-Leitwerk
  tuerkei: {
    paint: '#c9cdca', dark: '#98a0a2', eye: [0, -0.42, 1.55], boxy: 2.6, dome: [1.35, 0.24, 0.32],
    body: [[-2.2, 0.08, 0.12, 0.14], [-1.2, 0.04, 0.28, 0.28], [0.6, 0, 0.34, 0.34], [1.5, 0, 0.35, 0.38], [2.15, -0.06, 0.22, 0.24], [2.45, -0.12, 0.03, 0.03]],
    props: SIDES.map((s) => ({ at: [s * 1.05, 0.34, 0.98] as P3, blade: 0.52, count: 4, pusher: false })),
    stripes: [[[2.3, 0.28, 0.12], [0.26, 0.42]], [[-2.3, 0.28, 0.12], [0.26, 0.42]]],
    build(m, d) {
      for (const s of SIDES) {
        wing(m, s, 0.25, 0.5, 0.78, 1.05, 0.45, 0.68, 0.06, 0.34);
        wing(m, s, 1.05, 0.45, 0.68, 3.2, 0.2, 0.34, 0.34, 0.2);
        pod(m, d, s * 1.05, 0.34, -0.55, 0.9, 0.19);
        m.use('lack', d.paint);
        fin(m, s * 0.2, 0.12, -1.95, 1.0, 0.5, s * 0.72);
        m.box(0.05, 0.3, 0.32, { at: [s * 3.2, 0.2, 0.05], top: [0.6, 0.6], bevel: 0.01 });
      }
      lights(m, 3.22, 0.24, 0.05);
      legs(m, 1.4, -0.4, 0.75, -0.28);
    },
  },
  // Dicker Rumpf, zwei Druckpropeller hinter dem Flügel, hohes Kreuzleitwerk
  europa: {
    paint: '#d3d6d2', dark: '#8f989b', eye: [0, -0.46, 1.6], boxy: 2.5, dome: [1.4, 0.26, 0.32],
    body: [[-2.4, 0.18, 0.08, 0.1], [-1.4, 0.08, 0.26, 0.28], [0.4, 0, 0.36, 0.36], [1.5, 0, 0.37, 0.4], [2.2, -0.08, 0.22, 0.24], [2.5, -0.14, 0.03, 0.03]],
    props: SIDES.map((s) => ({ at: [s * 0.95, 0.24, -1.12] as P3, blade: 0.55, count: 5, pusher: true })),
    stripes: [[[2.2, 0.14, 0.02], [0.26, 0.4]], [[-2.2, 0.14, 0.02], [0.26, 0.4]]],
    build(m, d) {
      for (const s of SIDES) {
        wing(m, s, 0.25, 0.42, 0.75, 3.1, 0.08, 0.34, 0.0, 0.1);
        pod(m, d, s * 0.95, 0.24, -1.05, 0.55, 0.2);
        m.use('metall', '#101112').cylinder(0.13, 0.13, 0.02, 12, { at: [s * 0.95, 0.24, 0.55], ...along, bevel: 0 }).use('lack', d.paint);
        wing(m, s, 0, -1.75, 0.46, 1.0, -1.95, 0.3, 0.62, 0.66, 0.05);
      }
      fin(m, 0, 0.2, -2.0, 1.05, 0.62);
      lights(m, 3.12, 0.12, -0.05);
      legs(m, 1.4, -0.35, 0.75, -0.3);
    },
  },
  // Zwei gleich große Flügelpaare hintereinander, Propeller am Heck
  arabien: {
    paint: '#d8cfb4', dark: '#a89a76', eye: [0, -0.34, 1.35],
    body: [[-2.0, 0.04, 0.13, 0.14], [-1.2, 0.02, 0.24, 0.24], [0.8, 0, 0.26, 0.26], [1.6, 0, 0.24, 0.26], [2.2, -0.06, 0.04, 0.04]], dome: [1.2, 0.16, 0.24],
    props: [{ at: [0, 0.04, -2.12], blade: 0.6, count: 3, pusher: true }],
    stripes: [[[1.7, 0.0, 0.78], [0.24, 0.34]], [[-1.7, 0.0, 0.78], [0.24, 0.34]]],
    build(m) {
      for (const s of SIDES) {
        wing(m, s, 0.16, 1.15, 0.5, 2.5, 0.95, 0.3, -0.08, -0.06);
        wing(m, s, 0.16, -0.95, 0.52, 2.8, -1.2, 0.3, 0.16, 0.24);
        fin(m, s * 2.75, 0.22, -1.35, 0.62, 0.36);
      }
      fin(m, 0, -0.62, -1.6, 0.5, 0.42);
      lights(m, 2.82, 0.26, -1.3);
      legs(m, 1.5, -0.5, 0.55, -0.2);
    },
  },
  // Hohes T-Leitwerk, zwei Zugpropeller am langen geraden Flügel
  indien: {
    paint: '#c5cac4', dark: '#8a938c', eye: [0, -0.36, 1.3],
    body: [[-2.4, 0.08, 0.08, 0.1], [-1.2, 0.03, 0.17, 0.18], [-0.4, 0, 0.27, 0.27], [1.0, 0, 0.28, 0.29], [1.7, -0.02, 0.2, 0.22], [2.05, -0.08, 0.03, 0.03]], dome: [0.95, 0.17, 0.25],
    props: SIDES.map((s) => ({ at: [s * 0.95, 0.12, 0.82] as P3, blade: 0.5, count: 3, pusher: false })),
    stripes: [[[2.2, 0.16, 0.12], [0.26, 0.4]], [[-2.2, 0.16, 0.12], [0.26, 0.4]]],
    build(m, d) {
      for (const s of SIDES) {
        wing(m, s, 0.2, 0.42, 0.6, 3.25, 0.24, 0.32, 0.08, 0.14);
        pod(m, d, s * 0.95, 0.12, -0.6, 0.75, 0.16);
        m.use('lack', d.paint);
        wing(m, s, 0, -2.1, 0.42, 1.0, -2.2, 0.28, 0.98, 1.0, 0.05);
      }
      fin(m, 0, 0.1, -2.1, 0.92, 0.6);
      lights(m, 3.27, 0.16, 0.08);
      legs(m, 1.2, -0.35, 0.65, -0.22);
    },
  },
  // Entenflügel vorn, gepfeilter Hauptflügel, zwei Seitenflossen, Propeller am Heck
  pakistan: {
    paint: '#cfd0c4', dark: '#949682', eye: [0, -0.34, 0.95], boxy: 2.6,
    body: [[-1.6, 0, 0.18, 0.18], [-0.8, 0, 0.29, 0.28], [0.8, 0, 0.27, 0.27], [1.7, -0.02, 0.17, 0.18], [2.25, -0.06, 0.03, 0.03]],
    props: [{ at: [0, 0, -1.74], blade: 0.64, count: 2, pusher: true }],
    stripes: [[[1.7, 0.08, -0.62], [0.26, 0.42]], [[-1.7, 0.08, -0.62], [0.26, 0.42]]],
    build(m, d) {
      for (const s of SIDES) {
        wing(m, s, 0.14, 1.6, 0.34, 1.0, 1.42, 0.24, 0.02, 0.04, 0.05);
        wing(m, s, 0.2, 0.0, 0.8, 2.75, -0.75, 0.36, 0.0, 0.08);
        fin(m, s * 1.3, 0.02, -0.95, 0.75, 0.5, s * 0.12);
      }
      m.use('lack', d.dark).box(0.24, 0.18, 0.7, { at: [0, 0.2, -0.7], top: [0.8, 0.8], bevel: 0.04 }).use('lack', d.paint);
      lights(m, 2.77, 0.1, -0.95);
      legs(m, 1.2, -0.6, 0.55, -0.2);
    },
  },
  // Sehr lange Segelflügel, Buckelnase, Triebwerk auf dem Rücken, V-Leitwerk
  japan: {
    paint: '#d9dcda', dark: '#9aa3a6', eye: [0, -0.4, 1.2], dome: [1.5, 0.16, 0.36],
    body: [[-2.0, 0.08, 0.12, 0.12], [-1.0, 0.02, 0.27, 0.26], [0.6, 0, 0.3, 0.3], [1.5, 0.04, 0.33, 0.37], [2.15, 0, 0.2, 0.22], [2.4, -0.04, 0.03, 0.03]],
    stripes: [[[2.4, 0.06, 0.0], [0.26, 0.34]], [[-2.4, 0.06, 0.0], [0.26, 0.34]]],
    build(m, d) {
      for (const s of SIDES) {
        wing(m, s, 0.2, 0.35, 0.56, 3.5, 0.0, 0.24, -0.06, 0.04);
        fin(m, s * 0.18, 0.12, -1.7, 0.92, 0.5, s * 0.75);
      }
      m.use('lack', d.dark).tube([[0, -1.7, -0.36, 0.16, 0.15], [0, -1.0, -0.42, 0.23, 0.22], [0, -0.35, -0.4, 0.2, 0.18]], 16, along);
      m.use('metall', '#0c0d0e').cylinder(0.16, 0.16, 0.02, 14, { at: [0, 0.4, -0.35], ...along, bevel: 0 });
      m.use('licht', '#ff8a3a', 1, 0.8).cylinder(0.09, 0.09, 0.02, 12, { at: [0, 0.36, -1.7], rot: [-PI / 2, 0, 0], bevel: 0 }).set({ glow: 0 });
      lights(m, 3.52, 0.06, -0.1);
      legs(m, 1.3, -0.4, 0.55, -0.24);
    },
  },
  // Kurzer Rumpf mit Druckpropeller zwischen zwei Leitwerksträgern
  afrika: {
    paint: '#c2b48c', dark: '#8b7c55', eye: [0, -0.36, 1.0], boxy: 3,
    body: [[-0.95, 0, 0.18, 0.18], [-0.5, 0, 0.29, 0.29], [0.7, 0, 0.29, 0.29], [1.35, -0.02, 0.2, 0.21], [1.65, -0.06, 0.03, 0.03]],
    props: [{ at: [0, 0, -1.08], blade: 0.56, count: 2, pusher: true }],
    stripes: [[[1.9, 0.34, 0.1], [0.26, 0.46]], [[-1.9, 0.34, 0.1], [0.26, 0.46]]],
    build(m, d) {
      for (const s of SIDES) {
        wing(m, s, 0, 0.42, 0.68, 2.8, 0.32, 0.46, 0.26, 0.32);
        m.use('lack', d.dark).cylinder(0.055, 0.04, 2.3, 10, { at: [s * 0.78, 0.26, -2.45], ...along }).use('lack', d.paint);
        fin(m, s * 0.78, 0.16, -2.35, 0.72, 0.46);
        m.box(0.04, 0.24, 0.3, { at: [s * 0.78, -0.02, -2.35], bevel: 0.01 });
      }
      m.box(1.56, 0.045, 0.36, { at: [0, 0.3, -2.4], bevel: 0.01 });
      lights(m, 2.82, 0.35, 0.1);
      legs(m, 1.0, -0.2, 0.6, -0.22);
    },
  },
  // Hebt senkrecht ab: vier kleine Hubrotoren an den Trägern, dazu ein Druckpropeller
  suedamerika: {
    paint: '#d6d8c9', dark: '#7f8a62', eye: [0, -0.32, 0.85], boxy: 2.4,
    body: [[-1.1, 0, 0.16, 0.16], [-0.5, 0, 0.26, 0.25], [0.7, 0, 0.26, 0.25], [1.4, -0.02, 0.17, 0.17], [1.75, -0.05, 0.03, 0.03]],
    props: [{ at: [0, 0, -1.24], blade: 0.5, count: 2, pusher: true }],
    stripes: [[[2.0, 0.24, 0.08], [0.26, 0.42]], [[-2.0, 0.24, 0.08], [0.26, 0.42]]],
    build(m, d) {
      for (const s of SIDES) {
        wing(m, s, 0, 0.4, 0.62, 2.9, 0.22, 0.34, 0.18, 0.22);
        m.use('lack', d.dark).cylinder(0.055, 0.045, 3.5, 10, { at: [s * 0.95, 0.2, -2.1], ...along });
        for (const z of [1.25, -1.35]) {
          m.use('metall', DARK).cylinder(0.09, 0.08, 0.16, 12, { at: [s * 0.95, 0.24, z] });
          m.use('metall', '#33383a').box(0.09, 0.025, 1.0, { at: [s * 0.95, 0.4, z], rot: [0, s * 0.3, 0], bevel: 0 });
        }
        m.use('lack', d.paint);
        fin(m, s * 0.95, 0.2, -1.95, 0.62, 0.42, -s * 0.5);
      }
      lights(m, 2.92, 0.24, 0.05);
      legs(m, 0.9, -0.3, 0.6, -0.2);
    },
  },
  // Deltaflügel aus Sperrholz mit Modellmotor und angeklebter Kamera
  grf: {
    paint: '#b7ab8d', dark: '#6f6248', eye: [0, -0.24, 0.9], boxy: 3.4,
    body: [[-1.3, 0, 0.18, 0.16], [-0.4, 0, 0.24, 0.2], [0.8, 0, 0.21, 0.18], [1.5, 0, 0.12, 0.11], [1.8, 0, 0.02, 0.02]],
    props: [{ at: [0, 0.04, -1.5], blade: 0.52, count: 2, pusher: true }],
    stripes: [[[0.9, 0.06, -0.7], [0.3, 0.6]], [[-0.9, 0.06, -0.7], [0.3, 0.6]]],
    build(m, d) {
      for (const s of SIDES) {
        wing(m, s, 0.1, 1.0, 2.2, 2.0, -0.85, 0.35, -0.04, -0.02);
        fin(m, s * 2.0, -0.16, -1.05, 0.55, 0.5);
        m.use('stoff', '#b9382c').box(0.34, 0.012, 0.16, { at: [s * 1.2, 0.05, -0.2], rot: [0, 0.4 * s, 0], bevel: 0 }).use('lack', d.paint);
      }
      m.use('metall', '#4a4540').box(0.26, 0.2, 0.3, { at: [0, 0.02, -1.3], bevel: 0.03 }).cylinder(0.07, 0.07, 0.16, 8, { at: [0.14, 0.14, -1.25], rot: [0, 0, -1.2] });
      m.use('stoff', '#c9c0a4').box(0.5, 0.02, 0.1, { at: [0, 0.18, 0.3], bevel: 0 }).box(0.5, 0.02, 0.1, { at: [0, 0.17, 0.55], bevel: 0 });
    },
  },
};
// Nurflügler ohne Leitwerk
const RAY: Drone = {
  paint: '#6d757a', dark: '#454c50', eye: [0, -0.2, 0.75], boxy: 2.4,
  body: [[-1.1, 0, 0.34, 0.13], [-0.3, 0.02, 0.5, 0.24], [0.6, 0, 0.36, 0.2], [1.25, -0.03, 0.05, 0.03]],
  stripes: [[[1.7, 0.09, -0.55], [0.26, 0.5]], [[-1.7, 0.09, -0.55], [0.26, 0.5]]],
  build(m, d) {
    for (const s of SIDES) {
      wing(m, s, 0, 1.2, 2.2, 1.1, 0.25, 1.15, -0.05, 0.0, 0.14);
      wing(m, s, 1.1, 0.25, 1.15, 3.1, -0.95, 0.4, 0.0, 0.05, 0.12);
    }
    m.use('metall', '#101112').box(0.5, 0.12, 0.05, { at: [0, 0.2, 0.42], rot: [-0.5, 0, 0], bevel: 0.01 });
    m.use('lack', d.dark).box(0.56, 0.14, 0.9, { at: [0, 0.18, -0.1], top: [0.8, 0.8], bevel: 0.05 });
    m.use('metall', '#2a2522').box(0.42, 0.07, 0.05, { at: [0, 0.03, -1.08], bevel: 0 });
    lights(m, 3.1, 0.08, -1.1);
    legs(m, 0.7, -0.5, 0.6, -0.14);
  },
};

export function scoutDrone(s: Style): ModelSource {
  const d = DRONES[s.look] ?? RAY;
  const m = new Mesh();
  m.use('lack', d.paint).tube(d.body.map(([z, y, rx, ry]) => [0, z, -y, rx, ry]), 18, { ...along, boxy: d.boxy ?? 2.2 });
  if (d.dome) {
    const [z, y, r] = d.dome;
    m.use('lack', d.paint, 1.05).tube([[0, z - r * 2.2, -(y - 0.06), r * 0.3, 0.02], [0, z - r * 0.9, -y, r * 0.85, r * 0.6], [0, z, -y, r, r * 0.75], [0, z + r * 0.9, -(y - 0.05), r * 0.6, r * 0.4], [0, z + r * 1.5, -(y - 0.16), 0.03, 0.02]], 16, along);
  }
  m.use('lack', d.paint);
  d.build(m, d);
  // Kamerakugel unter der Nase
  const [ex, ey, ez] = d.eye;
  m.use('lack', '#33383b').lathe([[0, -0.19], [0.13, -0.14], [0.185, 0], [0.16, 0.12], [0.1, 0.2]], 18, { at: d.eye });
  m.use('glas', '#2f7f9c', 1, 0.25).cylinder(0.085, 0.085, 0.03, 14, { at: [ex, ey - 0.03, ez + 0.16], ...along, bevel: 0 }).set({ glow: 0 });
  // Antennen auf dem Rücken
  m.use('metall', DARK).box(0.02, 0.18, 0.12, { at: [0, 0.2, -0.35], top: [1, 0.5], bevel: 0 });
  const parts: Part[] = [{ name: 'hull', mesh: m }];
  const place: Record<string, P3> = {};
  (d.props ?? []).forEach((p, i) => {
    const r = new Mesh();
    const k = p.pusher ? -1 : 1;
    r.use('metall', '#3b4042').lathe([[0.1, 0], [0.08, 0.1], [0, 0.18]], 12, { rot: [(k * PI) / 2, 0, 0] });
    for (let b = 0; b < p.count; b++) r.group({ rot: [0, 0, (b * PI * 2) / p.count] }, () => {
      r.use('metall', '#26292b').box(0.1, p.blade, 0.03, { at: [0, 0.04, k * 0.05], rot: [0, 0.35, 0], top: [0.7, 1], bevel: 0 });
      r.use('lack', '#d9b23a').box(0.075, 0.08, 0.034, { at: [0, p.blade - 0.02, k * 0.05], rot: [0, 0.35, 0], bevel: 0 });
    });
    const name = i ? 'rotor2' : 'rotor';
    parts.push({ name, mesh: r, at: p.at });
    place[name] = p.at;
  });
  return {
    name: s.look ? `${s.look}-spaeher` : 'spaeher', parts,
    surface: vehicleSurface({
      resolution: 768, dustHeight: -9, dustAmount: 0.05, place, alone: Object.keys(place),
      decals: [...d.stripes.map(([at, size]): Decal => ({ part: 'hull', at, normal: [0, 1, 0], up: [0, 0, 1], size, shape: 'streifen', color: 'team' })), ...SIDES.map((k) => number('hull', k, [k * 0.28, 0.02, 0.1], '7'))],
    }),
  };
}
