/** Kampfpanzer „Bulle“. Vorne ist +z, der Boden liegt bei y = 0. */
import * as THREE from 'three';
import type { Part } from './glb.ts';
import { bakeOcclusion, Mesh, type P2 } from './mesh.ts';

const DARK = '#25282b';
const STEEL = '#4a5054';
const RUBBER = '#1d1f21';
const SIDES = [-1, 1] as const;

/** Mitte der Kette, Breite, Dicke. */
const TRACK = { x: 1.27, width: 0.6, links: 46, thickness: 0.075 };
/** Räder: z, y, Radius. Erst das Leitrad vorn, dann die Laufrollen, dann das Antriebsrad. */
const WHEELS: [number, number, number][] = [
  [2.02, 0.68, 0.3],
  [1.5, 0.45, 0.37], [0.9, 0.45, 0.37], [0.3, 0.45, 0.37], [-0.3, 0.45, 0.37], [-0.9, 0.45, 0.37], [-1.5, 0.45, 0.37],
  [-2.05, 0.7, 0.3],
];

export const TURRET_AT: [number, number, number] = [0, 1.36, -0.2];

export function tank(): Part[] {
  const hull = buildHull();
  const turret = buildTurret();
  const barrel = buildBarrel();
  const { gear, path, length } = buildRunningGear();

  const moved = (m: Mesh, [x, y, z]: readonly number[]): Mesh => {
    const copy = new Mesh();
    for (const v of m.v) copy.v.push({ ...v, p: v.p.clone().add(new THREE.Vector3(x, y, z)) });
    return copy;
  };
  // Beim Backen steht der Turm vorn. Das Rohr dreht sich zu weit mit und bleibt deshalb außen vor.
  const turretInPlace = moved(turret, TURRET_AT);
  // Kettenglieder bekommen ihren Platz erst im Shader und zählen hier nicht mit.
  const wheels = new Mesh();
  wheels.v.push(...gear.v.filter((v) => v.a[0] !== 2));
  const blockers = [hull, turretInPlace, wheels];
  hull.dusty(0.3, 1.25, 0.75);
  gear.dusty(-0.2, 1.1, 0.8);
  bakeOcclusion([hull], blockers, { reach: 0.9, strength: 0.85, ground: true });
  bakeOcclusion([turretInPlace], blockers, { reach: 0.6, strength: 0.75 });
  return [
    { name: 'hull', mesh: hull },
    { name: 'turret', mesh: turret, at: TURRET_AT },
    { name: 'barrel', mesh: barrel, at: TURRET_AT },
    { name: 'gear', mesh: gear, extras: { path, length } },
  ];
}

function buildHull(): Mesh {
  const m = new Mesh();
  // Wanne zwischen den Ketten
  m.set({ paint: 'D' }).loft([[-0.92, -2], [0.92, -2], [0.92, 1.95], [-0.92, 1.95]], [0.62, 0.62, 0.5, 0.5],
    [[-0.95, -2.2], [0.95, -2.2], [0.95, 2.35], [-0.95, 2.35]], 0.86);
  // Unsichtbar hinter den Rollen: wirft den Schatten des Laufwerks, das selbst zu viele Dreiecke dafür hat
  for (const s of SIDES) m.set({ paint: '#0c0c0c' }).box(0.3, 0.62, 3.9, { at: [s * TRACK.x, 0.14, 0], bevel: 0 });
  // Oberwanne mit schräger Bugplatte
  m.set({ paint: 'H' }).loft(
    [[-1.62, -2.3], [1.62, -2.3], [1.62, 1.75], [1.05, 2.48], [-1.05, 2.48], [-1.62, 1.75]], [0.98, 0.98, 0.98, 0.84, 0.84, 0.98],
    [[-1.5, -2.22], [1.5, -2.22], [1.5, 0.95], [0.95, 1.05], [-0.95, 1.05], [-1.5, 0.95]], [1.32, 1.32, 1.36, 1.36, 1.36, 1.36], { bevel: 0.06 });
  // Seitenschürzen aus einzelnen Platten, vorne in Teamfarbe
  for (const s of SIDES) {
    for (let i = 0; i < 6; i++) {
      m.set({ paint: i === 5 ? 'T' : 'H', shade: i % 2 ? 0.94 : 1.02 })
        .box(0.09, 0.46 - (i === 0 ? 0.08 : 0), 0.66, { at: [s * 1.64, 0.66 + (i === 0 ? 0.08 : 0), -1.82 + i * 0.7], rot: [0, 0, s * 0.05], bevel: 0.03 });
      m.set({ paint: STEEL, shade: 1 }).box(0.05, 0.06, 0.1, { at: [s * 1.7, 0.98, -1.82 + i * 0.7], bevel: 0 });
    }
    // Kotflügel vorn und hinten
    m.set({ paint: 'D' }).box(0.66, 0.05, 0.6, { at: [s * 1.3, 1.02, 2.12], rot: [0.32, 0, 0], bevel: 0.02 });
    m.box(0.66, 0.05, 0.34, { at: [s * 1.3, 1.06, -2.36], rot: [-0.4, 0, 0], bevel: 0.02 });
    // Scheinwerfer mit Schutzbügel
    m.set({ paint: DARK }).box(0.3, 0.17, 0.14, { at: [s * 1.02, 1.12, 1.93], bevel: 0.03 });
    m.set({ paint: '#ffe9b8', glow: 0.8 }).box(0.2, 0.09, 0.03, { at: [s * 1.02, 1.16, 2.01], bevel: 0 }).set({ glow: 0 });
    m.set({ paint: STEEL }).rod([s * 0.84, 1.1, 1.98], [s * 0.84, 1.34, 1.98], 0.018).rod([s * 1.2, 1.1, 1.98], [s * 1.2, 1.34, 1.98], 0.018)
      .rod([s * 0.84, 1.34, 1.98], [s * 1.2, 1.34, 1.98], 0.018);
    // Abschlepphaken, Rücklichter
    m.box(0.12, 0.14, 0.16, { at: [s * 0.62, 0.72, 2.42], bevel: 0.03 });
    m.set({ paint: '#ff5038', glow: 0.7 }).box(0.16, 0.07, 0.03, { at: [s * 1.3, 1.12, -2.29], bevel: 0 }).set({ glow: 0 });
    // Staukästen auf den Kotflügeln
    m.set({ paint: 'H', shade: 0.92 }).box(0.34, 0.2, 0.95, { at: [s * 1.36, 1.33, -1.2], bevel: 0.04 }).set({ shade: 1 });
    m.set({ paint: DARK }).box(0.03, 0.1, 0.1, { at: [s * 1.54, 1.38, -1.45], bevel: 0 }).box(0.03, 0.1, 0.1, { at: [s * 1.54, 1.38, -0.95], bevel: 0 });
    // Auspuff
    m.set({ paint: DARK }).cylinder(0.11, 0.11, 0.42, 10, { at: [s * 0.78, 1.14, -2.12], rot: [-Math.PI / 2, 0, 0] });
  }
  // Fahrerluke, Winkelspiegel
  m.set({ paint: 'D' }).cylinder(0.26, 0.24, 0.06, 14, { at: [0.42, 1.35, 0.78] });
  m.set({ paint: DARK }).box(0.24, 0.08, 0.08, { at: [0.42, 1.36, 1.08], bevel: 0.02 });
  // Motordeck mit Lüftergittern
  m.set({ paint: 'D' }).box(2.1, 0.05, 1.0, { at: [0, 1.31, -1.62], bevel: 0.02 });
  for (const s of SIDES) {
    m.set({ paint: DARK }).box(0.82, 0.03, 0.74, { at: [s * 0.5, 1.35, -1.62], bevel: 0 });
    m.set({ paint: STEEL });
    for (let i = 0; i < 6; i++) m.box(0.8, 0.035, 0.045, { at: [s * 0.5, 1.365, -1.92 + i * 0.12], rot: [0.5, 0, 0], bevel: 0 });
  }
  // Heckplatte: Kanister, Abschleppseil
  m.set({ paint: 'D' }).box(1.3, 0.3, 0.1, { at: [0, 0.94, -2.33], bevel: 0.03 });
  for (const s of SIDES) m.set({ paint: '#5c5b40' }).box(0.3, 0.36, 0.16, { at: [s * 0.36, 0.95, -2.45], bevel: 0.04 });
  m.set({ paint: STEEL }).rod([-0.9, 1.33, 1.2], [-1.32, 1.4, -0.55], 0.028).rod([-1.32, 1.4, -0.55], [-1.22, 1.36, -0.68], 0.028);
  // Ersatzkettenglieder auf dem Bug
  for (let i = 0; i < 4; i++) m.set({ paint: STEEL }).box(0.26, 0.07, 0.2, { at: [-0.62 + i * 0.29, 1.1, 1.72], rot: [0.42, 0, 0], bevel: 0.02 });
  // Drehkranz
  m.set({ paint: DARK }).cylinder(0.92, 0.88, 0.06, 24, { at: [0, 1.33, TURRET_AT[2]], bevel: 0.01 });
  return m;
}

function buildTurret(): Mesh {
  const m = new Mesh();
  const outline: P2[] = [[-0.98, -0.85], [-0.62, -1.35], [0.62, -1.35], [0.98, -0.85], [1.02, 0.25], [0.46, 1.08], [-0.46, 1.08], [-1.02, 0.25]];
  const roof: P2[] = [[-0.78, -0.82], [-0.52, -1.22], [0.52, -1.22], [0.78, -0.82], [0.76, 0.12], [0.36, 0.62], [-0.36, 0.62], [-0.76, 0.12]];
  m.set({ paint: 'H' }).loft(outline, [0.12, 0.2, 0.2, 0.12, 0.06, 0.1, 0.1, 0.06], roof, [0.66, 0.64, 0.64, 0.66, 0.68, 0.62, 0.62, 0.68], { bevel: 0.06 });
  // Zusatzpanzerung an den Wangen in Teamfarbe
  for (const s of SIDES) {
    m.set({ paint: 'T' }).box(0.07, 0.36, 0.78, { at: [s * 0.86, 0.17, 0.62], rot: [0, -s * 0.59, s * 0.36], bevel: 0.025 });
    m.set({ paint: 'H', shade: 0.95 }).box(0.07, 0.36, 0.42, { at: [s * 1.02, 0.17, 0.0], rot: [0, 0, s * 0.36], bevel: 0.025 });
    m.box(0.07, 0.36, 0.42, { at: [s * 1.0, 0.17, -0.48], rot: [0, 0, s * 0.36], bevel: 0.025 }).set({ shade: 1 });
    // Nebelwurfbecher
    for (let i = 0; i < 4; i++) {
      m.set({ paint: DARK }).cylinder(0.045, 0.05, 0.2, 7, { at: [s * (0.93 + (i % 2) * 0.02), 0.34 + (i >> 1) * 0.1, -0.2 + (i % 2) * 0.13], rot: [0.9, 0, -s * 0.9] });
    }
  }
  // Staukorb am Heck
  m.set({ paint: 'D' }).box(1.3, 0.05, 0.4, { at: [0, 0.2, -1.52], bevel: 0.015 });
  m.set({ paint: STEEL });
  for (const y of [0.34, 0.48]) m.rod([-0.66, y, -1.72], [0.66, y, -1.72], 0.016).rod([-0.66, y, -1.72], [-0.6, y, -1.3], 0.016).rod([0.66, y, -1.72], [0.6, y, -1.3], 0.016);
  for (const x of [-0.66, -0.22, 0.22, 0.66]) m.rod([x, 0.22, -1.72], [x, 0.48, -1.72], 0.016);
  m.set({ paint: '#8a7650' }).cylinder(0.12, 0.12, 0.6, 9, { at: [-0.55, 0.36, -1.53], rot: [0, 0, -Math.PI / 2] });
  m.set({ paint: '#5c5b40' }).box(0.42, 0.24, 0.26, { at: [0.36, 0.25, -1.52], bevel: 0.05 });
  // Kommandantenkuppel mit Winkelspiegeln und MG
  m.set({ paint: 'D' }).cylinder(0.31, 0.29, 0.14, 16, { at: [-0.36, 0.64, -0.36] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    m.set({ paint: DARK }).box(0.13, 0.07, 0.05, { at: [-0.36 + Math.sin(a) * 0.28, 0.71, -0.36 + Math.cos(a) * 0.28], rot: [0, a, 0], bevel: 0 });
  }
  m.set({ paint: 'H' }).cylinder(0.21, 0.19, 0.05, 14, { at: [-0.36, 0.78, -0.36] });
  m.set({ paint: STEEL }).rod([-0.36, 0.78, -0.05], [-0.36, 0.98, -0.02], 0.03);
  m.set({ paint: DARK }).box(0.1, 0.13, 0.44, { at: [-0.36, 0.95, 0.02], bevel: 0.02 }).box(0.13, 0.12, 0.16, { at: [-0.24, 0.94, 0.0], bevel: 0.02 });
  m.cylinder(0.025, 0.022, 0.55, 6, { at: [-0.36, 1.03, 0.22], rot: [Math.PI / 2, 0, 0] });
  // Ladeschützenluke
  m.set({ paint: 'D' }).cylinder(0.25, 0.23, 0.05, 14, { at: [0.36, 0.65, -0.4] });
  m.set({ paint: STEEL }).box(0.2, 0.035, 0.05, { at: [0.36, 0.69, -0.4], bevel: 0 });
  // Richtschützenoptik
  m.set({ paint: 'D' }).box(0.3, 0.2, 0.3, { at: [0.42, 0.62, 0.14], bevel: 0.04 });
  m.set({ paint: '#12313d', glow: 0.12 }).box(0.2, 0.1, 0.02, { at: [0.42, 0.67, 0.3], bevel: 0 }).set({ glow: 0 });
  // Feld in Teamfarbe auf dem Dach, damit man die Seite von oben erkennt
  m.set({ paint: 'T' }).box(1.02, 0.03, 0.3, { at: [0, 0.645, -0.92], bevel: 0.01 });
  // Antennen und Windsensor
  m.set({ paint: DARK }).cylinder(0.045, 0.04, 0.1, 6, { at: [0.62, 0.62, -1.02] }).rod([0.62, 0.7, -1.02], [0.66, 2.05, -1.16], 0.012, 4);
  m.cylinder(0.045, 0.04, 0.1, 6, { at: [-0.62, 0.62, -1.02] }).rod([-0.62, 0.7, -1.02], [-0.64, 1.6, -1.1], 0.012, 4);
  // Blendenlager des Rohrs
  m.set({ paint: 'D' }).box(0.62, 0.4, 0.3, { at: [0, 0.16, 0.98], bevel: 0.05 });
  return m;
}

/** Rohr mit Blende. Gleitet beim Schuss nach hinten. */
function buildBarrel(): Mesh {
  const m = new Mesh();
  const along = { rot: [Math.PI / 2, 0, 0] as const };
  const y = 0.37;
  m.set({ paint: 'H' }).box(0.46, 0.34, 0.34, { at: [0, y - 0.17, 1.2], top: [0.9, 0.86], bevel: 0.05 });
  m.set({ paint: 'D' }).cylinder(0.145, 0.12, 0.3, 14, { at: [0, y, 1.35], ...along });
  m.set({ paint: 'H' }).cylinder(0.1, 0.095, 1.0, 12, { at: [0, y, 1.6], ...along });
  // Rauchabsauger und Wärmeschutz
  m.set({ paint: 'D' }).cylinder(0.135, 0.135, 0.42, 14, { at: [0, y, 2.35], ...along });
  m.set({ paint: 'H' }).cylinder(0.09, 0.082, 1.0, 12, { at: [0, y, 2.77], ...along });
  for (const z of [1.98, 3.12]) m.set({ paint: STEEL }).cylinder(0.108, 0.108, 0.05, 12, { at: [0, y, z], ...along });
  // Mündungsbremse
  m.set({ paint: DARK }).cylinder(0.125, 0.125, 0.14, 12, { at: [0, y, 3.72], ...along });
  m.cylinder(0.085, 0.085, 0.1, 10, { at: [0, y, 3.84], ...along }).cylinder(0.125, 0.12, 0.14, 12, { at: [0, y, 3.92], ...along });
  m.set({ paint: '#0a0a0a' }).cylinder(0.06, 0.06, 0.012, 10, { at: [0, y, 4.055], ...along, bevel: 0 });
  return m;
}

/**
 * Laufwerk. Zusatzwert a = (Art, u, v, Seite):
 * Art 0 = fest, 1 = Rad mit Mitte (u = z, v = y) und Radius in b, 2 = Kettenglied an der Stelle u der Kette.
 */
function buildRunningGear(): { gear: Mesh; path: number[]; length: number } {
  const m = new Mesh();
  const { path, length } = trackPath();
  for (const s of SIDES) {
    WHEELS.forEach(([z, y, r], i) => {
      const drive = i === WHEELS.length - 1;
      const at = (x: number): [number, number, number] => [s * x, y, z];
      const side = { rot: [0, 0, -s * Math.PI / 2] as const };
      m.set({ a: [1, z, y, s], b: [r, 0] });
      m.set({ paint: RUBBER }).cylinder(r, r, 0.36, 14, { at: at(TRACK.x - 0.18), ...side, bevel: 0 });
      m.set({ paint: drive ? STEEL : 'D' }).cylinder(r * 0.74, r * 0.7, 0.05, 12, { at: at(TRACK.x + 0.17), ...side, bevel: 0 });
      m.set({ paint: STEEL }).cylinder(r * 0.3, r * 0.24, 0.06, 8, { at: at(TRACK.x + 0.21), ...side, bevel: 0 });
      // Schrauben, daran sieht man die Drehung
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        m.set({ paint: DARK }).box(0.03, 0.08, 0.08, { at: [s * (TRACK.x + 0.225), y + Math.cos(a) * r * 0.52 - 0.04, z + Math.sin(a) * r * 0.52], bevel: 0 });
      }
    });
    m.set({ a: [0, 0, 0, s], b: [0, 0] });
    m.set({ paint: DARK }).box(0.1, 0.24, 3.7, { at: [s * 0.98, 0.42, 0], bevel: 0 });
    const pitch = length / TRACK.links;
    for (let i = 0; i < TRACK.links; i++) {
      m.set({ a: [2, i / TRACK.links, 0, s], b: [0, 0] });
      // Lokale Achsen: y zeigt von der Kette nach außen, z entlang der Laufrichtung
      m.set({ paint: '#3a3c3d' }).box(TRACK.width, TRACK.thickness * 0.6, pitch * 0.8, { at: [s * TRACK.x, -TRACK.thickness * 0.6, 0], bevel: 0 });
      m.set({ paint: '#55585a' }).box(TRACK.width * 0.94, TRACK.thickness * 0.55, pitch * 0.32, { at: [s * TRACK.x, 0, 0], bevel: 0 });
    }
  }
  return { gear: m, path, length };
}

/** Umriss der Kette als 64 Punkte (z, y) mit gleichem Abstand. */
function trackPath(): { path: number[]; length: number } {
  const points: P2[] = [];
  for (const [z, y, r] of WHEELS) {
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const R = r + TRACK.thickness;
      points.push([z + Math.cos(a) * R, y + Math.sin(a) * R]);
    }
  }
  const outline = convexHull(points);
  const lengths = outline.map((p, i) => Math.hypot(p[0] - outline[(i + 1) % outline.length]![0], p[1] - outline[(i + 1) % outline.length]![1]));
  const length = lengths.reduce((a, b) => a + b, 0);
  const path: number[] = [];
  let i = 0;
  let start = 0;
  for (let k = 0; k < 64; k++) {
    const at = (k / 64) * length;
    while (start + lengths[i]! < at) start += lengths[i++]!;
    const t = (at - start) / lengths[i]!;
    const [p, q] = [outline[i]!, outline[(i + 1) % outline.length]!];
    path.push(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t);
  }
  return { path, length };
}

function convexHull(points: P2[]): P2[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: P2[]): P2[] => {
    const out: P2[] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out.at(-2)!, out.at(-1)!];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half(sorted.reverse())];
}
