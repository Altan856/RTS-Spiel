import { PerspectiveCamera } from 'three';
import { expect, it } from 'vitest';
import { clipToScreen, type Spot, traceGround } from '../src/render/groundLine';

it('schneidet Linien am Bildrand ab, damit keine gestrichelte Linie das Spiel ausbremst', () => {
  const camera = new PerspectiveCamera(40, 2, 1, 900);
  const view = { camera, width: 1400, height: 700 };
  let drawn = 0;
  let far = 0;
  const point = (x: number, y: number): void => {
    drawn++;
    far = Math.max(far, Math.abs(x), Math.abs(y));
  };
  const ctx = { moveTo: point, lineTo: point } as unknown as CanvasRenderingContext2D;
  // Kamera wandert über den Kreis hinweg, einmal liegt er vor, einmal unter und einmal hinter ihr
  for (let shift = -80; shift <= 80; shift += 4) {
    camera.position.set(shift, 30, 25);
    camera.lookAt(shift, 0, 0);
    camera.updateMatrixWorld();
    for (const radius of [9, 40]) traceGround(ctx, view, Array.from({ length: 48 }, (_, i): Spot => [Math.cos((i / 24) * Math.PI) * radius, 0.2, Math.sin((i / 24) * Math.PI) * radius]), true);
  }
  expect(drawn).toBeGreaterThan(100);
  expect(far).toBeLessThan(1500);
  expect(clipToScreen(-9000, 350, 9000, 350, 1400, 700)).toEqual([-40, 350, 1440, 350]);
  expect(clipToScreen(-9000, -500, 9000, -500, 1400, 700)).toBeNull();
});
