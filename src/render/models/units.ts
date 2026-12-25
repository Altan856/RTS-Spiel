/** Modelle der Einheiten. Vorne ist +z. */
import * as THREE from 'three';
import type { UnitType } from '../../data/units';
import { DARK, GLASS, LIGHT_METAL, SIGNAL, STEEL, WINDOW, ModelBuilder } from './builder';
import type { ModelFactory } from './index';

/** Zwei Ketten mit Laufrollen im Abstand w. */
function tracks(m: ModelBuilder, w: number, l: number, r = 0.46): ModelBuilder {
  for (const s of [-1, 1]) {
    m.box(0.72, r * 1.9, l, s * w, 0.08, 0, DARK, { tx: 1, tz: 0.84 });
    m.box(0.8, 0.14, l * 0.98, s * w, r * 2 - 0.02, 0, 'D', { tx: 1 });
    for (let i = 0; i < 5; i++)
      m.cylinder(r * 0.62, r * 0.62, 0.8, s * w, r * 0.95, (i - 2) * l * 0.18, STEEL, {
        rz: Math.PI / 2,
        segments: 10,
      });
  }
  return m;
}

/** Räderpaare an den Stellen zs. */
function wheels(m: ModelBuilder, w: number, zs: number[], r: number): ModelBuilder {
  for (const z of zs)
    for (const s of [-1, 1]) {
      m.cylinder(r, r, 0.5, s * w, r, z, DARK, { rz: Math.PI / 2 });
      m.cylinder(r * 0.5, r * 0.5, 0.54, s * w, r, z, LIGHT_METAL, { rz: Math.PI / 2, segments: 8 });
    }
  return m;
}

/** Soldat mit Gewehr oder Raketenwerfer. */
function soldier(m: ModelBuilder, launcher: boolean): ModelBuilder {
  m.box(0.26, 0.7, 0.3, -0.18, 0, 0.1, 'D')
    .box(0.26, 0.7, 0.3, 0.18, 0, -0.12, 'D')
    .box(0.66, 0.72, 0.42, 0, 0.66, 0, 'T', { tx: 1.05 })
    .box(0.5, 0.5, 0.26, 0, 0.76, -0.32, STEEL)
    .sphere(0.25, 0, 1.6, 0, '#d9a878')
    .sphere(0.31, 0, 1.64, 0, 'H', true)
    .box(0.2, 0.2, 0.62, -0.36, 1.0, 0.24, 'D', { rx: 0.1 })
    .box(0.2, 0.2, 0.62, 0.34, 1.0, 0.28, 'D', { rx: 0.1 });
  if (launcher)
    m.cylinder(0.15, 0.15, 1.9, 0.38, 1.42, 0.2, STEEL, { rx: Math.PI / 2 }).cylinder(
      0.2,
      0.13,
      0.3,
      0.38,
      1.42,
      1.2,
      'T',
      { rx: Math.PI / 2 },
    );
  else m.box(0.1, 0.17, 1.25, 0.12, 1.02, 0.72, DARK);
  return m;
}

export const UNIT_MODELS: Record<UnitType, ModelFactory> = {
  schuetze: (t) => ({ body: soldier(new ModelBuilder(t), false).build() }),
  rakete: (t) => ({ body: soldier(new ModelBuilder(t), true).build() }),
  fuchs(t) {
    const body = wheels(new ModelBuilder(t), 1, [-1.15, 1.2], 0.55);
    body
      .box(1.9, 0.55, 3.7, 0, 0.5, 0, 'H', { tx: 0.9, tz: 0.95 })
      .box(1.7, 0.62, 1.8, 0, 1.02, -0.25, 'H', { tx: 0.78, tz: 0.68 })
      .box(1.5, 0.34, 0.1, 0, 1.12, 0.52, GLASS, { rx: -0.5 })
      .box(1.94, 0.16, 1.1, 0, 0.92, 1.2, 'T', { tx: 0.9 })
      .box(0.3, 0.18, 0.08, -0.6, 0.72, 1.84, WINDOW)
      .box(0.3, 0.18, 0.08, 0.6, 0.72, 1.84, WINDOW)
      .cylinder(0.4, 0.4, 0.5, 0, 1.15, -1.75, DARK, { rx: Math.PI / 2 })
      .box(1.96, 0.12, 0.5, 0, 0.92, -1.5, 'T');
    const top = new ModelBuilder(t);
    top
      .cylinder(0.42, 0.5, 0.26, 0, 0.1, 0, 'D')
      .box(0.5, 0.36, 0.6, 0, 0.18, 0, 'T')
      .cylinder(0.07, 0.07, 1.5, -0.13, 0.4, 0.95, DARK, { rx: Math.PI / 2 })
      .cylinder(0.07, 0.07, 1.5, 0.13, 0.4, 0.95, DARK, { rx: Math.PI / 2 })
      .box(0.26, 0.3, 0.5, 0.4, 0.16, 0, STEEL);
    return { body: body.build(), top: top.build(), pivot: [0, 1.62, -0.3], motion: 'turret' };
  },
  bulle(t) {
    const body = tracks(new ModelBuilder(t), 1.2, 4.5);
    body
      .box(2, 0.8, 4.2, 0, 0.5, 0, 'H', { tz: 0.78 })
      .box(2.9, 0.22, 3.7, 0, 1.12, -0.1, 'H', { tz: 0.95 })
      .box(1.6, 0.12, 1, 0, 1.33, -1.35, STEEL)
      .box(2.94, 0.2, 0.7, 0, 1.16, 1.3, 'T')
      .box(0.28, 0.18, 0.1, -0.9, 0.95, 1.98, WINDOW)
      .box(0.28, 0.18, 0.1, 0.9, 0.95, 1.98, WINDOW)
      .cylinder(0.16, 0.16, 0.7, -0.9, 1.35, -2, DARK, { rx: Math.PI / 2 })
      .cylinder(0.16, 0.16, 0.7, 0.9, 1.35, -2, DARK, { rx: Math.PI / 2 });
    const top = new ModelBuilder(t);
    top
      .cylinder(0.85, 0.95, 0.2, 0, 0.06, 0, 'D', { segments: 16 })
      .box(1.9, 0.72, 2.2, 0, 0.12, -0.1, 'H', { tx: 0.72, tz: 0.66, sz: -0.08 })
      .box(1.95, 0.2, 0.9, 0, 0.24, -0.72, 'T', { tx: 0.95 })
      .box(0.7, 0.42, 0.5, 0, 0.28, 0.92, 'D')
      .cylinder(0.13, 0.17, 2.7, 0, 0.5, 2.2, STEEL, { rx: Math.PI / 2 })
      .cylinder(0.21, 0.21, 0.42, 0, 0.5, 3.45, DARK, { rx: Math.PI / 2 })
      .cylinder(0.3, 0.34, 0.24, -0.35, 0.92, -0.3, 'D')
      .cylinder(0.03, 0.03, 1.4, 0.6, 1.4, -0.8, DARK, { segments: 5 });
    return { body: body.build(), top: top.build(), pivot: [0, 1.36, -0.15], motion: 'turret' };
  },
  sammler(t) {
    const body = wheels(new ModelBuilder(t), 1.25, [-1.7, -0.3, 1.6], 0.66);
    body
      .box(2.2, 0.5, 5, 0, 0.62, 0, 'D')
      .box(2.4, 1.3, 1.4, 0, 1, 1.7, 'T', { tz: 0.75, sz: -0.12 })
      .box(2, 0.5, 0.1, 0, 1.55, 2.33, GLASS, { rx: -0.22 })
      .box(2.7, 1.35, 3.2, 0, 1.05, -0.85, 'H', { tx: 1.12, tz: 1.08 })
      .box(2.5, 0.1, 2.9, 0, 2.36, -0.85, DARK)
      .box(2.75, 0.18, 0.3, 0, 1.5, -0.85, 'T', { tx: 1 })
      .box(2.2, 0.3, 0.6, 0, 0.35, 2.75, SIGNAL)
      .box(0.3, 0.2, 0.08, -0.8, 1.1, 2.42, WINDOW)
      .box(0.3, 0.2, 0.08, 0.8, 1.1, 2.42, WINDOW);
    const top = new ModelBuilder(t);
    top
      .add(new THREE.OctahedronGeometry(0.8), -0.4, 0.2, 0.5, '#2fb5a0')
      .add(new THREE.OctahedronGeometry(0.9), 0.4, 0.25, -0.4, '#ef8a4c')
      .add(new THREE.OctahedronGeometry(0.6), -0.5, 0.2, -1, '#2fb5a0');
    return { body: body.build(), top: top.build(), pivot: [0, 2.2, -0.7], motion: 'cargo' };
  },
  haubitze(t) {
    const body = tracks(new ModelBuilder(t), 1.15, 4.6);
    body
      .box(2.1, 0.75, 4.4, 0, 0.5, 0, 'H', { tz: 0.82 })
      .box(2.7, 0.2, 4, 0, 1.1, 0, 'H')
      .box(1.5, 0.7, 1, 0, 1.25, 1.35, 'T', { tz: 0.6 })
      .box(1.2, 0.25, 0.08, 0, 1.5, 1.82, GLASS, { rx: -0.3 })
      .box(2.2, 0.6, 0.3, 0, 0.3, -2.4, STEEL);
    const top = new ModelBuilder(t);
    top
      .box(1.9, 0.9, 1.7, 0, 0.1, -0.5, 'H', { tx: 0.8, tz: 0.7 })
      .box(1.94, 0.18, 0.5, 0, 0.4, -0.8, 'T', { tx: 1 })
      .cylinder(0.16, 0.24, 4.6, 0, 1.55, 1.4, STEEL, { rx: Math.PI / 2 - 0.42 })
      .cylinder(0.27, 0.27, 0.5, 0, 2.42, 3.35, DARK, { rx: Math.PI / 2 - 0.42 })
      .box(0.6, 0.6, 0.9, 0, 0.5, 0.2, 'D', { rx: -0.42 });
    return { body: body.build(), top: top.build(), pivot: [0, 1.25, -0.6], motion: 'turret' };
  },
  falke(t) {
    const body = new ModelBuilder(t);
    body
      .box(1.15, 1.1, 2.9, 0, 0, 0.2, 'H', { tx: 0.7, tz: 0.8 })
      .box(0.9, 0.7, 1.1, 0, 0.32, 1.5, GLASS, { tx: 0.6, tz: 0.5, sz: -0.2 })
      .box(0.4, 0.42, 3.2, 0, 0.45, -2.5, 'H', { tx: 0.7 })
      .box(0.12, 1.2, 0.7, 0, 0.6, -4, 'T', { sz: -0.3 })
      .box(1.4, 0.1, 0.5, 0, 0.7, -3.8, 'T')
      .box(3.2, 0.14, 0.8, 0, 0.35, 0, 'D')
      .cylinder(0.26, 0.26, 1.3, -1.45, 0.2, 0.1, STEEL, { rx: Math.PI / 2 })
      .cylinder(0.26, 0.26, 1.3, 1.45, 0.2, 0.1, STEEL, { rx: Math.PI / 2 })
      .box(1.18, 0.2, 1, 0, 0.55, -0.4, 'T', { tx: 0.8 })
      .cylinder(0.12, 0.12, 0.5, 0, 1.25, 0, DARK)
      .cylinder(0.07, 0.07, 1.1, 0, -0.05, 1.7, DARK, { rx: Math.PI / 2 });
    const top = new ModelBuilder(t);
    top.box(7, 0.05, 0.26, 0, 0, 0, STEEL).box(0.26, 0.05, 7, 0, 0, 0, STEEL).cylinder(0.22, 0.22, 0.18, 0, 0, 0, DARK);
    return { body: body.build(), top: top.build(), pivot: [0, 1.5, 0], motion: 'rotor' };
  },
};
