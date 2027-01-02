/**
 * Linien am Boden für die Zeichenebene über dem Spiel. Sie werden vorn an der Kamera und am Bildrand abgeschnitten.
 * Ohne das landen Punkte hinter der Kamera Hunderttausende Bildpunkte weit draußen, und der Browser malt dort unzählige unsichtbare Striche: 2 statt 60 Bilder je Sekunde.
 */
import type { Camera } from 'three';
import { Vector3 } from 'three';

export type Spot = readonly [x: number, y: number, z: number];
interface View { camera: Camera; width: number; height: number }

/** So nah vor der Kamera wird abgeschnitten, und so weit darf eine Linie über den Rand ragen. */
const NEAR = 1;
const RIM = 40;
const a = new Vector3();
const b = new Vector3();

/** Teil einer Strecke innerhalb des Bildes, null = liegt ganz außerhalb. */
export function clipToScreen(x0: number, y0: number, x1: number, y1: number, width: number, height: number): [number, number, number, number] | null {
  const [dx, dy] = [x1 - x0, y1 - y0];
  let [from, to] = [0, 1];
  for (const [p, q] of [[-dx, x0 + RIM], [dx, width + RIM - x0], [-dy, y0 + RIM], [dy, height + RIM - y0]] as const) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const t = q / p;
    if (p < 0) from = Math.max(from, t);
    else to = Math.min(to, t);
    if (from > to) return null;
  }
  return [x0 + dx * from, y0 + dy * from, x0 + dx * to, y0 + dy * to];
}

/** Hängt die Punkte als Linienzug an den aktuellen Pfad. Danach nur noch `stroke` aufrufen. */
export function traceGround(ctx: CanvasRenderingContext2D, view: View, spots: readonly Spot[], closed = false): void {
  const { camera, width, height } = view;
  let [lastX, lastY] = [NaN, NaN];
  const count = closed ? spots.length : spots.length - 1;
  for (let i = 0; i < count; i++) {
    a.set(...spots[i]!).applyMatrix4(camera.matrixWorldInverse);
    b.set(...spots[(i + 1) % spots.length]!).applyMatrix4(camera.matrixWorldInverse);
    if (a.z > -NEAR && b.z > -NEAR) continue;
    if (a.z > -NEAR) a.lerp(b, (-NEAR - a.z) / (b.z - a.z));
    else if (b.z > -NEAR) b.lerp(a, (-NEAR - b.z) / (a.z - b.z));
    a.applyMatrix4(camera.projectionMatrix);
    b.applyMatrix4(camera.projectionMatrix);
    const cut = clipToScreen(((a.x + 1) * width) / 2, ((1 - a.y) * height) / 2, ((b.x + 1) * width) / 2, ((1 - b.y) * height) / 2, width, height);
    if (!cut) continue;
    if (Math.abs(cut[0] - lastX) > 0.01 || Math.abs(cut[1] - lastY) > 0.01) ctx.moveTo(cut[0], cut[1]);
    ctx.lineTo(cut[2], cut[3]);
    [lastX, lastY] = [cut[2], cut[3]];
  }
}
