import { describe, expect, it } from 'vitest';
import { PER_UNIT, Recorder } from '../src/app/recorder';
import { REPLAY } from '../src/data/replay';
import { execute } from '../src/sim/commands';
import { step } from '../src/sim/step';
import { createMatch, spawnUnit } from '../src/sim/world';

describe('Aufzeichnung für den Zeitraffer', () => {
  it('merkt sich Wege, Verluste und das größte Gefecht', () => {
    const w = createMatch(1, 3, [], [null, null], ['usa', 'russland'], { map: 'duenen' });
    const tape = new Recorder();
    w.emit = (e) => void (e.type === 'killed' && tape.fell(e.entity, w.time));
    const walker = spawnUnit(w, 'schuetze', 0, 120, 120);
    execute(w, 0, { type: 'move', units: [walker.id], x: 160, z: 120 });
    for (let i = 0; i < 8; i++) {
      spawnUnit(w, 'bulle', 0, 300, 280 + i * 5);
      spawnUnit(w, 'schuetze', 1, 312, 280 + i * 5);
    }
    for (let i = 0; i < 30 * 25; i++) {
      step(w);
      tape.track(w);
    }
    expect(tape.frames.length).toBeGreaterThan(14);
    expect(tape.frames.length).toBeLessThan(19);
    const at = (n: number): number => {
      const { units } = tape.frames[n]!;
      for (let i = 0; i < units.length; i += PER_UNIT) if (units[i] === walker.id) return Recorder.place(units, i)[0];
      return NaN;
    };
    expect(at(0)).toBeCloseTo(120, 0);
    expect(at(tape.frames.length - 1)).toBeCloseTo(160, -0.5);
    expect(tape.sites.size).toBe(w.buildings.length);
    const [clash] = tape.clashes(2);
    expect(clash!.losses[1]).toBeGreaterThanOrEqual(REPLAY.clash.least);
    expect(Math.hypot(clash!.x - 306, clash!.z - 298)).toBeLessThan(25);
  });

  it('sehr lange Partien bleiben klein', () => {
    const w = createMatch(1, 3, [], [null, null], ['usa', 'russland'], { map: 'duenen' });
    const tape = new Recorder();
    for (let i = 0; i < REPLAY.frames * 3; i++) {
      w.time += REPLAY.every;
      tape.track(w);
    }
    expect(tape.frames.length).toBeLessThan(REPLAY.frames);
    expect(tape.frames.at(-1)!.time).toBeGreaterThan(REPLAY.frames * 2.9 * REPLAY.every);
  });
});
