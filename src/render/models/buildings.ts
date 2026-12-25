/** Modelle der Gebäude. Das Tor zeigt nach +z. */
import * as THREE from 'three';
import type { BuildingType } from '../../data/buildings';
import { CONCRETE, DARK, GLASS, LIGHT_METAL, SIGNAL, STEEL, WINDOW, ModelBuilder } from './builder';
import type { ModelFactory } from './index';

export const BUILDING_MODELS: Record<BuildingType, ModelFactory> = {
  hq(t) {
    const body = new ModelBuilder(t);
    body
      .box(7.6, 0.35, 7.6, 0, -0.1, 0, CONCRETE)
      .box(5.6, 3, 4.6, -0.4, 0.2, -0.8, 'H')
      .box(3.4, 1.7, 3, -1.1, 3.1, -1, 'H')
      .box(5.7, 0.35, 4.7, -0.4, 2.2, -0.8, 'T', { tx: 1, tz: 1 })
      .box(2.6, 0.55, 0.1, -1.1, 3.7, 0.42, WINDOW)
      .box(4.4, 0.5, 0.1, -0.4, 1.1, 1.45, WINDOW)
      .box(1.4, 1.7, 0.2, -0.4, 0.2, 1.5, DARK)
      .box(1.9, 1.8, 2.2, 2.5, 0.2, 1.7, 'D')
      .box(1.95, 0.2, 2.25, 2.5, 1.6, 1.7, 'T')
      .cylinder(0.08, 0.12, 4, -2.4, 5.8, -2, STEEL, { segments: 6 })
      .box(1.3, 0.7, 0.05, -1.72, 7, -2, 'T', { tx: 1, tz: 1 })
      .cylinder(0.9, 1, 1.2, 1.4, 3.6, -1.6, 'D');
    for (const [x, z] of [
      [-3.4, 3.2],
      [3.4, 3.4],
      [3.4, -3.4],
      [-3.4, -3.4],
    ])
      body.box(0.5, 1, 0.5, x, 0.2, z, LIGHT_METAL).box(0.3, 0.16, 0.3, x, 1.2, z, WINDOW);
    const top = new ModelBuilder(t);
    top
      .cylinder(0.12, 0.12, 1, 0, 0.3, 0, STEEL)
      .add(new THREE.SphereGeometry(1.5, 14, 6, 0, 2 * Math.PI, 0, 0.9), 0, 1.5, -1.1, LIGHT_METAL, {
        rx: -1.1,
        smooth: true,
      })
      .add(new THREE.SphereGeometry(1.48, 14, 6, 0, 2 * Math.PI, 0, 0.9).scale(-1, 1, 1), 0, 1.52, -1.06, 'D', {
        rx: -1.1,
      })
      .cylinder(0.05, 0.05, 1.2, 0, 1.2, 0.1, STEEL, { rx: 1.1, segments: 5 });
    return { body: body.build(), top: top.build(), pivot: [1.4, 4.2, -1.6], motion: 'spin' };
  },
  kraftwerk(t) {
    const body = new ModelBuilder(t);
    body.box(5.6, 0.3, 5.6, 0, -0.1, 0, CONCRETE);
    for (const x of [-1.35, 1.35]) {
      body
        .cylinder(0.85, 1.25, 2.6, x, 1.5, -1, CONCRETE, { segments: 18 })
        .cylinder(1.02, 0.85, 1.6, x, 3.6, -1, CONCRETE, { segments: 18 })
        .cylinder(1.05, 1.03, 0.3, x, 4, -1, 'T', { segments: 18 })
        .cylinder(0.9, 0.9, 0.1, x, 4.38, -1, DARK, { segments: 18 });
    }
    body
      .box(4.4, 1.6, 1.9, 0, 0.2, 1.5, 'H')
      .box(4.46, 0.25, 1.95, 0, 1.25, 1.5, 'T', { tx: 1 })
      .box(0.9, 0.5, 0.1, -1.2, 0.7, 2.45, WINDOW)
      .box(0.9, 0.5, 0.1, 1.2, 0.7, 2.45, WINDOW)
      .cylinder(0.2, 0.2, 3, 0, 1, 0.2, STEEL, { rx: Math.PI / 2 });
    return { body: body.build() };
  },
  raffinerie(t) {
    const body = new ModelBuilder(t);
    body
      .box(7.6, 0.3, 7.6, 0, -0.1, 0, CONCRETE)
      .box(3.6, 3, 4.4, -1.8, 0.2, -1.2, 'H')
      .box(3.66, 0.35, 4.46, -1.8, 2.3, -1.2, 'T', { tx: 1, tz: 1 })
      .cylinder(1.3, 1.3, 3.6, 1.9, 2, -2, LIGHT_METAL, { segments: 18 })
      .sphere(1.3, 1.9, 3.8, -2, LIGHT_METAL, true)
      .cylinder(1.33, 1.33, 0.4, 1.9, 2.6, -2, 'T', { segments: 18 })
      .cylinder(0.9, 0.9, 2.6, 1.9, 1.5, 0.5, LIGHT_METAL, { segments: 16 })
      .cylinder(0.32, 0.42, 5.6, -3, 3, -2.8, STEEL)
      .cylinder(0.36, 0.36, 0.4, -3, 5.5, -2.8, 'T')
      .box(3.4, 0.25, 2.4, 0, 0.2, 2.6, STEEL)
      .box(3.4, 0.1, 0.35, 0, 0.42, 3.5, SIGNAL)
      .box(0.3, 2, 0.3, -1.8, 0.2, 2.2, LIGHT_METAL)
      .box(0.3, 2, 0.3, 1.8, 0.2, 2.2, LIGHT_METAL)
      .box(4, 0.35, 0.6, 0, 2.2, 2.2, 'T')
      .box(1.6, 0.5, 0.1, -1.8, 1, 1, WINDOW)
      .cylinder(0.16, 0.16, 3, 0.3, 2.6, -1.6, STEEL, { rz: Math.PI / 2 });
    return { body: body.build() };
  },
  kaserne(t) {
    const body = new ModelBuilder(t);
    body
      .box(5.6, 0.3, 5.6, 0, -0.1, 0, CONCRETE)
      .box(4.8, 1.8, 2.4, 0, 0.2, -1.2, 'H')
      .add(new THREE.CylinderGeometry(1.3, 1.3, 4.7, 16, 1, false, -Math.PI / 2, Math.PI), 0, 1.9, -1.2, 'D', {
        rz: Math.PI / 2,
        ry: 0,
      })
      .box(1.1, 1.5, 0.2, 0, 0.2, 0.05, DARK)
      .box(0.8, 0.5, 0.1, -1.5, 0.95, 0.04, WINDOW)
      .box(0.8, 0.5, 0.1, 1.5, 0.95, 0.04, WINDOW)
      .box(4.85, 0.25, 2.45, 0, 1.6, -1.2, 'T', { tx: 1, tz: 1 })
      .cylinder(0.06, 0.08, 3.8, 2.1, 2, 1.8, STEEL, { segments: 6 })
      .box(1.2, 0.7, 0.05, 1.48, 3.1, 1.8, 'T', { tx: 1, tz: 1 });
    for (let i = 0; i < 5; i++) body.box(0.7, 0.45, 0.45, -2.3 + i * 0.72, 0.2, 2.3, '#b99b6b', { tx: 0.85, tz: 0.8 });
    return { body: body.build() };
  },
  fabrik(t) {
    const body = new ModelBuilder(t);
    body
      .box(7.6, 0.3, 7.6, 0, -0.1, 0, CONCRETE)
      .box(6.8, 3, 5.4, 0, 0.2, -0.9, 'H', { tx: 1, tz: 1 })
      .box(3.6, 2.5, 0.2, 0, 0.2, 1.82, DARK)
      .box(4, 0.4, 0.5, 0, 2.65, 1.85, 'T');
    for (let i = 0; i < 3; i++)
      body
        .box(2.1, 1.1, 5.2, -2.25 + i * 2.25, 3.2, -0.9, 'D', { tx: 0.3, tz: 1, sz: 0 })
        .box(0.06, 0.5, 4.4, -1.6 + i * 2.25, 3.4, -0.9, WINDOW, { rz: 0.7, tx: 1 });
    body.box(6.86, 0.3, 5.46, 0, 2.3, -0.9, 'T', { tx: 1, tz: 1 }).box(3.4, 0.06, 2, 0, 0.22, 2.7, STEEL);
    for (const s of [-1, 1])
      body.box(0.3, 0.07, 2, s * 1.5, 0.26, 2.7, SIGNAL).cylinder(0.36, 0.44, 2.6, s * 2.9, 4.2, -2.7, STEEL);
    return { body: body.build() };
  },
  turm(t) {
    const body = new ModelBuilder(t);
    body
      .box(3.7, 0.4, 3.7, 0, -0.1, 0, CONCRETE)
      .box(2.7, 2.6, 2.7, 0, 0.3, 0, 'H', { tx: 0.66, tz: 0.66 })
      .box(2.2, 0.4, 2.2, 0, 2.7, 0, 'T', { tx: 1, tz: 1 })
      .box(0.6, 0.9, 0.1, 0, 0.3, 1.32, DARK, { rx: -0.16 });
    const top = new ModelBuilder(t);
    top
      .cylinder(0.85, 1, 0.3, 0, 0.1, 0, 'D', { segments: 16 })
      .box(1.6, 0.95, 1.8, 0, 0.2, -0.1, 'H', { tx: 0.75, tz: 0.7 })
      .box(1.64, 0.2, 0.6, 0, 0.5, -0.5, 'T', { tx: 1 })
      .cylinder(0.13, 0.16, 2.4, -0.32, 0.7, 1.6, DARK, { rx: Math.PI / 2 })
      .cylinder(0.13, 0.16, 2.4, 0.32, 0.7, 1.6, DARK, { rx: Math.PI / 2 });
    return { body: body.build(), top: top.build(), pivot: [0, 3.1, 0], motion: 'turret' };
  },
  labor(t) {
    const body = new ModelBuilder(t);
    body
      .box(5.6, 0.3, 5.6, 0, -0.1, 0, CONCRETE)
      .box(4.6, 1.7, 4.4, 0, 0.2, -0.3, 'H')
      .sphere(1.75, -0.4, 1.8, -0.4, GLASS, true)
      .cylinder(1.85, 1.9, 0.3, -0.4, 1.95, -0.4, 'T', { segments: 18 })
      .box(1.2, 3.6, 1.2, 1.6, 0.2, -1.6, 'D')
      .box(1.25, 0.3, 1.25, 1.6, 3.2, -1.6, 'T', { tx: 1, tz: 1 })
      .box(3, 0.45, 0.1, 0, 0.9, 1.9, WINDOW)
      .box(1, 1.2, 0.1, 1.4, 0.2, 1.92, DARK);
    const top = new ModelBuilder(t);
    top
      .cylinder(0.08, 0.08, 1, 0, 0.3, 0, STEEL)
      .box(2.4, 0.6, 0.12, 0, 0.7, 0, LIGHT_METAL)
      .box(0.3, 0.3, 0.3, 0, 0.45, 0, DARK);
    return { body: body.build(), top: top.build(), pivot: [1.6, 3.9, -1.6], motion: 'spin' };
  },
};
