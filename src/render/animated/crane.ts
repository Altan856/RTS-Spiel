/** Bewegung des Baukrans, berechnet allein aus dem Baufortschritt. */
import { clamp, lerp, lerpAngle, smoothstep } from '../../core/math';
import { CRANE, LIFTS } from '../../data/construction';

export interface CraneState {
  /** Richtung des Auslegers und Abstand der Laufkatze vom Mast. */
  angle: number;
  reach: number;
  /** Höhe des Hakens über dem Boden. */
  hookY: number;
  /** Hängt gerade ein Teil am Haken? */
  loaded: boolean;
}

const polar = (x: number, z: number): { angle: number; reach: number } => ({
  angle: Math.atan2(x - CRANE.x, z - CRANE.z),
  reach: Math.hypot(x - CRANE.x, z - CRANE.z),
});
const REST = { angle: 0, reach: 2.2 };

/**
 * Jeder Hub: leer zum Stapel schwenken, senken, anheben, zum Turm schwenken, absetzen.
 * `null`, solange der Kran noch nicht steht oder schon abgebaut wird.
 */
export function craneAt(progress: number): CraneState | null {
  if (progress < CRANE.rises[1] || progress >= CRANE.leaves[0]) return null;
  const next = LIFTS.findIndex((l) => progress < l.lands);
  const before = next < 0 ? LIFTS.at(-1)! : LIFTS[next - 1];
  const from = before ? polar(before.x, before.z) : REST;
  const startY = before ? before.y + CRANE.sling : CRANE.carryHeight;
  const start = before ? before.lands : CRANE.rises[1];
  if (next < 0) {
    // Fertig: Haken hoch und Ausleger zurück in die Mitte
    const t = smoothstep(start, CRANE.leaves[0], progress);
    return { angle: lerpAngle(from.angle, REST.angle, t), reach: lerp(from.reach, REST.reach, t), hookY: lerp(startY, CRANE.carryHeight, Math.min(1, t * 2)), loaded: false };
  }
  const lift = LIFTS[next]!;
  const t = (progress - start) / (lift.lands - start);
  const pile = polar(lift.fromX, lift.fromZ);
  const goal = polar(lift.x, lift.z);
  const phase = (a: number, b: number): number => smoothstep(a, b, t);
  const pickup = CRANE.sling + 0.25;
  if (t < 0.45) {
    const swing = phase(0.08, 0.36);
    const y = lerp(lerp(startY, CRANE.carryHeight, phase(0, 0.2)), pickup, phase(0.22, 0.45));
    return { angle: lerpAngle(from.angle, pile.angle, swing), reach: lerp(from.reach, pile.reach, swing), hookY: y, loaded: false };
  }
  const swing = phase(0.55, 0.85);
  const y = lerp(lerp(pickup, CRANE.carryHeight + 0.9, phase(0.45, 0.72)), lift.y + CRANE.sling, phase(0.76, 1));
  return { angle: lerpAngle(pile.angle, goal.angle, swing), reach: lerp(pile.reach, goal.reach, swing), hookY: clamp(y, 0, CRANE.height - 0.3), loaded: true };
}
