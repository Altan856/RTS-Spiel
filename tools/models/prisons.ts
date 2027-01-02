/**
 * Zellenblöcke der Gefängnisse, je Land eine eigene Bauform. Sie stehen hinten (z von -2,75 bis -0,3), der Hof davor bleibt überall gleich,
 * damit Gefangene und Wachen dieselben Wege haben.
 */
import type { Look } from '../../src/data/construction.ts';
import { DARK, STEEL } from './armour.ts';
import { cooler } from './buildings.ts';
import { cap, gable, hip, type Kit, mudRoof, parapet } from './kit.ts';
import type { Mesh, P2, P3 } from './mesh.ts';

const SIDES = [-1, 1] as const;
const { PI, sin, cos } = Math;
const MID = -1.5;
const rect = (x: number, z: number, w: number, d: number): P2[] => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];

/** Zellenfenster: eckig, rund oben oder als schmaler Schlitz. */
function cell(m: Mesh, at: P3, turn: number, kind: 'eckig' | 'bogen' | 'schlitz' = 'eckig', frame = '#8d887c'): void {
  m.share(`zelle ${kind} ${frame}`, () => m.group({ at, rot: [0, turn, 0] }, () => {
    const [w, h] = kind === 'schlitz' ? [0.24, 0.62] : [0.5, 0.42];
    m.use('beton', frame).box(w + 0.14, h + 0.12, 0.08, { at: [0, -0.06, 0], bevel: 0.015 });
    if (kind === 'bogen') m.cylinder(w / 2 + 0.07, w / 2 + 0.07, 0.08, 14, { at: [0, h, -0.04], rot: [PI / 2, 0, 0], bevel: 0.01 }).use('glas', '#10161a').cylinder(w / 2, w / 2, 0.03, 14, { at: [0, h, 0.03], rot: [PI / 2, 0, 0], bevel: 0 });
    m.use('glas', '#10161a').box(w, h, 0.05, { at: [0, 0.0, 0.028], bevel: 0 });
    const n = kind === 'schlitz' ? 2 : 4;
    for (let i = 0; i < n; i++) m.use('metall', '#3a4043').box(0.03, h + (kind === 'bogen' ? 0.18 : 0), 0.03, { at: [-w / 2 + ((i + 0.5) * w) / n, 0, 0.068], bevel: 0 });
  }));
}
/** Fensterreihe auf einer geraden Wand bei `z`, ohne den Platz der Tür. */
const row = (m: Mesh, y: number, x0: number, x1: number, n: number, z: number, kind: 'eckig' | 'bogen' | 'schlitz', frame: string, back = false, door = 0): void => {
  for (let i = 0; i < n; i++) { const x = x0 + ((i + 0.5) * (x1 - x0)) / n; if (Math.abs(x) >= door) cell(m, [x, y, z], back ? PI : 0, kind, frame); }
};
/** Stahltür mit Vordach in Teamfarbe. */
function door(m: Mesh, z: number, x = 0): void {
  m.use('metall', '#4c5457').box(0.95, 1.25, 0.12, { at: [x, 0.3, z + 0.02], bevel: 0.02 }).use('metall', DARK).box(0.03, 1.2, 0.03, { at: [x, 0.32, z + 0.09], bevel: 0 }).box(0.5, 0.12, 0.03, { at: [x, 1.18, z + 0.09], bevel: 0 });
  m.use('lack', 'T').box(1.5, 0.09, 0.6, { at: [x, 1.62, z + 0.28], rot: [0.1, 0, 0], bevel: 0.02 });
  m.use('licht', '#ffcf8a', 1, 1.2).box(0.5, 0.05, 0.08, { at: [x, 1.56, z + 0.32], bevel: 0 }).set({ glow: 0 });
}
const vent = (m: Mesh, x: number, y: number, z: number): Mesh => m.use('metall', STEEL).cylinder(0.18, 0.18, 0.28, 12, { at: [x, y, z] }).cylinder(0.25, 0.15, 0.12, 12, { at: [x, y + 0.28, z] });

interface Shades { wall: string; stone: string; roof: string; trim: string; kit?: Kit }
type Draw = (m: Mesh, c: Shades) => void;

const BLOCKS: Partial<Record<Look, Draw>> = {
  /** Mauerblock mit zwei Wehrtürmen und geschwungenem Walmdach. */
  china(m, c) {
    m.use('beton', c.stone).box(5.3, 0.9, 2.4, { at: [0, 0.2, MID], top: [0.98, 0.94], bevel: 0.05 }).use('beton', c.wall).box(4.9, 2.0, 2.1, { at: [0, 1.05, MID], bevel: 0.04 });
    for (const y of [1.45, 2.35]) { row(m, y, -2.3, 2.3, 7, -0.44, 'eckig', c.stone, false, y < 2 ? 0.8 : 0); row(m, y, -2.3, 2.3, 7, -2.56, 'eckig', c.stone, true); }
    for (let i = 0; i < 9; i++) m.use('beton', c.stone).box(0.36, 0.3, 0.2, { at: [-2.2 + i * 0.55, 3.05, -0.52], bevel: 0.02 }).box(0.36, 0.3, 0.2, { at: [-2.2 + i * 0.55, 3.05, -2.48], bevel: 0.02 });
    for (const s of SIDES) {
      m.use('lack', c.trim).box(1.0, 0.16, 1.0, { at: [s * 2.15, 3.2, MID], bevel: 0.03 }).use('beton', c.wall).box(0.9, 0.8, 0.9, { at: [s * 2.15, 3.3, MID], bevel: 0.03 });
      for (let t = 0; t < 2; t++) m.use('blech', c.roof).loft(rect(s * 2.15, MID, 1.6 - t * 0.5, 1.6 - t * 0.5), 4.05 + t * 0.34, rect(s * 2.15, MID, 0.7 - t * 0.5, 0.7 - t * 0.5), 4.4 + t * 0.4, { bevel: 0.02 });
    }
    door(m, -0.3);
  },
  /** Langer Bau mit Mittelkuppel und einer Reihe kleiner Kuppeln. */
  tuerkei(m, c) {
    m.use('beton', c.stone).box(5.3, 0.3, 2.4, { at: [0, 0.2, MID], bevel: 0.05 }).use('beton', c.wall).box(5.1, 2.1, 2.2, { at: [0, 0.4, MID], bevel: 0.05 }).use('beton', c.stone).box(5.3, 0.16, 2.4, { at: [0, 2.5, MID], bevel: 0.04 });
    for (const y of [0.95, 1.8]) { row(m, y, -2.4, 2.4, 7, -0.4, 'bogen', c.stone, false, y < 1.4 ? 0.8 : 0); row(m, y, -2.4, 2.4, 7, -2.6, 'bogen', c.stone, true); }
    if (c.kit) { cap(c.kit, m, 0, 2.62, MID, 1.0, 20); for (const x of [-2.0, 2.0]) for (const z of [-0.95, -2.05]) cap(c.kit, m, x, 2.62, z, 0.48, 14); for (const x of [-1.15, 1.15]) for (const z of [-0.8, -2.2]) cap(c.kit, m, x, 2.62, z, 0.3, 12); }
    door(m, -0.4);
  },
  /** Zwei dicke Plattenbauten mit Verbindungsbrücke, Schornstein und Erdkante. */
  russland(m, c) {
    for (const s of SIDES) {
      m.use('beton', c.stone).box(2.1, 0.5, 2.45, { at: [s * 1.6, 0.2, MID], bevel: 0.05 }).use('beton', c.wall).box(1.95, 3.3, 2.25, { at: [s * 1.6, 0.5, MID], bevel: 0.03 });
      for (let f = 0; f < 4; f++) { for (const x of [-0.48, 0.0, 0.48]) { cell(m, [s * 1.6 + x, 0.95 + f * 0.78, -0.37], 0, 'eckig', c.stone); cell(m, [s * 1.6 + x, 0.95 + f * 0.78, -2.63], PI, 'eckig', c.stone); } m.use('beton', c.stone, 0.92).box(2.0, 0.07, 2.3, { at: [s * 1.6, 1.38 + f * 0.78, MID], bevel: 0.01 }); }
      m.use('blech', c.roof).box(2.15, 0.14, 2.45, { at: [s * 1.6, 3.8, MID], bevel: 0.03 }); vent(m, s * 1.9, 3.92, -2.1);
    }
    m.use('beton', c.stone).box(1.3, 1.9, 1.5, { at: [0, 0.2, MID - 0.2], bevel: 0.04 }).use('blech', c.roof).box(1.4, 0.12, 1.6, { at: [0, 2.08, MID - 0.2], bevel: 0.02 });
    m.use('glas', '#1c3a46').box(1.3, 0.5, 0.7, { at: [0, 2.95, MID], bevel: 0 }).use('metall', '#5d6568').box(1.3, 0.1, 0.85, { at: [0, 2.84, MID], bevel: 0.01 }).box(1.3, 0.1, 0.85, { at: [0, 3.46, MID], bevel: 0.01 });
    m.use('beton', c.trim).cylinder(0.2, 0.15, 2.9, 12, { at: [0, 2.1, -2.25] }); door(m, -0.85);
  },
  /** Strahlenbau: runder Kern mit Glaskrone und zwei niedrige Flügel mit Satteldach. */
  europa(m, c) {
    for (const s of SIDES) {
      m.use('beton', c.stone).box(1.9, 0.25, 1.7, { at: [s * 1.75, 0.2, MID], bevel: 0.03 }).use('beton', c.wall).box(1.8, 1.9, 1.5, { at: [s * 1.75, 0.4, MID], bevel: 0.03 });
      for (const y of [0.9, 1.65]) for (const x of [-0.5, 0.1, 0.65]) { cell(m, [s * (1.75 + x), y, -0.74], 0, 'eckig', c.stone); cell(m, [s * (1.75 + x), y, -2.26], PI, 'eckig', c.stone); }
      if (c.kit) gable(c.kit, m, s * 1.75, 2.3, MID, 1.85, 1.55, 0.65, 0.12);
    }
    m.use('beton', c.wall).cylinder(1.12, 1.08, 2.9, 12, { at: [0, 0.2, MID], bevel: 0.03 }).use('beton', c.stone).cylinder(1.2, 1.2, 0.16, 12, { at: [0, 2.95, MID], bevel: 0.03 });
    m.use('glas', '#2c5260').cylinder(0.95, 0.95, 0.6, 12, { at: [0, 3.1, MID], bevel: 0 }).use('blech', c.roof).cylinder(1.15, 0.2, 0.55, 12, { at: [0, 3.7, MID], bevel: 0.03 });
    for (let i = 0; i < 12; i++) m.use('metall', '#4c5457').rod([sin((i / 12) * PI * 2) * 0.97, 3.1, MID + cos((i / 12) * PI * 2) * 0.97], [sin((i / 12) * PI * 2) * 0.97, 3.7, MID + cos((i / 12) * PI * 2) * 0.97], 0.025, 4);
    for (const a of [-0.55, 0.55]) cell(m, [sin(a) * 1.08, 2.2, MID + cos(a) * 1.08], a, 'eckig', c.stone); door(m, -0.42);
  },
  /** Wüstenfestung: geböschte Mauern, runde Ecktürme mit Zinnen. */
  arabien(m, c) {
    m.use('beton', c.wall).box(5.0, 2.5, 2.1, { at: [0, 0.2, MID], top: [0.96, 0.9], bevel: 0.06 });
    if (c.kit) parapet(c.kit, m, 0, 2.7, MID, 4.8, 1.9, true);
    for (const x of SIDES) for (const z of [-0.65, -2.35]) { m.use('beton', c.wall, 1.04).cylinder(0.56, 0.46, 3.1, 14, { at: [x * 2.3, 0.2, z], bevel: 0.04 }).use('beton', c.stone).cylinder(0.52, 0.52, 0.14, 14, { at: [x * 2.3, 3.2, z], bevel: 0.03 }); for (let i = 0; i < 6; i++) m.use('beton', c.stone).box(0.2, 0.24, 0.14, { at: [x * 2.3 + sin((i * PI) / 3) * 0.43, 3.32, z + cos((i * PI) / 3) * 0.43], rot: [0, (i * PI) / 3, 0], bevel: 0.02 }); }
    for (const y of [1.0, 1.95]) { row(m, y, -1.75, 1.75, 6, -0.47 - y * 0.012, 'schlitz', c.stone, false, y < 1.4 ? 0.8 : 0); row(m, y, -1.75, 1.75, 6, -2.53 + y * 0.012, 'schlitz', c.stone, true); } door(m, -0.45);
  },
  /** Roter Sandstein: achteckige Türme mit Schirmkuppeln, Bogengalerie. */
  indien(m, c) {
    m.use('beton', c.stone).box(5.2, 0.35, 2.4, { at: [0, 0.2, MID], bevel: 0.04 }).use('beton', c.wall).box(4.7, 2.5, 2.1, { at: [0, 0.5, MID], bevel: 0.04 }).use('beton', c.stone).box(4.95, 0.18, 2.35, { at: [0, 3.0, MID], bevel: 0.04 });
    for (const y of [1.05, 2.15]) { row(m, y, -1.9, 1.9, 5, -0.44, 'bogen', c.stone, false, y < 1.4 ? 0.7 : 0); row(m, y, -1.9, 1.9, 5, -2.56, 'bogen', c.stone, true); }
    for (const x of SIDES) { m.use('beton', c.wall, 1.05).cylinder(0.6, 0.55, 3.5, 8, { at: [x * 2.2, 0.2, -0.85], rot: [0, PI / 8, 0], bevel: 0.03 }).use('beton', c.stone).cylinder(0.72, 0.72, 0.1, 8, { at: [x * 2.2, 3.7, -0.85], rot: [0, PI / 8, 0], bevel: 0.02 }); for (let i = 0; i < 6; i++) m.cylinder(0.055, 0.055, 0.5, 6, { at: [x * 2.2 + sin((i * PI) / 3) * 0.44, 3.8, -0.85 + cos((i * PI) / 3) * 0.44], bevel: 0 }); m.cylinder(0.62, 0.62, 0.08, 12, { at: [x * 2.2, 4.3, -0.85], bevel: 0.02 }); if (c.kit) cap(c.kit, m, x * 2.2, 4.36, -0.85, 0.48, 14); }
    door(m, -0.44); cooler(m, 0, 3.18, MID, 0.7);
  },
  /** Drei lange Tonnenhallen nebeneinander, die Stirnseiten zum Hof. */
  pakistan(m, c) {
    for (const x of [-1.75, 0, 1.75]) {
      m.use('beton', c.wall).box(1.6, 1.6, 2.3, { at: [x, 0.2, MID], bevel: 0.03 });
      const arc: P2[] = Array.from({ length: 9 }, (_, i): P2 => [-cos((i / 8) * PI) * 0.86, sin((i / 8) * PI) * 0.72]);
      for (let i = 0; i < 8; i++) { const [[ax, ay], [bx, by]] = [arc[i]!, arc[i + 1]!]; m.use('blech', c.roof, i % 2 ? 0.95 : 1.05).box(Math.hypot(bx - ax, by - ay) + 0.03, 0.08, 2.4, { at: [x + (ax + bx) / 2, 1.76 + (ay + by) / 2, MID], rot: [0, 0, Math.atan2(by - ay, bx - ax)], bevel: 0 }); }
      for (const s of SIDES) m.use('beton', c.wall, 0.96).cylinder(0.8, 0.8, 0.06, 20, { at: [x, 1.74, MID + s * 1.1 - 0.03], rot: [PI / 2, 0, 0], bevel: 0 });
      cell(m, [x, 2.0, -0.38], 0, 'bogen', c.stone); cell(m, [x, 1.9, -2.6], PI, 'bogen', c.stone); if (x) for (const d of [-0.4, 0.4]) cell(m, [x + d, 0.95, -0.36], 0, 'eckig', c.stone); vent(m, x, 2.46, -2.0);
    }
    m.use('lack', c.trim).box(5.3, 0.1, 0.1, { at: [0, 1.74, -0.34], bevel: 0.01 }); door(m, -0.35);
  },
  /** Strenger dunkler Holz- und Betonbau mit weitem Walmdach. */
  japan(m, c) {
    m.use('beton', c.stone).box(5.2, 0.55, 2.4, { at: [0, 0.2, MID], top: [0.98, 0.95], bevel: 0.04 }).use('beton', c.wall).box(4.8, 2.0, 2.0, { at: [0, 0.75, MID], bevel: 0.02 });
    for (let i = 0; i <= 8; i++) for (const s of SIDES) m.use('holz', c.trim).box(0.1, 2.0, 0.07, { at: [-2.36 + i * 0.59, 0.75, MID + s * 1.02], bevel: 0.01 });
    for (const y of [1.15, 2.05]) { row(m, y, -2.36, 2.36, 8, -0.49, 'schlitz', c.trim, false, y < 1.5 ? 0.7 : 0); row(m, y, -2.36, 2.36, 8, -2.51, 'schlitz', c.trim, true); }
    if (c.kit) { hip(c.kit, m, 0, 2.75, MID, 4.9, 2.1, 0.75, 0.42, 0.14); m.use('beton', c.wall).box(1.5, 0.6, 1.0, { at: [0, 3.25, MID], bevel: 0.02 }); hip(c.kit, m, 0, 3.85, MID, 1.6, 1.1, 0.5, 0.32, 0.12); }
    door(m, -0.48);
  },
  /** Lehmbau mit runden Kanten, Balkenköpfen und zwei Zuckerhut-Türmen. */
  afrika(m, c) {
    m.use('beton', c.wall).loft(rect(0, MID, 5.1, 2.3), 0.2, rect(0, MID, 4.6, 1.9), 2.7, { bevel: 0.14 });
    if (c.kit) mudRoof(c.kit, m, 0, 2.66, MID, 4.5, 1.8, 0.3);
    for (const x of SIDES) { m.use('beton', c.wall, 1.05).lathe([[0.72, 0], [0.62, 1.4], [0.5, 2.6], [0.34, 3.4], [0.12, 3.9], [0, 3.95]], 16, { at: [x * 2.05, 0.2, -0.95] }); for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { const a = (i * PI) / 3 + r * 0.5; const t = 0.6 - r * 0.08; m.use('holz', '#5b3b22').rod([x * 2.05 + sin(a) * t * 0.8, 1.5 + r * 0.75, -0.95 + cos(a) * t * 0.8], [x * 2.05 + sin(a) * (t + 0.24), 1.5 + r * 0.75, -0.95 + cos(a) * (t + 0.24)], 0.035, 5); } }
    for (const y of [0.95, 1.9]) { row(m, y, -1.4, 1.4, 5, -0.37 - y * 0.075, 'schlitz', c.stone, false, y < 1.4 ? 0.7 : 0); row(m, y, -1.9, 1.9, 6, -2.63 + y * 0.075, 'schlitz', c.stone, true); } door(m, -0.42);
  },
  /** Steinterrassen in drei Stufen, oben ein Ziegeldach. */
  suedamerika(m, c) {
    m.use('beton', c.stone).box(5.3, 1.3, 2.45, { at: [0, 0.2, MID], top: [0.96, 0.92], bevel: 0.05 }).use('beton', c.wall).box(4.3, 1.15, 1.95, { at: [0, 1.5, MID - 0.1], top: [0.97, 0.94], bevel: 0.05 }).box(3.1, 1.0, 1.5, { at: [0, 2.6, MID - 0.15], bevel: 0.04 });
    m.use('beton', c.trim).box(4.45, 0.1, 2.1, { at: [0, 2.58, MID - 0.1], bevel: 0.02 });
    row(m, 0.8, -2.5, 2.5, 7, -0.32, 'eckig', c.wall, false, 0.8); row(m, 1.95, -2.0, 2.0, 6, -0.64, 'bogen', c.stone); row(m, 3.0, -1.4, 1.4, 4, -0.9, 'bogen', c.stone); row(m, 1.95, -2.0, 2.0, 6, -2.56, 'bogen', c.stone, true);
    if (c.kit) gable(c.kit, m, 0, 3.6, MID - 0.15, 3.2, 1.6, 0.7, 0.22);
    for (const x of SIDES) for (let i = 0; i < 4; i++) m.use('stoff', i % 2 ? '#4f6f33' : '#6f8a3c').box(0.4, 0.22, 0.24, { at: [x * (1.35 + i * 0.36), 1.48, -0.42], rot: [0, i, 0], bevel: 0.07 });
    door(m, -0.3);
  },
};

/** Zeichnet den Zellenblock des Landes. Falsch, wenn es beim gemeinsamen bleibt. */
export function cellBlock(m: Mesh, look: Look, c: Shades): boolean {
  const draw = BLOCKS[look];
  draw?.(m, c);
  return Boolean(draw);
}
