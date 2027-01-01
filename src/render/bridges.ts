/** Hohe Schiffsmasten fahren unter Brücken ein: Der Shader hält alles, was unter einer Fahrbahn steht, darunter. */
import * as THREE from 'three';
import { SPAN } from '../data/map';
import { spanHeight, spanPoint } from '../map/roads';
import { CELL, SPANS } from '../map/terrain';
import type { Deform } from './fog';

/** So viele Brücken kennt der Shader höchstens. */
const MOST = 10;
const lines = { value: Array.from({ length: MOST }, () => new THREE.Vector4(0, 0, 1, 0)) };
/** Halbe Breite und Höhe, die frei bleibt. Breite 0 = keine Brücke. */
const rooms = { value: Array.from({ length: MOST }, () => new THREE.Vector2(0, 99)) };

/** Nach jedem Kartenwechsel aufrufen. */
export function placeBridges(): void {
  for (let i = 0; i < MOST; i++) {
    const b = SPANS[i];
    if (!b) {
      rooms.value[i]!.set(0, 99);
      continue;
    }
    const [from, to] = [spanPoint(b, b.wet[0]), spanPoint(b, b.wet[1])];
    lines.value[i]!.set(from.x * CELL, from.z * CELL, to.x * CELL, to.z * CELL);
    rooms.value[i]!.set(b.half * CELL, spanHeight(b, b.wet[0] + (b.wet[1] - b.wet[0]) * SPAN.tower) - SPAN.clear - 0.3);
  }
}

export const ducking: Deform = {
  key: 'mast',
  uniforms: { bridgeLine: lines, bridgeRoom: rooms },
  code: `
    uniform vec4 bridgeLine[${MOST}];
    uniform vec2 bridgeRoom[${MOST}];
    void deform(inout vec3 p, inout vec3 n) {
      #ifdef USE_INSTANCING
      if (p.y < 2.) return;
      vec4 at = instanceMatrix * vec4(p, 1.);
      float most = 99.;
      for (int i = 0; i < ${MOST}; i++) {
        if (bridgeRoom[i].x <= 0.) continue;
        vec2 a = bridgeLine[i].xy, ab = bridgeLine[i].zw - a;
        float t = clamp(dot(at.xz - a, ab) / dot(ab, ab), 0., 1.);
        float away = distance(at.xz, a + ab * t) - bridgeRoom[i].x;
        most = min(most, bridgeRoom[i].y + max(0., away - 1.5) * 1.6);
      }
      p.y -= max(0., at.y - most) / length(instanceMatrix[1].xyz);
      #endif
    }`,
};
