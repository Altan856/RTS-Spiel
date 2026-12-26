/** Bewegung des Baukrans, berechnet allein aus dem Baufortschritt. */
import { clamp, lerp, lerpAngle, smoothstep } from '../../core/math';
import { CRANE, type CraneLift, type SiteDef } from '../../data/construction';

export interface CraneState {
  /** Richtung des Auslegers und Abstand der Laufkatze vom Mast. */
  angle: number;
  reach: number;
  /** Höhe des Hakens über dem Boden. */
  hookY: number;
  /** Was gerade am Haken hängt, und der Abstand zwischen Haken und Unterkante der Last. */
  load: CraneLift['load'] | null;
  sling: number;
}

const REST = { angle: 0, reach: 2.2 };
/** Radar und Geschützturm sind höher als Träger, ihr Seil muss länger sein. */
const slingOf = (l: CraneLift): number => (l.load === 'top' ? CRANE.sling + 0.9 : CRANE.sling);

/**
 * Jeder Hub: leer zum Stapel schwenken, senken, anheben, zum Ziel schwenken, absetzen.
 * `null`, solange der Kran noch nicht steht oder schon abgebaut wird.
 */
export function craneAt(progress: number, site: SiteDef): CraneState | null {
  if (progress < CRANE.rises[1] || progress >= CRANE.leaves[0]) return null;
  const { crane, lifts } = site;
  const polar = (x: number, z: number): { angle: number; reach: number } => ({
    angle: Math.atan2(x - crane.x, z - crane.z),
    reach: Math.hypot(x - crane.x, z - crane.z),
  });
  const carry = crane.height - (CRANE.height - CRANE.carryHeight);
  const next = lifts.findIndex((l) => progress < l.lands);
  const before = next < 0 ? lifts.at(-1)! : lifts[next - 1];
  const from = before ? polar(before.x, before.z) : REST;
  const startY = before ? before.y + slingOf(before) : carry;
  const start = before ? before.lands : CRANE.rises[1];
  if (next < 0) {
    // Fertig: Haken hoch und Ausleger zurück in die Mitte
    const t = smoothstep(start, CRANE.leaves[0], progress);
    return { angle: lerpAngle(from.angle, REST.angle, t), reach: lerp(from.reach, REST.reach, t), hookY: lerp(startY, carry, Math.min(1, t * 2)), load: null, sling: 0 };
  }
  const lift = lifts[next]!;
  const sling = slingOf(lift);
  const t = (progress - start) / (lift.lands - start);
  const pile = polar(lift.fromX, lift.fromZ);
  const goal = polar(lift.x, lift.z);
  const phase = (a: number, b: number): number => smoothstep(a, b, t);
  const pickup = sling + 0.25;
  if (t < 0.45) {
    const swing = phase(0.08, 0.36);
    const y = lerp(lerp(startY, carry, phase(0, 0.2)), pickup, phase(0.22, 0.45));
    return { angle: lerpAngle(from.angle, pile.angle, swing), reach: lerp(from.reach, pile.reach, swing), hookY: y, load: null, sling };
  }
  const swing = phase(0.55, 0.85);
  const y = lerp(lerp(pickup, carry + 0.9, phase(0.45, 0.72)), lift.y + sling, phase(0.76, 1));
  return { angle: lerpAngle(pile.angle, goal.angle, swing), reach: lerp(pile.reach, goal.reach, swing), hookY: clamp(y, 0, crane.height - 0.3), load: lift.load, sling };
}
