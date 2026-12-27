import { describe, expect, it } from 'vitest';
import { Benchmark } from '../src/app/benchmark';
import { averageFps, FrameStats, onePercentLow } from '../src/app/frameStats';
import { AUTO_QUALITY, BENCHMARK } from '../src/data/graphics';
import { AutoQuality } from '../src/render/autoQuality';
import { shortGpuName } from '../src/render/gpuName';
import { step } from '../src/sim/step';

describe('Leistungstest', () => {
  it('hält 150 Einheiten im Gefecht, und die Spiellogik bleibt weit unter einem Bild', () => {
    const b = new Benchmark();
    const times: number[] = [];
    for (let i = 0; i < 30 * 20; i++) {
      b.beforeStep();
      expect(b.world.units.length).toBe(BENCHMARK.presets.gemischt.units);
      const start = performance.now();
      step(b.world);
      times.push(performance.now() - start);
    }
    expect(b.world.kills[0] + b.world.kills[1]).toBeGreaterThan(20);
    const average = times.reduce((x, y) => x + y) / times.length;
    console.log(`Logik mit 150 Einheiten: ${average.toFixed(2)} ms je Schritt, längster ${Math.max(...times).toFixed(1)} ms`);
    // Ein Bild hat bei 60 Bildern pro Sekunde 16,7 ms. Großzügige Grenze, weil Testrechner schwanken.
    expect(average).toBeLessThan(6);
  });
});

describe('Bildraten', () => {
  it('rechnet Durchschnitt und 1-%-Tief richtig', () => {
    const frames = [...Array<number>(198).fill(1 / 60), 0.1, 0.1];
    expect(averageFps(Array<number>(60).fill(1 / 60))).toBeCloseTo(60);
    expect(onePercentLow(frames)).toBeCloseTo(10);
    expect(averageFps([])).toBe(0);
  });

  it('vergisst alte Bilder', () => {
    const s = new FrameStats(2);
    for (let i = 0; i < 10; i++) s.add(0.2);
    for (let i = 0; i < 180; i++) s.add(1 / 60);
    expect(s.fps).toBeCloseTo(60, 0);
    expect(s.low).toBeCloseTo(60, 0);
  });
});

describe('Automatische Grafikstufe', () => {
  const feed = (q: AutoQuality, fps: number, windows = 1): void => {
    for (let i = 0; i < AUTO_QUALITY.windowFrames * windows; i++) q.frame(1 / fps);
  };

  it('beginnt auf dem Testgerät mit Mittel und bleibt dort bei 60 Bildern', () => {
    const q = AutoQuality.forGpu('AMD Radeon 660M');
    feed(q, 60, 10);
    expect(q.current).toEqual({ level: 'mittel', scale: 1 });
  });

  it('ein einzelner Ruckler ändert nichts', () => {
    const q = new AutoQuality(1);
    // Zwei Sekunden mit 20 Bildern, zum Beispiel beim Nachladen eines Landes
    for (let i = 0; i < 40; i++) q.frame(1 / 20);
    feed(q, 60, 3);
    expect(q.current).toEqual({ level: 'mittel', scale: 1 });
  });

  it('schaltet herunter, solange es etwas bringt', () => {
    const q = new AutoQuality(1);
    feed(q, 25, AUTO_QUALITY.badWindows);
    expect(q.step).toBe(2);
    feed(q, 35, AUTO_QUALITY.badWindows);
    expect(q.current).toEqual({ level: 'niedrig', scale: 1 });
  });

  it('wird wieder schöner, sobald es flüssig läuft, und wartet nach einem Fehlversuch länger', () => {
    const q = new AutoQuality(1);
    feed(q, 25, AUTO_QUALITY.badWindows);
    feed(q, 60, AUTO_QUALITY.goodWindows + 1);
    expect(q.step).toBe(1);
    feed(q, 30);
    expect(q.step).toBe(2);
    feed(q, 60, AUTO_QUALITY.goodWindows + 1);
    expect(q.step).toBe(2);
    feed(q, 60, AUTO_QUALITY.goodWindows * AUTO_QUALITY.longerAfterFail);
    expect(q.step).toBe(1);
    // Besser als die Startstufe wird es nie
    feed(q, 60, 60);
    expect(q.step).toBe(1);
  });

  it('macht die Grafik nicht schlechter, wenn der Browser selbst auf 30 Bilder begrenzt', () => {
    const q = new AutoQuality(1);
    feed(q, 30, 6);
    expect(q.current).toEqual({ level: 'mittel', scale: 1 });
  });
});

it('kürzt den Namen der Grafikkarte', () => {
  expect(shortGpuName('ANGLE (AMD, AMD Radeon(TM) 660M (0x00001681) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('AMD Radeon 660M');
  expect(shortGpuName('ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x2786) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('NVIDIA GeForce RTX 4070');
  expect(shortGpuName('Adreno (TM) 730')).toBe('Adreno 730');
  expect(shortGpuName('ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)')).toBe('Apple M2');
});
